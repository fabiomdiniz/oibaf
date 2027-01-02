import type { AudioClip } from '../types/game'

let sharedAudioCtx: AudioContext | null = null
let sharedAudioEl: HTMLAudioElement | null = null
let audioElUnlocked = false
let deviceChangeBound = false

// Cache WAV Blob URLs per AudioBuffer so repeated replays are instant (0ms)
const wavUrlCache = new WeakMap<AudioBuffer, string>()

// Bluetooth A2DP speakers often sleep during silence and clip the first ~140ms of short clips
const BT_LEAD_IN_SEC = 0.14
const BT_TAIL_PAD_SEC = 0.1

interface AudioSessionLike {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record'
}

/**
 * Uses the Safari/WebKit Audio Session API when available so playback routes cleanly
 * over Bluetooth A2DP speakers/AirPods and bypasses the iOS silent switch, while
 * recording temporarily enables play-and-record and restores playback immediately after.
 */
export function setAudioSessionType(
  type: 'playback' | 'play-and-record' | 'auto',
): void {
  try {
    const nav = navigator as Navigator & { audioSession?: AudioSessionLike }
    if (nav.audioSession && nav.audioSession.type !== type) {
      nav.audioSession.type = type
    }
  } catch {
    // Ignore on browsers without navigator.audioSession
  }
}

export function getAudioContext(): AudioContext {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    sharedAudioCtx = new AudioCtx()
  }
  const state = sharedAudioCtx.state as string
  if (state === 'suspended' || state === 'interrupted') {
    void sharedAudioCtx.resume().catch(() => {
      // ignore resume errors outside user gesture
    })
  }
  bindDeviceChangeRecovery()
  return sharedAudioCtx
}

function bindDeviceChangeRecovery() {
  if (deviceChangeBound || typeof navigator === 'undefined') return
  if (!navigator.mediaDevices?.addEventListener) return
  deviceChangeBound = true
  navigator.mediaDevices.addEventListener('devicechange', () => {
    // Bluetooth connect/disconnect can suspend or interrupt an existing AudioContext
    if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
      void sharedAudioCtx.resume().catch(() => {
        // will resume on next user gesture
      })
    }
    setAudioSessionType('playback')
  })
}

function getSharedAudioElement(): HTMLAudioElement {
  if (!sharedAudioEl) {
    const el = document.createElement('audio')
    el.preload = 'auto'
    el.setAttribute('playsinline', '')
    el.setAttribute('webkit-playsinline', '')
    sharedAudioEl = el
  }
  return sharedAudioEl
}

function createSilentWavDataUri(): string {
  // Minimal valid 44-byte header + 400 zero samples (8kHz mono 8-bit PCM)
  const samples = 400
  const buf = new ArrayBuffer(44 + samples)
  const v = new DataView(buf)
  const write = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i))
  }
  write(0, 'RIFF')
  v.setUint32(4, 36 + samples, true)
  write(8, 'WAVE')
  write(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true)
  v.setUint32(28, 8000, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  write(36, 'data')
  v.setUint32(40, samples, true)
  for (let i = 0; i < samples; i++) v.setUint8(44 + i, 128) // 8-bit unsigned silence = 128
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return `data:audio/wav;base64,${btoa(bin)}`
}

/**
 * Call inside any user gesture to unlock HTMLAudioElement & Web Audio for Bluetooth playback.
 */
