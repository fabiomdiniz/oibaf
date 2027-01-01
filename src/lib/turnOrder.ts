import type { Player } from '../types/game'

export interface TurnPair {
  speakerId: string
  guesserId: string
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

/**
 * Generates one complete randomized full round of N turns (where N = players.length):
 * - Every player records Side A (speaks) exactly once.
 * - Every player records Side B (guesses) exactly once.
 * - Nobody is ever paired with themselves.
 * - The order of turns is randomized, avoiding an immediate repeat of the previous round's final pair.
 */
export function generateRandomRoundPairs(
  players: Player[],
  previousLastPair?: TurnPair | null,
): TurnPair[] {
  const n = players.length
  if (n < 2) {
    const only = players[0]?.id ?? ''
    return only ? [{ speakerId: only, guesserId: only }] : []
  }

  const shuffledIds = shuffleArray(players.map((p) => p.id))
  const ringPairs: TurnPair[] = shuffledIds.map((speakerId, idx) => ({
    speakerId,
    guesserId: shuffledIds[(idx + 1) % n],
  }))

  const randomizedTurns = shuffleArray(ringPairs)

  // Avoid repeating the exact same pairing back-to-back across full rounds when 3+ players
  if (
    n >= 3 &&
    previousLastPair &&
    randomizedTurns[0].speakerId === previousLastPair.speakerId &&
    randomizedTurns[0].guesserId === previousLastPair.guesserId
  ) {
    const swap = randomizedTurns[0]
    randomizedTurns[0] = randomizedTurns[1]
    randomizedTurns[1] = swap
  }

  return randomizedTurns
}
