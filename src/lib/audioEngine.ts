import type { AudioClip } from '../types/game'

let sharedAudioCtx: AudioContext | null = null

export function getAudioContext(): AudioContext {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    sharedAudioCtx = new AudioCtx()
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume()
  }
  return sharedAudioCtx
}

export function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/ogg;codecs=opus',
  ]
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime
    }
  }
  return undefined
}

/**
 * Reverses an AudioBuffer sample-by-sample across every channel,
 * with a gentle 5ms edge ramp to avoid playback clicks.
 */
export function reverseAudioBuffer(buffer: AudioBuffer): AudioBuffer {
  const ctx = getAudioContext()
  const { numberOfChannels, length, sampleRate } = buffer
  const reversed = ctx.createBuffer(numberOfChannels, length, sampleRate)
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.005), Math.floor(length / 4))

  for (let ch = 0; ch < numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch)
    const dst = reversed.getChannelData(ch)
    for (let i = 0; i < length; i++) {
      dst[i] = src[length - 1 - i]
    }
    for (let i = 0; i < fadeSamples; i++) {
      const gain = i / fadeSamples
      dst[i] *= gain
      dst[length - 1 - i] *= gain
    }
  }
  return reversed
}

/**
 * Downsamples an AudioBuffer into normalized peak bars (0.08..1.0) for waveform rendering.
 */
export function extractPeaks(buffer: AudioBuffer, barCount = 52): number[] {
  const channel = buffer.getChannelData(0)
  const blockSize = Math.max(1, Math.floor(channel.length / barCount))
  const raw: number[] = []
  let maxPeak = 0

  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize
    const end = Math.min(channel.length, start + blockSize)
    let sumSq = 0
    let peak = 0
    for (let j = start; j < end; j++) {
      const v = Math.abs(channel[j])
      if (v > peak) peak = v
      sumSq += v * v
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start))
    const energy = peak * 0.65 + rms * 0.35
    raw.push(energy)
    if (energy > maxPeak) maxPeak = energy
  }

  const floor = Math.max(maxPeak, 0.02)
  return raw.map((val) => {
    const norm = Math.pow(val / floor, 0.85)
    return Math.max(0.08, Math.min(1, norm))
  })
}

export async function decodeBlobToClip(blob: Blob): Promise<AudioClip> {
  const ctx = getAudioContext()
  const arrayBuffer = await blob.arrayBuffer()
  const buffer = await ctx.decodeAudioData(arrayBuffer.slice(0))
  const reversedBuffer = reverseAudioBuffer(buffer)
  const peaks = extractPeaks(buffer, 52)
  const reversedPeaks = [...peaks].reverse()

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `clip-${Date.now()}-${Math.random()}`,
    buffer,
    reversedBuffer,
    peaks,
    reversedPeaks,
    durationSec: buffer.duration,
    createdAt: Date.now(),
  }
}

export interface RecordingSession {
  stop: () => Promise<AudioClip>
  cancel: () => void
}

