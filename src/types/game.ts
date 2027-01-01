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
  /** How many times the guesser re-recorded Side B before finalizing */
  mimicRedos: number
  /** How many times the final doubly-reversed clip was played */
  finalReplays: number
  /** True if guessed right on 1 listen and 1 recording (+1 bonus pt) */
  oneShotBonus: boolean
  correct: boolean
  completedAt: number
}

export type GamePhase =
  | 'lobby'
  | 'record-original'
  | 'record-mimic'
  | 'guess-verdict'
  | 'wrapped'

export interface PlayerWrappedStats {
  player: Player
  rank: number
  /** Round points before end-of-game awards */
  baseScore: number
  /** +1 if tied for fewest reverse listens per guessed round */
  fewestReplaysBonus: number
  /** +1 if tied for fewest Side B re-records per guessed round */
  fewestRedosBonus: number
  /** Final Wrapped total (baseScore + end-of-game bonuses) */
  finalScore: number
  roundsGuessed: number
  correctGuesses: number
  oneShotWins: number
  guessAccuracy: number
  roundsSpoken: number
  spokenDecoded: number
  totalReplaysUsed: number
  totalMimicRedos: number
  avgReplaysPerRound: number
  avgRedosPerRound: number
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
