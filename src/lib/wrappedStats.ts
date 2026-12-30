import type { Player, PlayerWrappedStats, RoundRecord, WrappedAward } from '../types/game'

export function computePlayerStats(
  players: Player[],
  rounds: RoundRecord[],
): PlayerWrappedStats[] {
  const stats = players.map((player) => {
    const guessedRounds = rounds.filter((r) => r.guesserId === player.id)
    const correctGuesses = guessedRounds.filter((r) => r.correct).length
    const spokenRounds = rounds.filter((r) => r.speakerId === player.id)
    const spokenDecoded = spokenRounds.filter((r) => r.correct).length
    const totalReplaysUsed = guessedRounds.reduce((sum, r) => sum + r.reversedReplays, 0)
    const totalAudioSec =
      spokenRounds.reduce((s, r) => s + r.originalClip.durationSec, 0) +
      guessedRounds.reduce((s, r) => s + r.mimicClip.durationSec, 0)

    return {
      player,
      rank: 1,
      roundsGuessed: guessedRounds.length,
      correctGuesses,
      guessAccuracy:
        guessedRounds.length > 0 ? Math.round((correctGuesses / guessedRounds.length) * 100) : 0,
      roundsSpoken: spokenRounds.length,
      spokenDecoded,
      totalReplaysUsed,
      totalAudioSec,
    }
  })

  stats.sort((a, b) => {
    if (b.player.score !== a.player.score) return b.player.score - a.player.score
    if (b.guessAccuracy !== a.guessAccuracy) return b.guessAccuracy - a.guessAccuracy
    return a.player.name.localeCompare(b.player.name)
  })

  let currentRank = 1
  for (let i = 0; i < stats.length; i++) {
    if (i > 0 && stats[i].player.score < stats[i - 1].player.score) {
      currentRank = i + 1
    }
    stats[i].rank = currentRank
  }

  return stats
}

export function computeWrappedAwards(
  stats: PlayerWrappedStats[],
  rounds: RoundRecord[],
): WrappedAward[] {
  if (rounds.length === 0 || stats.length === 0) return []
  const awards: WrappedAward[] = []

  const top = stats[0]
  const tiedWinners = stats.filter((s) => s.player.score === top.player.score)
  if (top.player.score > 0) {
    awards.push({
      id: 'champion',
      title: tiedWinners.length > 1 ? 'Co-Champions' : 'Reverse Champion',
      playerName: tiedWinners.map((s) => s.player.name).join(' & '),
      playerColor: top.player.color,
      stat: `${top.player.score} ${top.player.score === 1 ? 'pt' : 'pts'}`,
      detail: `${top.guessAccuracy}% decoding accuracy across the game`,
      icon: 'crown',
    })
  }

  const activeGuessers = stats.filter((s) => s.roundsGuessed > 0)
  if (activeGuessers.length > 0) {
    const bestEar = [...activeGuessers].sort((a, b) => {
      if (b.guessAccuracy !== a.guessAccuracy) return b.guessAccuracy - a.guessAccuracy
      return b.correctGuesses - a.correctGuesses
    })[0]
    if (bestEar.correctGuesses > 0 && bestEar.player.id !== top.player.id) {
      awards.push({
        id: 'best-ear',
        title: 'Backwards Whisperer',
        playerName: bestEar.player.name,
        playerColor: bestEar.player.color,
        stat: `${bestEar.guessAccuracy}%`,
        detail: `Decoded ${bestEar.correctGuesses} of ${bestEar.roundsGuessed} reverse clips`,
        icon: 'ear',
      })
    }
  }

  const replayKing = [...stats].sort((a, b) => b.totalReplaysUsed - a.totalReplaysUsed)[0]
  if (replayKing && replayKing.totalReplaysUsed >= 2) {
    awards.push({
      id: 'replay-addict',
      title: 'Reel Rewind Fanatic',
      playerName: replayKing.player.name,
      playerColor: replayKing.player.color,
      stat: `${replayKing.totalReplaysUsed}×`,
      detail: 'Replayed the backwards clip like a studio sound engineer',
      icon: 'repeat',
    })
  }

  const speakers = stats.filter((s) => s.roundsSpoken > 0)
  if (speakers.length > 0) {
    const chaosSpeaker = [...speakers].sort((a, b) => {
      const aMiss = a.roundsSpoken - a.spokenDecoded
      const bMiss = b.roundsSpoken - b.spokenDecoded
      if (bMiss !== aMiss) return bMiss - aMiss
      return b.roundsSpoken - a.roundsSpoken
    })[0]
    const missedCount = chaosSpeaker.roundsSpoken - chaosSpeaker.spokenDecoded
    if (missedCount > 0) {
      awards.push({
        id: 'chaos-broadcaster',
        title: 'Agent of Chaos',
        playerName: chaosSpeaker.player.name,
        playerColor: chaosSpeaker.player.color,
        stat: `${missedCount} stumped`,
        detail: 'Delivered recordings nobody could mimic back',
        icon: 'flame',
      })
    }
  }

  const longestRound = [...rounds].sort(
    (a, b) => b.originalClip.durationSec - a.originalClip.durationSec,
  )[0]
  if (longestRound) {
    const speaker = stats.find((s) => s.player.id === longestRound.speakerId)?.player
    if (speaker) {
      awards.push({
        id: 'longest-take',
        title: 'Epic Monologue',
        playerName: speaker.name,
        playerColor: speaker.color,
        stat: `${longestRound.originalClip.durationSec.toFixed(1)}s`,
        detail: longestRound.secretWord
          ? `Longest clip: "${longestRound.secretWord}"`
          : `Longest take of the night (Round ${longestRound.roundNumber})`,
        icon: 'mic',
      })
    }
  }

  return awards.slice(0, 4)
}

export function buildShareableRecapText(
  stats: PlayerWrappedStats[],
  rounds: RoundRecord[],
): string {
  const totalCorrect = rounds.filter((r) => r.correct).length
  const pct = rounds.length > 0 ? Math.round((totalCorrect / rounds.length) * 100) : 0
  const lines = [
    `OIBAF WRAPPED (${rounds.length} ${rounds.length === 1 ? 'round' : 'rounds'} • ${pct}% guessed)`,
    '',
    'SCOREBOARD:',
    ...stats.map(
      (s) =>
        `#${s.rank} ${s.player.name} — ${s.player.score} ${s.player.score === 1 ? 'pt' : 'pts'} (${s.correctGuesses}/${s.roundsGuessed} guessed)`,
    ),
    '',
    'ROUNDS:',
    ...rounds.map((r) => {
      const sp = stats.find((s) => s.player.id === r.speakerId)?.player.name ?? 'Speaker'
      const gu = stats.find((s) => s.player.id === r.guesserId)?.player.name ?? 'Guesser'
      const word = r.secretWord ? `"${r.secretWord}"` : `Round ${r.roundNumber}`
      return `R${r.roundNumber}: ${sp} -> ${gu} | ${word} | ${r.correct ? 'GOT IT' : 'MISSED'}`
    }),
  ]
  return lines.join('\n')
}