export function unlockAudioForBluetooth(): void {
  setAudioSessionType('playback')
  getAudioContext()
  if (audioElUnlocked) return
  try {
    const el = getSharedAudioElement()
    if (!el.src) {
      el.src = createSilentWavDataUri()
      const p = el.play()
      if (p && typeof p.then === 'function') {
        p.then(() => {
          el.pause()
          el.currentTime = 0
          audioElUnlocked = true
        }).catch(() => {
          // Will unlock on the next explicit Play tap
        })
      }
    }
  } catch {
    // Ignore
  }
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

  setAudioSessionType('play-and-record')
  const ctx = getAudioContext()
  const ctxState = ctx.state as string
  if (ctxState === 'suspended' || ctxState === 'interrupted') {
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
    // Immediately switch Bluetooth back from HFP mic profile to high-quality A2DP playback!
    setAudioSessionType('playback')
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

/**
 * Generates (and caches) a WAV Blob URL with subtle Bluetooth wake-up silence padding
 * so HTMLAudioElement routes reliably through Bluetooth A2DP speakers & AirPods.
 */
function getCachedWavUrl(buffer: AudioBuffer): string {
  const existing = wavUrlCache.get(buffer)
  if (existing) return existing
  const blob = audioBufferToWavBlob(buffer, {
    leadInSec: BT_LEAD_IN_SEC,
    tailPadSec: BT_TAIL_PAD_SEC,
  })
  const url = URL.createObjectURL(blob)
  wavUrlCache.set(buffer, url)
  return url
}

function playViaWebAudioFallback(
  buffer: AudioBuffer,
  options?: {
    playbackRate?: number
    onProgress?: (progress: number) => void
    onEnded?: () => void
  },
): PlaybackHandle {
  const ctx = getAudioContext()
  const rate = options?.playbackRate ?? 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = rate
  source.connect(ctx.destination)

  const durationSec = buffer.duration / rate
  let startedAt = ctx.currentTime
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
      // ignore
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

  const startNow = () => {
    if (ended) return
    startedAt = ctx.currentTime
    source.start(0)
    rafId = requestAnimationFrame(tick)
  }

  const state = ctx.state as string
  if (state === 'suspended' || state === 'interrupted') {
    void ctx.resume().then(startNow).catch(() => finish(true))
  } else {
    startNow()
  }

  return handle
}

/**
 * Plays an AudioBuffer through a reused HTMLAudioElement (WAV Blob URL) so sound
 * reliably routes through Bluetooth A2DP speakers/headphones and ignores the iOS
 * silent switch, with automatic fallback to Web Audio API if needed.
 */
export function playAudioBuffer(
  buffer: AudioBuffer,
  options?: {
    playbackRate?: number
    onProgress?: (progress: number) => void
    onEnded?: () => void
  },
): PlaybackHandle {
  stopAllPlayback()
  setAudioSessionType('playback')

  const rate = options?.playbackRate ?? 1
  const audio = getSharedAudioElement()
  const wavUrl = getCachedWavUrl(buffer)
  const contentDuration = Math.max(0.01, buffer.duration)

  let rafId: number | null = null
  let ended = false
  let fallbackHandle: PlaybackHandle | null = null

  const finish = (notify: boolean) => {
    if (ended) return
    ended = true
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    audio.onended = null
    audio.onerror = null
    try {
      audio.pause()
      audio.currentTime = 0
    } catch {
      // ignore
    }
    if (fallbackHandle) {
      const fb = fallbackHandle
      fallbackHandle = null
      fb.stop()
      return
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
    const pos = Math.max(0, audio.currentTime - BT_LEAD_IN_SEC)
    const p = Math.max(0, Math.min(1, pos / contentDuration))
    options?.onProgress?.(p)
    if (!audio.paused && !audio.ended) {
      rafId = requestAnimationFrame(tick)
    }
  }

  const handle: PlaybackHandle = {
    stop: () => finish(true),
  }
  activePlayback = handle

  audio.pause()
  audio.src = wavUrl
  audio.playbackRate = rate
  const pitchEl = audio as HTMLAudioElement & {
    preservesPitch?: boolean
    webkitPreservesPitch?: boolean
    mozPreservesPitch?: boolean
  }
  if ('preservesPitch' in pitchEl) pitchEl.preservesPitch = true
  if ('webkitPreservesPitch' in pitchEl) pitchEl.webkitPreservesPitch = true
  if ('mozPreservesPitch' in pitchEl) pitchEl.mozPreservesPitch = true

  audio.onended = () => finish(true)
  audio.onerror = () => {
    if (ended) return
    audio.onended = null
    audio.onerror = null
    fallbackHandle = playViaWebAudioFallback(buffer, options)
  }

  const playPromise = audio.play()
  if (playPromise && typeof playPromise.then === 'function') {
    playPromise
      .then(() => {
        if (ended) return
        audioElUnlocked = true
        rafId = requestAnimationFrame(tick)
      })
      .catch(() => {
        if (ended) return
        audio.onended = null
        audio.onerror = null
        fallbackHandle = playViaWebAudioFallback(buffer, options)
      })
  } else {
    rafId = requestAnimationFrame(tick)
  }

  return handle
}

/**
 * Plays two buffers sequentially (e.g., Original -> pause -> Final Reversed Guess)
 * as a single continuous stitched WAV on HTMLAudioElement so Bluetooth A2DP never
 * drops or clips between tracks and iOS Safari never blocks the second clip.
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
  setAudioSessionType('playback')

  const gapSec = (options?.gapMs ?? 450) / 1000
  const stitchedBlob = stitchBeforeAfterWav(first, second, gapSec, {
    leadInSec: BT_LEAD_IN_SEC,
    tailPadSec: BT_TAIL_PAD_SEC,
  })
  const stitchedUrl = URL.createObjectURL(stitchedBlob)

  const firstDur = Math.max(0.01, first.duration)
  const secondDur = Math.max(0.01, second.duration)
  const firstStart = BT_LEAD_IN_SEC
  const firstEnd = firstStart + firstDur
  const secondStart = firstEnd + gapSec

  const audio = getSharedAudioElement()
  let rafId: number | null = null
  let ended = false
  let lastStage: 'first' | 'gap' | 'second' | 'idle' = 'idle'

  const setStage = (next: 'first' | 'gap' | 'second' | 'idle') => {
    if (lastStage !== next) {
      lastStage = next
      options?.onStage?.(next)
    }
  }

  const cleanup = (notifyEnded: boolean) => {
    if (ended) return
    ended = true
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    audio.onended = null
    audio.onerror = null
    try {
      audio.pause()
      audio.currentTime = 0
    } catch {
      // ignore
    }
    URL.revokeObjectURL(stitchedUrl)
    options?.onFirstProgress?.(0)
    options?.onSecondProgress?.(0)
    setStage('idle')
    if (activePlayback === outerHandle) {
      activePlayback = null
    }
    if (notifyEnded) {
      options?.onEnded?.()
    }
  }

  const tick = () => {
    if (ended) return
    const t = audio.currentTime
    if (t < firstEnd) {
      setStage('first')
      const p1 = Math.max(0, Math.min(1, (t - firstStart) / firstDur))
      options?.onFirstProgress?.(p1)
    } else if (t < secondStart) {
      setStage('gap')
      options?.onFirstProgress?.(0)
    } else {
      setStage('second')
      const p2 = Math.max(0, Math.min(1, (t - secondStart) / secondDur))
      options?.onSecondProgress?.(p2)
    }
    if (!audio.paused && !audio.ended) {
      rafId = requestAnimationFrame(tick)
    }
  }

  const outerHandle: PlaybackHandle = {
    stop: () => cleanup(true),
  }
  activePlayback = outerHandle

  setStage('first')
  audio.pause()
  audio.src = stitchedUrl
  audio.playbackRate = 1
  audio.onended = () => cleanup(true)
  audio.onerror = () => cleanup(true)

  const playPromise = audio.play()
  if (playPromise && typeof playPromise.then === 'function') {
    playPromise
      .then(() => {
        if (ended) return
        audioElUnlocked = true
        rafId = requestAnimationFrame(tick)
      })
      .catch(() => {
        cleanup(true)
      })
  } else {
    rafId = requestAnimationFrame(tick)
  }

  return outerHandle
}

/**
 * Encodes an AudioBuffer into a standard 16-bit PCM WAV Blob for Bluetooth playback or download.
 */
export function audioBufferToWavBlob(
  buffer: AudioBuffer,
  padding?: { leadInSec?: number; tailPadSec?: number },
): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels)
  const sampleRate = buffer.sampleRate
  const leadSamples = Math.max(0, Math.floor(sampleRate * (padding?.leadInSec ?? 0)))
  const tailSamples = Math.max(0, Math.floor(sampleRate * (padding?.tailPadSec ?? 0)))
  const length = buffer.length
  const totalSamples = leadSamples + length + tailSamples
  const bytesPerSample = 2
  const blockAlign = numChannels * bytesPerSample
  const dataSize = totalSamples * blockAlign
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

  // Lead-in and tail bytes stay zero-initialized (silence)
  let offset = 44 + leadSamples * blockAlign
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
 * Stitches two AudioBuffers with a brief silence gap into a single WAV clip.
 */
export function stitchBeforeAfterWav(
  original: AudioBuffer,
  finalReversed: AudioBuffer,
  gapSec = 0.55,
  padding?: { leadInSec?: number; tailPadSec?: number },
): Blob {
  const ctx = getAudioContext()
  const sampleRate = original.sampleRate
  const gapSamples = Math.floor(sampleRate * gapSec)
  const totalLength = original.length + gapSamples + finalReversed.length
  const combined = ctx.createBuffer(1, totalLength, sampleRate)
  const out = combined.getChannelData(0)

  const origData = original.getChannelData(0)
  out.set(origData, 0)

  const finalData = finalReversed.getChannelData(0)
  out.set(finalData, original.length + gapSamples)

  return audioBufferToWavBlob(combined, padding)
}

export function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds)
  const mins = Math.floor(clamped / 60)
  const secs = Math.floor(clamped % 60)
  const tenths = Math.floor((clamped % 1) * 10)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`
}
