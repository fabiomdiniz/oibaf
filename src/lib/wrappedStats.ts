import type { Player, PlayerWrappedStats, RoundRecord, WrappedAward } from '../types/game'

function roundHalf(n: number): number {
  return Math.round(n * 10) / 10
}

export function computePlayerStats(
  players: Player[],
  rounds: RoundRecord[],
): PlayerWrappedStats[] {
  const stats: PlayerWrappedStats[] = players.map((player) => {
    const guessedRounds = rounds.filter((r) => r.guesserId === player.id)
    const correctGuesses = guessedRounds.filter((r) => r.correct).length
    const oneShotWins = guessedRounds.filter((r) => r.oneShotBonus).length
    const spokenRounds = rounds.filter((r) => r.speakerId === player.id)
    const spokenDecoded = spokenRounds.filter((r) => r.correct).length
    const totalReplaysUsed = guessedRounds.reduce((sum, r) => sum + r.reversedReplays, 0)
    const totalMimicRedos = guessedRounds.reduce((sum, r) => sum + (r.mimicRedos ?? 0), 0)
    const avgReplaysPerRound =
      guessedRounds.length > 0 ? totalReplaysUsed / guessedRounds.length : Infinity
    const avgRedosPerRound =
      guessedRounds.length > 0 ? totalMimicRedos / guessedRounds.length : Infinity
    const totalAudioSec =
      spokenRounds.reduce((s, r) => s + r.originalClip.durationSec, 0) +
      guessedRounds.reduce((s, r) => s + r.mimicClip.durationSec, 0)

    return {
      player,
      rank: 1,
      baseScore: roundHalf(player.score),
      fewestReplaysBonus: 0,
      fewestRedosBonus: 0,
      finalScore: roundHalf(player.score),
      roundsGuessed: guessedRounds.length,
      correctGuesses,
      oneShotWins,
      guessAccuracy:
        guessedRounds.length > 0 ? Math.round((correctGuesses / guessedRounds.length) * 100) : 0,
      roundsSpoken: spokenRounds.length,
      spokenDecoded,
      totalReplaysUsed,
      totalMimicRedos,
      avgReplaysPerRound,
      avgRedosPerRound,
      totalAudioSec,
    }
  })

  // End-of-game +1 bonus for fewest reverse listens & fewest re-records (among players who guessed)
  const activeGuessers = stats.filter((s) => s.roundsGuessed > 0)
  if (activeGuessers.length > 0) {
    const minAvgReplays = Math.min(...activeGuessers.map((s) => s.avgReplaysPerRound))
    const minAvgRedos = Math.min(...activeGuessers.map((s) => s.avgRedosPerRound))

    for (const s of activeGuessers) {
      if (Math.abs(s.avgReplaysPerRound - minAvgReplays) < 1e-6) {
        s.fewestReplaysBonus = 1
      }
      if (Math.abs(s.avgRedosPerRound - minAvgRedos) < 1e-6) {
        s.fewestRedosBonus = 1
      }
      s.finalScore = roundHalf(s.baseScore + s.fewestReplaysBonus + s.fewestRedosBonus)
    }
  }

  stats.sort((a, b) => {
    if (b.finalScore !== a.finalScore) return b.finalScore - a.finalScore
    if (b.guessAccuracy !== a.guessAccuracy) return b.guessAccuracy - a.guessAccuracy
    return a.player.name.localeCompare(b.player.name)
  })

  let currentRank = 1
  for (let i = 0; i < stats.length; i++) {
    if (i > 0 && stats[i].finalScore < stats[i - 1].finalScore) {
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

  // 1. End-of-game bonus: Fewest reverse listens (+1 PT)
  const replayWinners = stats.filter((s) => s.fewestReplaysBonus > 0)
  if (replayWinners.length > 0) {
    const avg = replayWinners[0].avgReplaysPerRound
    const avgText = Number.isInteger(avg) ? `${avg}×` : `${avg.toFixed(1)}×`
    awards.push({
      id: 'fewest-replays',
      title: 'Fewest Listens (+1 PT)',
      playerName: replayWinners.map((s) => s.player.name).join(' & '),
      playerColor: replayWinners[0].player.color,
      stat: `${avgText} / rd`,
      detail: 'Re-listened to the reverse audio the least',
      icon: 'ear',
    })
  }

  // 2. End-of-game bonus: Fewest re-recordings (+1 PT)
  const redoWinners = stats.filter((s) => s.fewestRedosBonus > 0)
  if (redoWinners.length > 0) {
    const totalRedos = redoWinners[0].totalMimicRedos
    const avg = redoWinners[0].avgRedosPerRound
    const statText =
      totalRedos === 0
        ? '0 redos'
        : `${Number.isInteger(avg) ? avg : avg.toFixed(1)} / rd`
    awards.push({
      id: 'fewest-redos',
      title: 'Fewest Re-records (+1 PT)',
      playerName: redoWinners.map((s) => s.player.name).join(' & '),
      playerColor: redoWinners[0].player.color,
      stat: statText,
      detail: 'Re-recorded Side B the least',
      icon: 'sparkles',
    })
  }

  // 3. Hardest to Guess (plain English — replaced "stumped")
  const speakers = stats.filter((s) => s.roundsSpoken > 0)
  if (speakers.length > 0) {
    const hardestSpeaker = [...speakers].sort((a, b) => {
      const aMiss = a.roundsSpoken - a.spokenDecoded
      const bMiss = b.roundsSpoken - b.spokenDecoded
      if (bMiss !== aMiss) return bMiss - aMiss
      return b.roundsSpoken - a.roundsSpoken
    })[0]
    const missedCount = hardestSpeaker.roundsSpoken - hardestSpeaker.spokenDecoded
    if (missedCount > 0) {
      awards.push({
        id: 'hardest-speaker',
        title: 'Hardest to Guess',
        playerName: hardestSpeaker.player.name,
        playerColor: hardestSpeaker.player.color,
        stat: `${missedCount} missed`,
        detail: 'Most rounds where the other player missed',
        icon: 'flame',
      })
    }
  }

  // 4. Longest Recording
  const longestRound = [...rounds].sort(
    (a, b) => b.originalClip.durationSec - a.originalClip.durationSec,
  )[0]
  if (longestRound) {
    const speaker = stats.find((s) => s.player.id === longestRound.speakerId)?.player
    if (speaker) {
      awards.push({
        id: 'longest-take',
        title: 'Longest Recording',
        playerName: speaker.name,
        playerColor: speaker.color,
        stat: `${longestRound.originalClip.durationSec.toFixed(1)}s`,
        detail: longestRound.secretWord
          ? `Longest clip: "${longestRound.secretWord}"`
          : `Longest clip of the game (Round ${longestRound.roundNumber})`,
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
    `OIBAF WRAPPED (${rounds.length} ${rounds.length === 1 ? 'round' : 'rounds'} • ${pct}% right)`,
    '',
    'SCOREBOARD:',
    ...stats.map((s) => {
      const bonuses: string[] = []
      if (s.fewestReplaysBonus > 0) bonuses.push('+1 fewest listens')
      if (s.fewestRedosBonus > 0) bonuses.push('+1 fewest re-records')
      const bonusNote = bonuses.length > 0 ? ` [${bonuses.join(', ')}]` : ''
      return `#${s.rank} ${s.player.name} — ${s.finalScore} ${s.finalScore === 1 ? 'pt' : 'pts'} (${s.correctGuesses}/${s.roundsGuessed} right)${bonusNote}`
    }),
    '',
    'ROUNDS:',
    ...rounds.map((r) => {
      const sp = stats.find((s) => s.player.id === r.speakerId)?.player.name ?? 'Speaker'
      const gu = stats.find((s) => s.player.id === r.guesserId)?.player.name ?? 'Guesser'
      const word = r.secretWord ? `"${r.secretWord}"` : `Round ${r.roundNumber}`
      const tag = r.correct ? (r.oneShotBonus ? 'GOT IT (1-SHOT +2)' : 'GOT IT') : 'MISSED'
      return `R${r.roundNumber}: ${sp} -> ${gu} | ${word} | ${tag}`
    }),
  ]
  return lines.join('\n')
}