export async function startMicRecording(options: {
  maxDurationMs?: number
  onLiveLevels?: (levels: number[]) => void
  onElapsedMs?: (ms: number) => void
  onAutoStop?: (clip: AudioClip) => void
  onError?: (err: Error) => void
}): Promise<RecordingSession> {
  const maxDurationMs = options.maxDurationMs ?? 12000

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('This browser does not support microphone recording.')
  }

  const ctx = getAudioContext()
  if (ctx.state === 'suspended') {
    await ctx.resume()
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  })

  const mimeType = pickSupportedMimeType()
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
  const chunks: Blob[] = []

  // Live analyser for waveform feedback
  const sourceNode = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 256
  analyser.smoothingTimeConstant = 0.65
  sourceNode.connect(analyser)

  const freqData = new Uint8Array(analyser.frequencyBinCount)
  let rafId: number | null = null
  let autoStopTimer: number | null = null
  let stopped = false
  let cancelled = false
  const startedAt = performance.now()

  const cleanup = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    if (autoStopTimer !== null) {
      window.clearTimeout(autoStopTimer)
      autoStopTimer = null
    }
    try {
      sourceNode.disconnect()
    } catch {
      // ignore
    }
    stream.getTracks().forEach((t) => t.stop())
  }

  const tick = () => {
    if (stopped) return
    const elapsed = performance.now() - startedAt
    options.onElapsedMs?.(elapsed)

    if (options.onLiveLevels) {
      analyser.getByteFrequencyData(freqData)
      const bars = 32
      const levels: number[] = []
      const usableBins = Math.min(freqData.length, 64)
      for (let i = 0; i < bars; i++) {
        const idx = Math.floor((i / bars) * usableBins)
        const v = freqData[idx] / 255
        levels.push(Math.max(0.08, Math.min(1, v * 1.35)))
      }
      options.onLiveLevels(levels)
    }
    rafId = requestAnimationFrame(tick)
  }

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data)
    }
  }

  const finalizePromise = new Promise<AudioClip>((resolve, reject) => {
    recorder.onstop = async () => {
      cleanup()
      if (cancelled) {
        reject(new Error('CANCELLED'))
        return
      }
      try {
        const blob = new Blob(chunks, {
          type: recorder.mimeType || mimeType || 'audio/webm',
        })
        if (blob.size < 100) {
          throw new Error('Recording was too short. Try holding it for at least half a second.')
        }
        const clip = await decodeBlobToClip(blob)
        if (clip.durationSec < 0.25) {
          throw new Error('Recording was too short. Say your word clearly and tap Stop.')
        }
        resolve(clip)
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Could not decode recording.'))
      }
    }

    recorder.onerror = () => {
      cleanup()
      reject(new Error('Microphone recording failed. Please try again.'))
    }
  })

  recorder.start(100)
  rafId = requestAnimationFrame(tick)

  autoStopTimer = window.setTimeout(() => {
    if (!stopped && recorder.state === 'recording') {
      stopped = true
      recorder.stop()
      finalizePromise
        .then((clip) => options.onAutoStop?.(clip))
        .catch((err) => {
          if (err?.message !== 'CANCELLED') {
            options.onError?.(err instanceof Error ? err : new Error('Recording failed'))
          }
        })
    }
  }, maxDurationMs)

  return {
    stop: async () => {
      if (!stopped && recorder.state === 'recording') {
        stopped = true
        recorder.stop()
      }
      return finalizePromise
    },
    cancel: () => {
      cancelled = true
      stopped = true
      if (recorder.state === 'recording') {
        recorder.stop()
      } else {
        cleanup()
      }
      finalizePromise.catch(() => {
        // intentionally swallowed on cancel
      })
    },
  }
}

export interface PlaybackHandle {
  stop: () => void
}

let activePlayback: PlaybackHandle | null = null

export function stopAllPlayback() {
  if (activePlayback) {
    activePlayback.stop()
    activePlayback = null
  }
}

export function playAudioBuffer(
  buffer: AudioBuffer,
  options?: {
    playbackRate?: number
    onProgress?: (progress: number) => void
    onEnded?: () => void
  },
): PlaybackHandle {
  stopAllPlayback()

  const ctx = getAudioContext()
  const rate = options?.playbackRate ?? 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = rate
  source.connect(ctx.destination)

  const durationSec = buffer.duration / rate
  const startedAt = ctx.currentTime
  let rafId: number | null = null
  let ended = false

  const finish = (notify: boolean) => {
    if (ended) return
    ended = true
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    try {
      source.onended = null
      source.stop()
    } catch {
      // ignore if already stopped
    }
    try {
      source.disconnect()
    } catch {
      // ignore
    }
    if (activePlayback === handle) {
      activePlayback = null
    }
    if (notify) {
      options?.onProgress?.(0)
      options?.onEnded?.()
    }
  }

  const tick = () => {
    if (ended) return
    const elapsed = ctx.currentTime - startedAt
    const p = Math.max(0, Math.min(1, elapsed / Math.max(0.01, durationSec)))
    options?.onProgress?.(p)
    if (p < 1) {
      rafId = requestAnimationFrame(tick)
    }
  }

  source.onended = () => finish(true)

  const handle: PlaybackHandle = {
    stop: () => finish(true),
  }
  activePlayback = handle

  source.start(0)
  rafId = requestAnimationFrame(tick)
  return handle
}

