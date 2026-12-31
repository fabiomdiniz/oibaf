import { useMemo, useState } from 'react'
import { ActiveGameScreen } from './components/ActiveGameScreen'
import { LobbyScreen } from './components/LobbyScreen'
import { WrappedScreen } from './components/WrappedScreen'
import { prefetchCategory, type CategoryId } from './lib/categories'
import { getDevPreviewState } from './lib/devPreview'
import { PLAYER_COLORS } from './lib/wordBank'
import type { AudioClip, GamePhase, Player, RoundRecord } from './types/game'

function getPairForTurn(players: Player[], turnIndex: number): {
  speakerId: string
  guesserId: string
} {
  if (players.length < 2) {
    return { speakerId: players[0]?.id ?? '', guesserId: players[0]?.id ?? '' }
  }
  const speakerIdx = turnIndex % players.length
  const cycle = Math.floor(turnIndex / players.length)
  const step = (cycle % (players.length - 1)) + 1
  const guesserIdx = (speakerIdx + step) % players.length
  return {
    speakerId: players[speakerIdx].id,
    guesserId: players[guesserIdx].id,
  }
}

export function App() {
  const initialPreview = useMemo(() => (import.meta.env.DEV ? getDevPreviewState() : null), [])
  const [players, setPlayers] = useState<Player[]>(initialPreview?.players ?? [])
  const [phase, setPhase] = useState<GamePhase>(initialPreview?.phase ?? 'lobby')
  const [rounds, setRounds] = useState<RoundRecord[]>(initialPreview?.rounds ?? [])
  const [turnIndex, setTurnIndex] = useState(0)
  const [category, setCategory] = useState<CategoryId>('br-celebrity')
  const [customTheme, setCustomTheme] = useState('')

  const [overridePair, setOverridePair] = useState<{
    speakerId: string
    guesserId: string
  } | null>(null)
  const [secretWord, setSecretWord] = useState(initialPreview?.secretWord ?? '')
  const [originalClip, setOriginalClip] = useState<AudioClip | null>(
    initialPreview?.originalClip ?? null,
  )
  const [mimicClip, setMimicClip] = useState<AudioClip | null>(initialPreview?.mimicClip ?? null)
  const [reversedReplays, setReversedReplays] = useState(0)
  const [finalReplays, setFinalReplays] = useState(0)

  const currentPair = useMemo(() => {
    if (overridePair) return overridePair
    return getPairForTurn(players, turnIndex)
  }, [overridePair, players, turnIndex])

  const nextPair = useMemo(() => getPairForTurn(players, turnIndex + 1), [players, turnIndex])

  const handleSelectCategory = (next: CategoryId) => {
    setCategory(next)
    prefetchCategory(next, customTheme)
  }

  const resetCurrentRoundDraft = () => {
    setOverridePair(null)
    setSecretWord('')
    setOriginalClip(null)
    setMimicClip(null)
    setReversedReplays(0)
    setFinalReplays(0)
  }

  const handleAddPlayer = (name: string) => {
    const color = PLAYER_COLORS[players.length % PLAYER_COLORS.length]
    const id = crypto.randomUUID ? crypto.randomUUID() : `p-${Date.now()}-${players.length}`
    setPlayers((prev) => [...prev, { id, name, color, score: 0 }])
  }

  const handleRemovePlayer = (id: string) => {
    setPlayers((prev) => prev.filter((p) => p.id !== id))
  }

  const handleClearPlayers = () => {
    setPlayers([])
  }

  const handleStartGame = () => {
    if (players.length < 2) return
    prefetchCategory(category, customTheme)
    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0 })))
    setRounds([])
    setTurnIndex(0)
    resetCurrentRoundDraft()
    setPhase('record-original')
  }

  const handleMarkVerdict = (correct: boolean) => {
    if (!originalClip || !mimicClip) return
    const record: RoundRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : `r-${Date.now()}`,
      roundNumber: rounds.length + 1,
      speakerId: currentPair.speakerId,
      guesserId: currentPair.guesserId,
      secretWord: secretWord.trim(),
      originalClip,
      mimicClip,
      reversedReplays,
      finalReplays,
      correct,
      completedAt: Date.now(),
    }

    setRounds((prev) => [...prev, record])
    if (correct) {
      setPlayers((prev) =>
        prev.map((p) => (p.id === currentPair.guesserId ? { ...p, score: p.score + 1 } : p)),
      )
    }
    setPhase('round-summary')
  }

  const handleNextRound = () => {
    setTurnIndex((i) => i + 1)
    resetCurrentRoundDraft()
    setPhase('record-original')
  }

  const handleUpdateRoundWord = (roundId: string, word: string) => {
    setRounds((prev) => prev.map((r) => (r.id === roundId ? { ...r, secretWord: word } : r)))
  }

  const handleGoBack = () => {
    switch (phase) {
      case 'record-original':
        if (rounds.length === 0) {
          setPhase('lobby')
        } else {
          const prevRound = rounds[rounds.length - 1]
          setTurnIndex((i) => Math.max(0, i - 1))
          setOverridePair({ speakerId: prevRound.speakerId, guesserId: prevRound.guesserId })
          setSecretWord(prevRound.secretWord)
          setOriginalClip(prevRound.originalClip)
          setMimicClip(prevRound.mimicClip)
          setReversedReplays(prevRound.reversedReplays)
          setFinalReplays(prevRound.finalReplays)
          setPhase('round-summary')
        }
        break
      case 'handoff':
        setPhase('record-original')
        break
      case 'record-mimic':
        setPhase('handoff')
        break
      case 'guess-verdict':
        setPhase('record-mimic')
        break
      case 'round-summary': {
        // Undo last verdict cleanly so players can re-score or re-listen
        const last = rounds[rounds.length - 1]
        if (!last) {
          setPhase('record-original')
          return
        }
        setRounds((prev) => prev.slice(0, -1))
        if (last.correct) {
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === last.guesserId ? { ...p, score: Math.max(0, p.score - 1) } : p,
            ),
          )
        }
        setOverridePair({ speakerId: last.speakerId, guesserId: last.guesserId })
        setSecretWord(last.secretWord)
        setOriginalClip(last.originalClip)
        setMimicClip(last.mimicClip)
        setReversedReplays(last.reversedReplays)
        setFinalReplays(last.finalReplays)
        setPhase('guess-verdict')
        break
      }
      case 'wrapped':
        if (rounds.length > 0) {
          const last = rounds[rounds.length - 1]
          setOverridePair({ speakerId: last.speakerId, guesserId: last.guesserId })
          setSecretWord(last.secretWord)
          setOriginalClip(last.originalClip)
          setMimicClip(last.mimicClip)
          setReversedReplays(last.reversedReplays)
          setFinalReplays(last.finalReplays)
          setPhase('round-summary')
        } else {
          setPhase('lobby')
        }
        break
      default:
        break
    }
  }

  const handlePlayAgainSamePlayers = () => {
    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0 })))
    setRounds([])
    setTurnIndex(0)
    resetCurrentRoundDraft()
    setPhase('record-original')
  }

  const handleNewParty = () => {
    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0 })))
    setRounds([])
    setTurnIndex(0)
    resetCurrentRoundDraft()
    setPhase('lobby')
  }

  if (phase === 'lobby') {
    return (
      <LobbyScreen
        players={players}
        category={category}
        customTheme={customTheme}
        onSelectCategory={handleSelectCategory}
        onChangeCustomTheme={setCustomTheme}
        onAddPlayer={handleAddPlayer}
        onRemovePlayer={handleRemovePlayer}
        onClearPlayers={handleClearPlayers}
        onStartGame={handleStartGame}
      />
    )
  }

  if (phase === 'wrapped') {
    return (
      <WrappedScreen
        players={players}
        rounds={rounds}
        initialView={initialPreview?.wrappedView ?? 'story'}
        onUpdateRoundWord={handleUpdateRoundWord}
        onBackToGame={handleGoBack}
        onPlayAgainSamePlayers={handlePlayAgainSamePlayers}
        onNewParty={handleNewParty}
      />
    )
  }

  return (
    <ActiveGameScreen
      players={players}
      rounds={rounds}
      phase={phase}
      roundNumber={phase === 'round-summary' ? rounds.length : rounds.length + 1}
      speakerId={currentPair.speakerId}
      guesserId={currentPair.guesserId}
      nextPair={nextPair}
      category={category}
      customTheme={customTheme}
      secretWord={secretWord}
      originalClip={originalClip}
      mimicClip={mimicClip}
      reversedReplays={reversedReplays}
      lastCompletedRound={rounds[rounds.length - 1] ?? null}
      onSelectCategory={handleSelectCategory}
      onChangeCustomTheme={setCustomTheme}
      onChangePair={(sp, gu) => setOverridePair({ speakerId: sp, guesserId: gu })}
      onChangeSecretWord={setSecretWord}
      onOriginalRecorded={setOriginalClip}
      onClearOriginal={() => setOriginalClip(null)}
      onProceedToHandoff={() => setPhase('handoff')}
      onGuesserReady={() => setPhase('record-mimic')}
      onIncrementReversedReplay={() => setReversedReplays((c) => c + 1)}
      onMimicRecorded={setMimicClip}
      onClearMimic={() => setMimicClip(null)}
      onProceedToGuess={() => setPhase('guess-verdict')}
      onIncrementFinalReplay={() => setFinalReplays((c) => c + 1)}
      onMarkVerdict={handleMarkVerdict}
      onNextRound={handleNextRound}
      onGoBack={handleGoBack}
      onRestartGame={handlePlayAgainSamePlayers}
      onEndGame={() => setPhase('wrapped')}
      onBackToLobby={handleNewParty}
    />
  )
}

export default App
