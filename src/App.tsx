import { useEffect, useMemo, useRef, useState } from 'react'
import { ActiveGameScreen } from './components/ActiveGameScreen'
import { LobbyScreen } from './components/LobbyScreen'
import { WrappedScreen } from './components/WrappedScreen'
import { prefetchCategory, type CategoryId } from './lib/categories'
import { getDevPreviewState } from './lib/devPreview'
import { clearCurrentGame, loadCurrentGame, saveCurrentGame } from './lib/sessionStore'
import { generateRandomRoundPairs, type TurnPair } from './lib/turnOrder'
import { PLAYER_COLORS } from './lib/wordBank'
import type { AudioClip, GamePhase, Player, RoundRecord } from './types/game'

function getFallbackPair(players: Player[], turnIndex: number): TurnPair {
  if (players.length < 2) {
    return { speakerId: players[0]?.id ?? '', guesserId: players[0]?.id ?? '' }
  }
  const speakerIdx = turnIndex % players.length
  const guesserIdx = (speakerIdx + 1) % players.length
  return {
    speakerId: players[speakerIdx].id,
    guesserId: players[guesserIdx].id,
  }
}

export interface VerdictFlash {
  guesserName: string
  speakerName: string
  correct: boolean
  oneShotBonus: boolean
  completedFullRound: number | null
  nonce: number
}