/**
 * Plays two buffers sequentially (e.g., Original -> pause -> Final Reversed Guess)
 * so groups can hear the hilarious before-and-after comparison in one tap.
 */
export function playBeforeAndAfter(
  first: AudioBuffer,
  second: AudioBuffer,
  options?: {
    gapMs?: number
    onStage?: (stage: 'first' | 'gap' | 'second' | 'idle') => void
    onFirstProgress?: (p: number) => void
    onSecondProgress?: (p: number) => void
    onEnded?: () => void
  },
): PlaybackHandle {
  stopAllPlayback()
  const gapMs = options?.gapMs ?? 450
  let cancelled = false
  let timerId: number | null = null
  let currentInner: PlaybackHandle | null = null

  const cleanup = (notifyEnded: boolean) => {
    if (cancelled) return
    cancelled = true
    if (timerId !== null) {
      window.clearTimeout(timerId)
      timerId = null
    }
    if (currentInner) {
      const inner = currentInner
      currentInner = null
      inner.stop()
    }
    options?.onFirstProgress?.(0)
    options?.onSecondProgress?.(0)
    options?.onStage?.('idle')
    if (activePlayback === outerHandle) {
      activePlayback = null
    }
    if (notifyEnded) {
      options?.onEnded?.()
    }
  }

  const outerHandle: PlaybackHandle = {
    stop: () => cleanup(true),
  }

  options?.onStage?.('first')
  currentInner = playAudioBuffer(first, {
    onProgress: (p) => {
      if (!cancelled) options?.onFirstProgress?.(p)
    },
    onEnded: () => {
      if (cancelled) return
      options?.onFirstProgress?.(0)
      options?.onStage?.('gap')
      timerId = window.setTimeout(() => {
        if (cancelled) return
        options?.onStage?.('second')
        currentInner = playAudioBuffer(second, {
          onProgress: (p) => {
            if (!cancelled) options?.onSecondProgress?.(p)
          },
          onEnded: () => {
            if (cancelled) return
            currentInner = null
            cleanup(true)
          },
        })
        activePlayback = outerHandle
      }, gapMs)
    },
  })

  activePlayback = outerHandle
  return outerHandle
}

/**
 * Encodes an AudioBuffer into a standard 16-bit PCM WAV Blob for sharing/downloading.
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels)
  const sampleRate = buffer.sampleRate
  const length = buffer.length
  const bytesPerSample = 2
  const blockAlign = numChannels * bytesPerSample
  const dataSize = length * blockAlign
  const arrayBuffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(arrayBuffer)

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM header size
  view.setUint16(20, 1, true) // PCM format
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true) // 16-bit
  writeStr(36, 'data')
  view.setUint32(40, dataSize, true)

  const channels: Float32Array[] = []
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch))
  }

  let offset = 44
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]))
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      offset += 2
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' })
}

/**
 * Stitches two AudioBuffers with a brief silence gap into a single downloadable WAV clip.
 */
export function stitchBeforeAfterWav(
  original: AudioBuffer,
  finalReversed: AudioBuffer,
  gapSec = 0.55,
): Blob {
  const ctx = getAudioContext()
  const sampleRate = original.sampleRate
  const gapSamples = Math.floor(sampleRate * gapSec)
  const totalLength = original.length + gapSamples + finalReversed.length
  const combined = ctx.createBuffer(1, totalLength, sampleRate)
  const out = combined.getChannelData(0)

  const origData = original.getChannelData(0)
  out.set(origData, 0)

  // Resample if sample rates ever differ (rare, same AudioContext)
  const finalData = finalReversed.getChannelData(0)
  out.set(finalData, original.length + gapSamples)

  return audioBufferToWavBlob(combined)
}

export function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds)
  const mins = Math.floor(clamped / 60)
  const secs = Math.floor(clamped % 60)
  const tenths = Math.floor((clamped % 1) * 10)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`
}
