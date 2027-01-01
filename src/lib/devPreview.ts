import { getAudioContext } from './audioEngine'
import { PLAYER_COLORS } from './wordBank'
import type { AudioClip, GamePhase, Player, RoundRecord } from '../types/game'

function makePreviewClip(seed: number, durationSec: number): AudioClip {
  const ctx = getAudioContext()
  const sampleRate = 22050
  const length = Math.floor(sampleRate * durationSec)
  const buffer = ctx.createBuffer(1, length, sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate
    const env = Math.sin((i / length) * Math.PI)
    data[i] = Math.sin(2 * Math.PI * (240 + seed * 45) * t) * env * 0.25
  }
  const reversedBuffer = ctx.createBuffer(1, length, sampleRate)
  reversedBuffer.getChannelData(0).set([...data].reverse())

  const peaks = Array.from({ length: 52 }, (_, idx) => {
    const x = idx / 51
    const base = Math.sin(x * Math.PI) * 0.55
    const ripple = Math.abs(Math.sin(idx * 0.72 + seed * 1.9)) * 0.45
    return Math.max(0.14, Math.min(0.96, base + ripple))
  })

  return {
    id: `preview-clip-${seed}`,
    buffer,
    reversedBuffer,
    peaks,
    reversedPeaks: [...peaks].reverse(),
    durationSec,
    createdAt: Date.now(),
  }
}

export interface DevPreviewState {
  players: Player[]
  phase: GamePhase
  rounds: RoundRecord[]
  secretWord: string
  originalClip: AudioClip | null
  mimicClip: AudioClip | null
  wrappedView?: 'story' | 'vault'
}

export function getDevPreviewState(): DevPreviewState | null {
  if (!import.meta.env.DEV) return null
  const param = new URLSearchParams(window.location.search).get('preview')
  if (!param) return null

  const players: Player[] = [
    { id: 'p1', name: 'Fabio', color: PLAYER_COLORS[0], score: 2 },
    { id: 'p2', name: 'Carla', color: PLAYER_COLORS[1], score: 3 },
    { id: 'p3', name: 'Leo', color: PLAYER_COLORS[2], score: 1 },
  ]

  const clipA = makePreviewClip(1, 2.4)
  const clipB = makePreviewClip(2, 2.6)
  const clipC = makePreviewClip(3, 1.9)
  const clipD = makePreviewClip(4, 2.2)

  const sampleRounds: RoundRecord[] = [
    {
      id: 'r1',
      roundNumber: 1,
      speakerId: 'p1',
      guesserId: 'p2',
      secretWord: 'Hebe Camargo',
      originalClip: clipA,
      mimicClip: clipB,
      reversedReplays: 1,
      mimicRedos: 0,
      finalReplays: 1,
      oneShotBonus: true,
      correct: true,
      completedAt: Date.now() - 120000,
    },
    {
      id: 'r2',
      roundNumber: 2,
      speakerId: 'p2',
      guesserId: 'p1',
      secretWord: 'Spaghetti Bolognese',
      originalClip: clipC,
      mimicClip: clipD,
      reversedReplays: 3,
      mimicRedos: 1,
      finalReplays: 2,
      oneShotBonus: false,
      correct: false,
      completedAt: Date.now() - 60000,
    },
  ]

  switch (param) {
    case 'lobby':
      return {
        players,
        phase: 'lobby',
        rounds: [],
        secretWord: '',
        originalClip: null,
        mimicClip: null,
      }
    case 'record':
      return {
        players,
        phase: 'record-original',
        rounds: sampleRounds,
        secretWord: 'Hebe Camargo',
        originalClip: null,
        mimicClip: null,
      }
    case 'handoff':
    case 'mimic':
      return {
        players,
        phase: 'record-mimic',
        rounds: sampleRounds,
        secretWord: 'Hebe Camargo',
        originalClip: clipA,
        mimicClip: null,
      }
    case 'verdict':
      return {
        players,
        phase: 'guess-verdict',
        rounds: sampleRounds,
        secretWord: 'Hebe Camargo',
        originalClip: clipA,
        mimicClip: clipB,
      }
    case 'wrapped':
      return {
        players,
        phase: 'wrapped',
        rounds: sampleRounds,
        secretWord: '',
        originalClip: null,
        mimicClip: null,
        wrappedView: 'story',
      }
    case 'vault':
      return {
        players,
        phase: 'wrapped',
        rounds: sampleRounds,
        secretWord: '',
        originalClip: null,
        mimicClip: null,
        wrappedView: 'vault',
      }
    default:
      return null
  }
}
