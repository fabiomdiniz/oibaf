import { getAudioContext } from './audioEngine'

let muted = false

export function isMechSfxMuted(): boolean {
  return muted
}

export function setMechSfxMuted(next: boolean) {
  muted = next
}

/**
 * Pure Web Audio API synthesized mechanical Sony Walkman piano-key clicks & tape latches.
 * Zero external audio assets required.
 */
export function playMechClick(kind: 'press' | 'stop' | 'eject' | 'rec' = 'press') {
  if (muted) return
  try {
    const ctx = getAudioContext()
    const state = ctx.state as string
    if (state === 'suspended' || state === 'interrupted') {
      void ctx.resume().catch(() => {
        // ignore
      })
      return
    }
    const now = ctx.currentTime

    // Short filtered noise burst for mechanical switch transient
    const duration = kind === 'eject' ? 0.085 : 0.04
    const bufferSize = Math.floor(ctx.sampleRate * duration)
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, kind === 'eject' ? 2.2 : 3.4)
      data[i] = (Math.random() * 2 - 1) * env
    }

    const noise = ctx.createBufferSource()
    noise.buffer = noiseBuffer

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value =
      kind === 'eject' ? 950 : kind === 'stop' ? 1650 : kind === 'rec' ? 1250 : 2100
    filter.Q.value = 1.4

    const noiseGain = ctx.createGain()
    noiseGain.gain.setValueAtTime(kind === 'eject' ? 0.22 : 0.14, now)
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration)

    noise.connect(filter)
    filter.connect(noiseGain)
    noiseGain.connect(ctx.destination)
    noise.start(now)

    // Subtle woody plastic latch thump
    const osc = ctx.createOscillator()
    const oscGain = ctx.createGain()
    osc.type = 'triangle'
    const startFreq = kind === 'eject' ? 175 : kind === 'rec' ? 140 : 230
    osc.frequency.setValueAtTime(startFreq, now)
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.055)

    oscGain.gain.setValueAtTime(kind === 'eject' ? 0.18 : 0.11, now)
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06)

    osc.connect(oscGain)
    oscGain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.065)
  } catch {
    // Never interrupt gameplay if AudioContext cannot synthesize click
  }
}
