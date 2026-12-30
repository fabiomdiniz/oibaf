export interface Player {
  id: string
  name: string
  color: string
  score: number
}

export interface AudioClip {
  id: string
  buffer: AudioBuffer
  reversedBuffer: AudioBuffer
  peaks: number[]
  reversedPeaks: number[]
  durationSec: number
  createdAt: number
}

export interface RoundRecord {
  id: string
  roundNumber: number
  speakerId: string
  guesserId: string
  secretWord: string
  originalClip: AudioClip
  mimicClip: AudioClip
  /** How many times the guesser replayed the speaker's reversed clip */
  reversedReplays: number
  /** How many times the final doubly-reversed clip was played */
  finalReplays: number
  correct: boolean
  completedAt: number
}

export type GamePhase =
  | 'lobby'
  | 'record-original'
  | 'handoff'
  | 'record-mimic'
  | 'guess-verdict'
  | 'round-summary'
  | 'wrapped'

export interface PlayerWrappedStats {
  player: Player
  rank: number
  roundsGuessed: number
  correctGuesses: number
  guessAccuracy: number
  roundsSpoken: number
  spokenDecoded: number
  totalReplaysUsed: number
  totalAudioSec: number
}

export interface WrappedAward {
  id: string
  title: string
  playerName: string
  playerColor: string
  stat: string
  detail: string
  icon: 'crown' | 'ear' | 'repeat' | 'flame' | 'mic' | 'sparkles'
}