export function App() {
  const initialPreview = useMemo(() => (import.meta.env.DEV ? getDevPreviewState() : null), [])
  const [players, setPlayers] = useState<Player[]>(initialPreview?.players ?? [])
  const [phase, setPhase] = useState<GamePhase>(initialPreview?.phase ?? 'lobby')
  const [rounds, setRounds] = useState<RoundRecord[]>(initialPreview?.rounds ?? [])
  const [turnIndex, setTurnIndex] = useState(0)
  const [turnQueue, setTurnQueue] = useState<TurnPair[]>(() =>
    initialPreview?.players && initialPreview.players.length >= 2
      ? generateRandomRoundPairs(initialPreview.players)
      : [],
  )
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
  const [mimicRedos, setMimicRedos] = useState(0)
  const [finalReplays, setFinalReplays] = useState(0)

  // Nonces to drive automatic conveniences (auto-fill AI idea on new rounds, auto-play final clip after Side B)
  const [autoFillNonce, setAutoFillNonce] = useState(0)
  const [autoPlayFinalNonce, setAutoPlayFinalNonce] = useState(0)
  const [verdictFlash, setVerdictFlash] = useState<VerdictFlash | null>(null)
  const [hydrated, setHydrated] = useState(() => Boolean(initialPreview))

  // Restore the active game from IndexedDB on page refresh (skip in dev preview mode)
  useEffect(() => {
    if (initialPreview) return
    let cancelled = false
    void loadCurrentGame()
      .then((saved) => {
        if (cancelled) return
        if (saved) {
          setPlayers(saved.players)
          setPhase(saved.phase)
          setRounds(saved.rounds)
          setTurnIndex(saved.turnIndex)
          setTurnQueue(
            saved.turnQueue.length > saved.turnIndex
              ? saved.turnQueue
              : saved.players.length >= 2
                ? generateRandomRoundPairs(saved.players)
                : [],
          )
          setCategory(saved.category)
          setCustomTheme(saved.customTheme)
          setOverridePair(saved.overridePair)
          setSecretWord(saved.secretWord)
          setOriginalClip(saved.originalClip)
          setMimicClip(saved.mimicClip)
          setReversedReplays(saved.reversedReplays)
          setMimicRedos(saved.mimicRedos)
          setFinalReplays(saved.finalReplays)
          prefetchCategory(saved.category, saved.customTheme)
        }
      })
      .finally(() => {
        if (!cancelled) setHydrated(true)
      })
    return () => {
      cancelled = true
    }
  }, [initialPreview])

  // Keep a ref to latest snapshot for flush-on-pagehide + debounced IndexedDB persistence
  const latestStateRef = useRef({
    players,
    phase,
    rounds,
    turnIndex,
    turnQueue,
    category,
    customTheme,
    overridePair,
    secretWord,
    originalClip,
    mimicClip,
    reversedReplays,
    mimicRedos,
    finalReplays,
  })
  latestStateRef.current = {
    players,
    phase,
    rounds,
    turnIndex,
    turnQueue,
    category,
    customTheme,
    overridePair,
    secretWord,
    originalClip,
    mimicClip,
    reversedReplays,
    mimicRedos,
    finalReplays,
  }

  useEffect(() => {
    if (!hydrated || initialPreview) return
    const timer = window.setTimeout(() => {
      const s = latestStateRef.current
      if (
        s.phase === 'lobby' &&
        s.players.length === 0 &&
        s.rounds.length === 0 &&
        !s.customTheme.trim()
      ) {
        void clearCurrentGame()
      } else {
        void saveCurrentGame(s)
      }
    }, 180)
    return () => window.clearTimeout(timer)
  }, [
    hydrated,
    initialPreview,
    players,
    phase,
    rounds,
    turnIndex,
    turnQueue,
    category,
    customTheme,
    overridePair,
    secretWord,
    originalClip,
    mimicClip,
    reversedReplays,
    mimicRedos,
    finalReplays,
  ])

  useEffect(() => {
    if (!hydrated || initialPreview) return
    const flush = () => {
      const s = latestStateRef.current
      if (
        s.phase === 'lobby' &&
        s.players.length === 0 &&
        s.rounds.length === 0 &&
        !s.customTheme.trim()
      ) {
        return
      }
      void saveCurrentGame(s)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [hydrated, initialPreview])

  const currentPair = useMemo(() => {
    if (overridePair) return overridePair
    const scheduled = turnQueue[turnIndex]
    if (
      scheduled &&
      players.some((p) => p.id === scheduled.speakerId) &&
      players.some((p) => p.id === scheduled.guesserId)
    ) {
      return scheduled
    }
    return getFallbackPair(players, turnIndex)
  }, [overridePair, turnQueue, players, turnIndex])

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
    setMimicRedos(0)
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
    setTurnQueue(generateRandomRoundPairs(players))
    setVerdictFlash(null)
    resetCurrentRoundDraft()
    setPhase('record-original')
    setAutoFillNonce((n) => n + 1)
  }

  const handleMimicRecorded = (clip: AudioClip) => {
    setMimicClip(clip)
    setPhase('guess-verdict')
    setAutoPlayFinalNonce((n) => n + 1)
  }

  const handleRedoMimic = () => {
    setMimicRedos((c) => c + 1)
    setMimicClip(null)
    setPhase('record-mimic')
  }

  const handleMarkVerdict = (correct: boolean) => {
    if (!originalClip || !mimicClip) return
    const speaker = players.find((p) => p.id === currentPair.speakerId)
    const guesser = players.find((p) => p.id === currentPair.guesserId)
    const oneShotBonus = correct && reversedReplays <= 1 && mimicRedos === 0
    const guesserDelta = oneShotBonus ? 2 : 1

    const record: RoundRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : `r-${Date.now()}`,
      roundNumber: rounds.length + 1,
      speakerId: currentPair.speakerId,
      guesserId: currentPair.guesserId,
      secretWord: secretWord.trim(),
      originalClip,
      mimicClip,
      reversedReplays,
      mimicRedos,
      finalReplays,
      oneShotBonus,
      correct,
      completedAt: Date.now(),
    }

    setRounds((prev) => [...prev, record])
    if (correct) {
      setPlayers((prev) =>
        prev.map((p) => {
          if (p.id === currentPair.guesserId) {
            return { ...p, score: Math.round((p.score + guesserDelta) * 10) / 10 }
          }
          if (p.id === currentPair.speakerId) {
            return { ...p, score: Math.round((p.score + 0.5) * 10) / 10 }
          }
          return p
        }),
      )
    }

    const nextCompletedCount = rounds.length + 1
    const cycleSize = Math.max(1, players.length)
    const completedFullRound =
      nextCompletedCount % cycleSize === 0 ? nextCompletedCount / cycleSize : null

    const nextTurnIdx = turnIndex + 1
    if (nextTurnIdx >= turnQueue.length) {
      setTurnQueue((prev) => [
        ...prev,
        ...generateRandomRoundPairs(players, currentPair),
      ])
    }

    // Celebrate & auto-advance straight into the next round (marking when a full round completes!)
    setVerdictFlash({
      guesserName: guesser?.name ?? 'Player',
      speakerName: speaker?.name ?? 'Player',
      correct,
      oneShotBonus,
      completedFullRound,
      nonce: Date.now(),
    })
    setTurnIndex(nextTurnIdx)
    resetCurrentRoundDraft()
    setPhase('record-original')
    setAutoFillNonce((n) => n + 1)
  }

  const handleUndoLastRound = () => {
    if (rounds.length === 0) return
    const last = rounds[rounds.length - 1]
    setRounds((prev) => prev.slice(0, -1))
    if (last.correct) {
      const guesserDelta = last.oneShotBonus ? 2 : 1
      setPlayers((prev) =>
        prev.map((p) => {
          if (p.id === last.guesserId) {
            return { ...p, score: Math.max(0, Math.round((p.score - guesserDelta) * 10) / 10) }
          }
          if (p.id === last.speakerId) {
            return { ...p, score: Math.max(0, Math.round((p.score - 0.5) * 10) / 10) }
          }
          return p
        }),
      )
    }
    setTurnIndex((i) => Math.max(0, i - 1))
    setOverridePair({ speakerId: last.speakerId, guesserId: last.guesserId })
    setSecretWord(last.secretWord)
    setOriginalClip(last.originalClip)
    setMimicClip(last.mimicClip)
    setReversedReplays(last.reversedReplays)
    setMimicRedos(last.mimicRedos ?? 0)
    setFinalReplays(last.finalReplays)
    setVerdictFlash(null)
    setPhase('guess-verdict')
  }

  const handleUpdateRoundWord = (roundId: string, word: string) => {
    setRounds((prev) => prev.map((r) => (r.id === roundId ? { ...r, secretWord: word } : r)))
  }

  const handleGoBack = () => {
    switch (phase) {
      case 'record-original':
        if (rounds.length === 0) {
          resetCurrentRoundDraft()
          setPhase('lobby')
        } else {
          handleUndoLastRound()
        }
        break
      case 'record-mimic':
        setMimicClip(null)
        setPhase('record-original')
        break
      case 'guess-verdict':
        setMimicRedos((c) => c + 1)
        setMimicClip(null)
        setPhase('record-mimic')
        break
      case 'wrapped':
        if (rounds.length > 0) {
          setPhase('record-original')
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
    setTurnQueue(generateRandomRoundPairs(players))
    setVerdictFlash(null)
    resetCurrentRoundDraft()
    setPhase('record-original')
    setAutoFillNonce((n) => n + 1)
  }

  const handleNewParty = () => {
    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0 })))
    setRounds([])
    setTurnIndex(0)
    setTurnQueue([])
    setVerdictFlash(null)
    resetCurrentRoundDraft()
    setPhase('lobby')
  }

  if (!hydrated) {
    return <div className="min-h-dvh w-full" aria-busy="true" />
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
      roundNumber={rounds.length + 1}
      speakerId={currentPair.speakerId}
      guesserId={currentPair.guesserId}
      category={category}
      customTheme={customTheme}
      secretWord={secretWord}
      originalClip={originalClip}
      mimicClip={mimicClip}
      reversedReplays={reversedReplays}
      mimicRedos={mimicRedos}
      autoFillNonce={autoFillNonce}
      autoPlayFinalNonce={autoPlayFinalNonce}
      verdictFlash={verdictFlash}
      onDismissVerdictFlash={() => setVerdictFlash(null)}
      onUndoLastRound={handleUndoLastRound}
      onSelectCategory={handleSelectCategory}
      onChangeCustomTheme={setCustomTheme}
      onChangePair={(sp, gu) => setOverridePair({ speakerId: sp, guesserId: gu })}
      onChangeSecretWord={setSecretWord}
      onOriginalRecorded={setOriginalClip}
      onClearOriginal={() => setOriginalClip(null)}
      onPassToGuesser={() => setPhase('record-mimic')}
      onIncrementReversedReplay={() => setReversedReplays((c) => c + 1)}
      onMimicRecorded={handleMimicRecorded}
      onRedoMimic={handleRedoMimic}
      onIncrementFinalReplay={() => setFinalReplays((c) => c + 1)}
      onMarkVerdict={handleMarkVerdict}
      onGoBack={handleGoBack}
      onRestartGame={handlePlayAgainSamePlayers}
      onEndGame={() => setPhase('wrapped')}
      onBackToLobby={handleNewParty}
    />
  )
}

export default App
