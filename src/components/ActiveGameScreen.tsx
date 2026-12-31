import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Dices,
  Disc3,
  Eject,
  Eye,
  Gauge,
  Loader2,
  Mic,
  Play,
  Rewind,
  RotateCcw,
  Square,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import {
  formatTime,
  playAudioBuffer,
  playBeforeAndAfter,
  startMicRecording,
  stopAllPlayback,
  type RecordingSession,
} from '../lib/audioEngine'
import {
  getNextCategoryPrompt,
  PROMPT_CATEGORIES,
  type CategoryId,
} from '../lib/categories'
import { isMechSfxMuted, playMechClick, setMechSfxMuted } from '../lib/mechSfx'
import type { AudioClip, GamePhase, Player, RoundRecord } from '../types/game'
import { LedVuMeter } from './LedVuMeter'
import { PlayerAvatar } from './PlayerAvatar'
import {
  WalkmanDeck3D,
  type WalkmanActionEvent,
  type WalkmanTransport,
} from './WalkmanDeck3D'

interface ActiveGameScreenProps {
  players: Player[]
  rounds: RoundRecord[]
  phase: Exclude<GamePhase, 'lobby' | 'wrapped'>
  roundNumber: number
  speakerId: string
  guesserId: string
  nextPair: { speakerId: string; guesserId: string }
  category: CategoryId
  customTheme: string
  secretWord: string
  originalClip: AudioClip | null
  mimicClip: AudioClip | null
  reversedReplays: number
  lastCompletedRound: RoundRecord | null
  onSelectCategory: (category: CategoryId) => void
  onChangeCustomTheme: (theme: string) => void
  onChangePair: (speakerId: string, guesserId: string) => void
  onChangeSecretWord: (word: string) => void
  onOriginalRecorded: (clip: AudioClip) => void
  onClearOriginal: () => void
  onProceedToHandoff: () => void
  onGuesserReady: () => void
  onIncrementReversedReplay: () => void
  onMimicRecorded: (clip: AudioClip) => void
  onClearMimic: () => void
  onProceedToGuess: () => void
  onIncrementFinalReplay: () => void
  onMarkVerdict: (correct: boolean) => void
  onNextRound: () => void
  onGoBack: () => void
  onRestartGame: () => void
  onEndGame: () => void
  onBackToLobby: () => void
}

type PlayingSlot =
  | 'none'
  | 'original'
  | 'original-reversed'
  | 'mimic'
  | 'final-reversed'
  | 'before-after'

const MAX_RECORD_MS = 12000

export function ActiveGameScreen({
  players,
  rounds,
  phase,
  roundNumber,
  speakerId,
  guesserId,
  nextPair,
  category,
  customTheme,
  secretWord,
  originalClip,
  mimicClip,
  reversedReplays,
  lastCompletedRound,
  onSelectCategory,
  onChangeCustomTheme,
  onChangePair,
  onChangeSecretWord,
  onOriginalRecorded,
  onClearOriginal,
  onProceedToHandoff,
  onGuesserReady,
  onIncrementReversedReplay,
  onMimicRecorded,
  onClearMimic,
  onProceedToGuess,
  onIncrementFinalReplay,
  onMarkVerdict,
  onNextRound,
  onGoBack,
  onRestartGame,
  onEndGame,
  onBackToLobby,
}: ActiveGameScreenProps) {
  const [playingSlot, setPlayingSlot] = useState<PlayingSlot>('none')
  const [progress, setProgress] = useState(0)
  const [secondProgress, setSecondProgress] = useState(0)
  const [beforeAfterStage, setBeforeAfterStage] = useState<'first' | 'gap' | 'second' | 'idle'>(
    'idle',
  )
  const [slowMode, setSlowMode] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [showScoreboard, setShowScoreboard] = useState(false)
  const [showPairPicker, setShowPairPicker] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [sfxMuted, setSfxMutedState] = useState(() => isMechSfxMuted())
  const [loadingIdea, setLoadingIdea] = useState(false)
  const [ideaSource, setIdeaSource] = useState<'ai' | 'local' | null>(null)

  // Live 3D Walkman choreography event trigger
  const [actionEvent, setActionEvent] = useState<WalkmanActionEvent>(null)
  const [actionNonce, setActionNonce] = useState(0)

  const [isRecording, setIsRecording] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [vuLevel, setVuLevel] = useState(0)
  const [recError, setRecError] = useState<string | null>(null)
  const recSessionRef = useRef<RecordingSession | null>(null)
  const mountedRef = useRef(true)

  const triggerWalkman = (ev: WalkmanActionEvent) => {
    setActionEvent(ev)
    setActionNonce((n) => n + 1)
  }

  const speaker = players.find((p) => p.id === speakerId) ?? players[0]
  const guesser = players.find((p) => p.id === guesserId) ?? players[1]
  const nextSpeaker = players.find((p) => p.id === nextPair.speakerId) ?? players[0]
  const nextGuesser = players.find((p) => p.id === nextPair.guesserId) ?? players[1]
  const sortedPlayers = [...players].sort((a, b) => b.score - a.score)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      recSessionRef.current?.cancel()
      stopAllPlayback()
    }
  }, [])

  useEffect(() => {
    recSessionRef.current?.cancel()
    recSessionRef.current = null
    stopAllPlayback()
    setIsRecording(false)
    setIsProcessing(false)
    setElapsedMs(0)
    setVuLevel(0)
    setRecError(null)
    setPlayingSlot('none')
    setProgress(0)
    setSecondProgress(0)
    setBeforeAfterStage('idle')
    setShowPairPicker(false)
    setConfirmEnd(false)
    setConfirmRestart(false)
    setIdeaSource(null)
    if (phase !== 'guess-verdict') {
      setRevealed(false)
    }
  }, [phase, roundNumber])

  const handleGenerateIdea = async () => {
    if (loadingIdea) return
    if (category === 'custom' && customTheme.trim().length < 2) return
    playMechClick('press')
    triggerWalkman('hotline')
    setLoadingIdea(true)
    try {
      const { prompt, fromAi } = await getNextCategoryPrompt(category, customTheme)
      if (mountedRef.current) {
        onChangeSecretWord(prompt)
        setIdeaSource(fromAi ? 'ai' : 'local')
      }
    } finally {
      if (mountedRef.current) setLoadingIdea(false)
    }
  }

  const handleToggleRecord = async (target: 'original' | 'mimic') => {
    if (isProcessing) return
    setRecError(null)

    if (isRecording && recSessionRef.current) {
      playMechClick('stop')
      setIsRecording(false)
      setIsProcessing(true)
      const session = recSessionRef.current
      recSessionRef.current = null
      try {
        const clip = await session.stop()
        if (mountedRef.current) {
          setIsProcessing(false)
          setElapsedMs(0)
          setVuLevel(0)
          if (target === 'original') onOriginalRecorded(clip)
          else onMimicRecorded(clip)
        }
      } catch (err) {
        if (mountedRef.current) {
          setIsProcessing(false)
          setElapsedMs(0)
          setVuLevel(0)
          const msg = err instanceof Error ? err.message : 'Recording failed.'
          if (msg !== 'CANCELLED') setRecError(msg)
        }
      }
      return
    }

    stopAllPlayback()
    setPlayingSlot('none')
    playMechClick('rec')
    try {
      const session = await startMicRecording({
        maxDurationMs: MAX_RECORD_MS,
        onElapsedMs: (ms) => {
          if (mountedRef.current) setElapsedMs(ms)
        },
        onLiveLevels: (levels) => {
          if (mountedRef.current) {
            const avg = levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length)
            setVuLevel(Math.min(1, avg * 1.45))
          }
        },
        onAutoStop: (clip) => {
          recSessionRef.current = null
          if (mountedRef.current) {
            setIsRecording(false)
            setIsProcessing(false)
            setElapsedMs(0)
            setVuLevel(0)
            if (target === 'original') onOriginalRecorded(clip)
            else onMimicRecorded(clip)
          }
        },
        onError: (err) => {
          recSessionRef.current = null
          if (mountedRef.current) {
            setIsRecording(false)
            setIsProcessing(false)
            setRecError(err.message)
          }
        },
      })
      if (!mountedRef.current) {
        session.cancel()
        return
      }
      recSessionRef.current = session
      setIsRecording(true)
      setElapsedMs(0)
    } catch (err) {
      if (mountedRef.current) {
        const raw = err instanceof Error ? err.message : 'Microphone access failed.'
        const isDenied =
          raw.toLowerCase().includes('permission') ||
          raw.toLowerCase().includes('denied') ||
          raw.toLowerCase().includes('notallowed')
        setRecError(
          isDenied
            ? 'Microphone blocked. Allow mic access in browser settings and press REC again.'
            : raw,
        )
      }
    }
  }

  const togglePlay = (
    slot: Exclude<PlayingSlot, 'none' | 'before-after'>,
    buffer: AudioBuffer,
    options?: { rate?: number; onStart?: () => void },
  ) => {
    if (isRecording) return
    if (playingSlot === slot) {
      playMechClick('stop')
      stopAllPlayback()
      setPlayingSlot('none')
      setProgress(0)
      setVuLevel(0)
      return
    }
    playMechClick('press')
    options?.onStart?.()
    setPlayingSlot(slot)
    setProgress(0)
    playAudioBuffer(buffer, {
      playbackRate: options?.rate ?? 1,
      onProgress: (p) => {
        setProgress(p)
        setVuLevel(0.35 + Math.abs(Math.sin(p * 26)) * 0.52)
      },
      onEnded: () => {
        setPlayingSlot('none')
        setProgress(0)
        setVuLevel(0)
      },
    })
  }

  const toggleBeforeAfter = (orig: AudioBuffer, finalRev: AudioBuffer) => {
    if (playingSlot === 'before-after') {
      playMechClick('stop')
      stopAllPlayback()
      setPlayingSlot('none')
      setProgress(0)
      setSecondProgress(0)
      setBeforeAfterStage('idle')
      setVuLevel(0)
      return
    }
    playMechClick('press')
    setPlayingSlot('before-after')
    setProgress(0)
    setSecondProgress(0)
    playBeforeAndAfter(orig, finalRev, {
      onStage: (stage) => setBeforeAfterStage(stage),
      onFirstProgress: (p) => {
        setProgress(p)
        setVuLevel(0.38 + Math.abs(Math.sin(p * 24)) * 0.5)
      },
      onSecondProgress: (p) => {
        setSecondProgress(p)
        setVuLevel(0.38 + Math.abs(Math.cos(p * 24)) * 0.5)
      },
      onEnded: () => {
        setPlayingSlot('none')
        setProgress(0)
        setSecondProgress(0)
        setBeforeAfterStage('idle')
        setVuLevel(0)
      },
    })
  }

  const handleEndButton = () => {
    playMechClick('eject')
    if (rounds.length === 0) {
      stopAllPlayback()
      onBackToLobby()
      return
    }
    if (phase === 'round-summary') {
      stopAllPlayback()
      onEndGame()
      return
    }
    setConfirmEnd(true)
  }

  const cassetteSide: 'A' | 'B' =
    phase === 'record-original'
      ? 'A'
      : phase === 'guess-verdict' && (playingSlot === 'original' || beforeAfterStage === 'first')
        ? 'A'
        : phase === 'round-summary' && beforeAfterStage === 'first'
          ? 'A'
          : 'B'

  const cassetteTransport: WalkmanTransport = isRecording
    ? 'recording'
    : playingSlot === 'original-reversed' ||
        playingSlot === 'final-reversed' ||
        (playingSlot === 'before-after' && beforeAfterStage === 'second')
      ? 'playing-reverse'
      : playingSlot === 'original' ||
          playingSlot === 'mimic' ||
          (playingSlot === 'before-after' && beforeAfterStage === 'first')
        ? 'playing-forward'
        : phase === 'handoff'
          ? 'ejecting'
          : 'idle'

  const activeProgress = isRecording
    ? elapsedMs / MAX_RECORD_MS
    : playingSlot === 'before-after' && beforeAfterStage === 'second'
      ? secondProgress
      : playingSlot !== 'none'
        ? progress
        : 0.3

  const counterSeconds = isRecording
    ? elapsedMs / 1000
    : playingSlot === 'original' || playingSlot === 'original-reversed'
      ? (originalClip?.durationSec ?? 0) * progress
      : playingSlot === 'mimic' || playingSlot === 'final-reversed'
        ? (mimicClip?.durationSec ?? 0) * progress
        : phase === 'record-original'
          ? (originalClip?.durationSec ?? 0)
          : (mimicClip?.durationSec ?? originalClip?.durationSec ?? 0)

  // Redact Side A immediately on handoff, record-mimic, and unrevealed guess-verdict so the flip NEVER exposes the word!
  const isSideASecretVisible =
    phase === 'record-original' ||
    phase === 'round-summary' ||
    (phase === 'guess-verdict' && revealed)

  const sideATitle = isSideASecretVisible
    ? (phase === 'round-summary'
        ? lastCompletedRound?.secretWord || `Tape ${roundNumber}`
        : secretWord.trim() || speaker.name)
    : '••• HIDDEN •••'

  const sideASubtitle = `R${roundNumber} • ${speaker.name}`
  const sideBTitle = phase === 'handoff' ? `Pass to ${guesser.name}` : `${guesser.name} • Side B`
  const sideBSubtitle = `R${roundNumber} • ${speaker.name} -> ${guesser.name}`

  const sideAAccent =
    phase === 'round-summary'
      ? lastCompletedRound?.correct
        ? '#22A055'
        : '#E03131'
      : speaker.color

  const backLabel =
    phase === 'record-original'
      ? rounds.length === 0
        ? 'LOBBY'
        : 'PREV'
      : phase === 'handoff'
        ? 'SIDE A'
        : phase === 'record-mimic'
          ? 'HANDOFF'
          : phase === 'guess-verdict'
            ? 'SIDE B'
            : 'RESCORE'

  const handleBackClick = () => {
    playMechClick('stop')
    stopAllPlayback()
    onGoBack()
  }

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[1440px] flex-col p-1.5 sm:p-3 lg:p-4">
      <div className="walkman-shell relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] p-2.5 sm:rounded-[24px] sm:p-4 lg:p-5">
        <span className="screw-head absolute top-2.5 left-2.5" aria-hidden="true" />
        <span className="screw-head absolute top-2.5 right-2.5" aria-hidden="true" />
        <span className="screw-head absolute bottom-2.5 left-2.5" aria-hidden="true" />
        <span className="screw-head absolute right-2.5 bottom-2.5" aria-hidden="true" />

        {/* Compact Utility Controls Strip (no bulky header) */}
        <div className="mb-2 flex shrink-0 items-center justify-between gap-1.5 sm:mb-2.5 lg:mb-3">
          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleBackClick}
              aria-label={`Back to ${backLabel}`}
              title={`Back to ${backLabel}`}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-[#0F172A]/75 px-2.5 font-mono text-xs font-bold text-[#F1F5F9] hover:bg-[#1E293B] sm:h-9 sm:px-3 sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4 stroke-[2.5]" />
              <span className="hidden sm:inline">{backLabel}</span>
            </button>
            <span className="whitespace-nowrap rounded-lg border border-white/15 bg-[#0F172A]/85 px-2.5 py-1 font-mono text-xs font-bold text-[#F5EFE0] tabular-nums sm:text-sm">
              R{roundNumber}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !sfxMuted
                setSfxMutedState(next)
                setMechSfxMuted(next)
              }}
              aria-label={sfxMuted ? 'Unmute button clicks' : 'Mute button clicks'}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/20 bg-[#0F172A]/75 text-[#E2E8F0] hover:bg-[#1E293B] sm:h-9 sm:w-9"
            >
              {sfxMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                playMechClick('press')
                setShowScoreboard(false)
                setConfirmEnd(false)
                setConfirmRestart((v) => !v)
              }}
              aria-label="Restart whole game"
              title="Restart whole game"
              className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-[#0F172A]/75 px-2.5 font-mono text-xs font-bold text-[#E2E8F0] hover:bg-[#1E293B] sm:h-9 sm:px-3 sm:text-sm"
            >
              <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden min-[440px]:inline">RESTART</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playMechClick('press')
                setConfirmRestart(false)
                setConfirmEnd(false)
                setShowScoreboard((v) => !v)
              }}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-[#0F172A]/75 px-2.5 font-mono text-xs font-bold text-[#F1F5F9] hover:bg-[#1E293B] sm:h-9 sm:px-3 sm:text-sm"
            >
              <Trophy className="h-3.5 w-3.5 text-[#F25C22] sm:h-4 sm:w-4" />
              <span>PTS</span>
              {showScoreboard ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmRestart(false)
                setShowScoreboard(false)
                handleEndButton()
              }}
              className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 font-mono text-xs font-bold sm:h-9 sm:px-3 sm:text-sm ${
                rounds.length > 0
                  ? 'bg-[#E03131] text-white hover:bg-[#F03E3E]'
                  : 'border border-white/20 bg-[#0F172A]/90 text-[#F5EFE0] hover:bg-[#1E293B]'
              }`}
            >
              <Disc3 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>{rounds.length > 0 ? 'END' : 'LOBBY'}</span>
            </button>
          </div>
        </div>

        {/* Restart Whole Game Confirmation Overlay */}
        {confirmRestart && (
          <div
            role="dialog"
            aria-label="Restart game confirmation"
            className="machined-slate animate-deck-in absolute inset-x-2.5 top-[48px] z-30 rounded-xl border border-[#F25C22]/70 p-4 shadow-2xl sm:inset-x-4 sm:top-[60px] lg:left-auto lg:right-5 lg:w-[440px]"
          >
            <p className="font-display text-lg font-bold text-white">Restart whole game?</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  playMechClick('eject')
                  stopAllPlayback()
                  setConfirmRestart(false)
                  onRestartGame()
                }}
                className="piano-key cursor-pointer bg-[#F25C22] px-3 py-2.5 font-display text-sm font-bold text-white uppercase sm:text-base"
              >
                Same Players
              </button>
              <button
                type="button"
                onClick={() => {
                  playMechClick('eject')
                  stopAllPlayback()
                  setConfirmRestart(false)
                  onBackToLobby()
                }}
                className="piano-key brushed-aluminum cursor-pointer px-3 py-2.5 font-display text-sm font-bold text-[#142540] uppercase sm:text-base"
              >
                New Crew
              </button>
            </div>
            <button
              type="button"
              onClick={() => setConfirmRestart(false)}
              className="mt-2 w-full cursor-pointer rounded-lg bg-[#334155] py-2 font-mono text-xs font-bold text-[#E2E8F0] hover:bg-[#475569]"
            >
              CANCEL
            </button>
          </div>
        )}

        {/* Scoreboard Overlay Drawer (floats over deck so it never causes scroll) */}
        {showScoreboard && (
          <section
            aria-label="Scoreboard"
            className="jcard-paper animate-deck-in absolute inset-x-2.5 top-[48px] z-30 max-h-[60dvh] overflow-y-auto rounded-xl p-3.5 shadow-2xl sm:inset-x-4 sm:top-[58px] lg:left-auto lg:right-5 lg:w-[420px]"
          >
            <div className="mb-2 flex items-center justify-between border-b-2 border-[#1C2B4B] pb-1">
              <span className="font-display text-sm font-bold text-[#1C2B4B] uppercase">
                STANDINGS • R{roundNumber}
              </span>
              <button
                type="button"
                onClick={() => setShowScoreboard(false)}
                aria-label="Close scoreboard"
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded bg-[#1C2B4B]/10 text-[#1C2B4B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-1.5">
              {sortedPlayers.map((p, idx) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded-lg bg-[#FFFDF8]/95 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 font-mono text-xs font-bold text-[#475569] tabular-nums">
                      #{idx + 1}
                    </span>
                    <PlayerAvatar name={p.name} color={p.color} size="xs" />
                    <span className="font-hand text-2xl leading-none font-bold text-[#162442]">
                      {p.name}
                    </span>
                  </div>
                  <span className="rounded bg-[#1C2B4B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F6F1E3] tabular-nums">
                    {p.score} {p.score === 1 ? 'PT' : 'PTS'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* End Game Confirmation Overlay */}
        {confirmEnd && (
          <div
            role="dialog"
            aria-label="End game confirmation"
            className="machined-slate animate-deck-in absolute inset-x-2.5 top-[48px] z-30 rounded-xl border border-[#F25C22]/70 p-4 shadow-2xl sm:inset-x-4 sm:top-[58px] lg:left-auto lg:right-5 lg:w-[420px]"
          >
            <p className="font-display text-lg font-bold text-white">
              End game ({rounds.length} {rounds.length === 1 ? 'round' : 'rounds'})?
            </p>
            <div className="mt-3 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  stopAllPlayback()
                  onEndGame()
                }}
                className="piano-key flex-1 cursor-pointer bg-[#F25C22] px-4 py-2.5 font-display text-base font-bold text-white uppercase"
              >
                Open Wrapped
              </button>
              <button
                type="button"
                onClick={() => setConfirmEnd(false)}
                className="piano-key cursor-pointer bg-[#334155] px-4 py-2.5 text-sm font-bold text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Full-Height Responsive Stage: Flex-Column on Mobile (Zero Scroll), 2-Column Studio Deck on Desktop */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-12 lg:gap-5">
          {/* LEFT COLUMN: FULL REACTIVE 3D WALKMAN + VU/COUNTER */}
          <div className="flex min-h-[155px] flex-1 flex-col gap-2 lg:col-span-7 lg:min-h-0 lg:gap-3">
            <WalkmanDeck3D
              transport={cassetteTransport}
              side={cassetteSide}
              progress={activeProgress}
              vuLevel={vuLevel}
              sideATitle={sideATitle}
              sideASubtitle={sideASubtitle}
              sideAAccent={sideAAccent}
              sideBTitle={sideBTitle}
              sideBSubtitle={sideBSubtitle}
              sideBAccent={guesser.color}
              actionEvent={actionEvent}
              actionNonce={actionNonce}
              onManualFlip={() => {
                playMechClick('eject')
                triggerWalkman('flip')
              }}
              heightClass="h-full min-h-[120px] flex-1"
            />

            {/* Mechanical Tape Counter + 14-LED VU Peak Meter */}
            <div className="machined-slate flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5">
              <div className="tape-counter rounded px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-[#F8FAFC] tabular-nums sm:text-base lg:text-lg">
                {formatTime(counterSeconds)}
              </div>
              <div className="flex-1">
                <LedVuMeter
                  level={vuLevel}
                  isActive={isRecording || playingSlot !== 'none'}
                  label="VU"
                />
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: PHASE CONTROLS */}
          <main
            key={phase}
            className="animate-deck-in flex shrink-0 flex-col gap-2 sm:gap-3 lg:col-span-5 lg:min-h-0 lg:justify-between lg:overflow-y-auto"
          >
            <div className="space-y-2 sm:space-y-3">
              {/* PHASE 1: SPEAKER RECORDS SIDE A */}
              {phase === 'record-original' && (
                <>
                  <div className="machined-slate flex items-center justify-between gap-2 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar name={speaker.name} color={speaker.color} size="sm" />
                      <h1 className="truncate font-display text-base font-bold text-white sm:text-xl lg:text-2xl">
                        {speaker.name} <span className="text-[#94A3B8]">→</span> {guesser.name}
                      </h1>
                    </div>
                    {players.length > 2 && !originalClip && (
                      <button
                        type="button"
                        onClick={() => setShowPairPicker((v) => !v)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#475569] bg-[#1E293B] px-2.5 py-1.5 font-mono text-xs font-bold text-[#E2E8F0] hover:bg-[#334155] sm:text-sm"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        SWAP
                      </button>
                    )}
                  </div>

                  {showPairPicker && (
                    <div className="machined-slate grid grid-cols-2 gap-2.5 rounded-xl p-3">
                      <label className="text-xs font-bold text-[#CBD5E1]">
                        SPEAKER
                        <select
                          value={speakerId}
                          onChange={(e) => {
                            const nextSp = e.target.value
                            const nextGu =
                              nextSp === guesserId
                                ? (players.find((p) => p.id !== nextSp)?.id ?? guesserId)
                                : guesserId
                            onChangePair(nextSp, nextGu)
                          }}
                          className="mt-1 w-full rounded-lg bg-[#0F172A] px-2.5 py-2 text-sm font-semibold text-white"
                        >
                          {players.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-bold text-[#CBD5E1]">
                        GUESSER
                        <select
                          value={guesserId}
                          onChange={(e) => {
                            const nextGu = e.target.value
                            const nextSp =
                              nextGu === speakerId
                                ? (players.find((p) => p.id !== nextGu)?.id ?? speakerId)
                                : speakerId
                            onChangePair(nextSp, nextGu)
                          }}
                          className="mt-1 w-full rounded-lg bg-[#0F172A] px-2.5 py-2 text-sm font-semibold text-white"
                        >
                          {players.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}

                  {/* Category selector + Cue input + HOT LINE Idea key */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <label htmlFor="turn-category-select" className="sr-only">
                        Prompt category
                      </label>
                      <select
                        id="turn-category-select"
                        value={category}
                        onChange={(e) => {
                          playMechClick('press')
                          onSelectCategory(e.target.value as CategoryId)
                        }}
                        className="min-w-0 flex-1 cursor-pointer rounded-xl border border-[#3B465E] bg-[#0F141F] px-2.5 py-2.5 font-mono text-[13px] font-semibold text-[#F8FAFC] focus:border-[#F25C22] focus:outline-none sm:px-3 sm:text-base"
                      >
                        {PROMPT_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={loadingIdea || (category === 'custom' && customTheme.trim().length < 2)}
                        onClick={handleGenerateIdea}
                        title={
                          category === 'custom' && customTheme.trim().length < 2
                            ? 'Enter a custom theme first'
                            : ideaSource === 'ai'
                              ? 'Live Gemini suggestion'
                              : ideaSource === 'local'
                                ? 'Offline fallback suggestion'
                                : 'Generate suggestion'
                        }
                        className="piano-key inline-flex shrink-0 cursor-pointer items-center gap-1.5 bg-[#F25C22] px-2.5 py-2.5 font-mono text-sm font-bold text-white uppercase sm:px-4 sm:text-base"
                      >
                        {loadingIdea ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Dices className="h-4 w-4" />
                        )}
                        <span>IDEA</span>
                        <span
                          aria-label={
                            ideaSource === 'ai'
                              ? 'Generated by Gemini AI'
                              : ideaSource === 'local'
                                ? 'Local fallback list'
                                : 'Idle'
                          }
                          className="inline-flex items-center gap-1 rounded bg-[#11151D]/35 px-1.5 py-0.5 text-[10px] tracking-wider sm:text-xs"
                        >
                          <span
                            className={`h-2 w-2 rounded-full transition-all ${
                              ideaSource === 'ai'
                                ? 'bg-[#22C55E] shadow-[0_0_6px_#22C55E]'
                                : ideaSource === 'local'
                                  ? 'bg-[#F59E0B] shadow-[0_0_5px_#F59E0B]'
                                  : 'bg-[#CBD5E1]/40'
                            }`}
                          />
                          AI
                        </span>
                      </button>
                    </div>

                    {category === 'custom' && (
                      <div>
                        <label htmlFor="turn-custom-theme" className="sr-only">
                          Custom category theme
                        </label>
                        <input
                          id="turn-custom-theme"
                          type="text"
                          value={customTheme}
                          onChange={(e) => {
                            onChangeCustomTheme(e.target.value)
                            if (ideaSource) setIdeaSource(null)
                          }}
                          placeholder="Custom theme (e.g. 90s cartoons, Anime)..."
                          maxLength={80}
                          autoComplete="off"
                          className="w-full rounded-xl border border-[#F25C22]/80 bg-[#0F141F] px-3 py-2 text-base font-semibold text-[#FDBA74] placeholder:text-[#94A3B8] focus:border-[#F25C22] focus:outline-none sm:py-2.5"
                        />
                      </div>
                    )}

                    <label htmlFor="secret-word-input" className="sr-only">
                      Word or phrase (optional)
                    </label>
                    <input
                      id="secret-word-input"
                      type="text"
                      value={secretWord}
                      onChange={(e) => {
                        onChangeSecretWord(e.target.value)
                        if (ideaSource) setIdeaSource(null)
                      }}
                      placeholder="Word / phrase (optional)..."
                      maxLength={60}
                      autoComplete="off"
                      className="w-full rounded-xl border border-[#3B465E] bg-[#0F141F] px-3.5 py-2.5 text-base font-semibold text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#F25C22] focus:outline-none sm:py-3 sm:text-lg"
                    />
                  </div>

                  {recError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-[#EF4444]/60 bg-[#450A0A]/80 px-3 py-2 text-sm font-medium text-[#FECACA]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
                      <span>{recError}</span>
                    </div>
                  )}

                  {!originalClip ? (
                    <button
                      type="button"
                      data-latched={isRecording}
                      disabled={isProcessing}
                      onClick={() => handleToggleRecord('original')}
                      className={`piano-key flex w-full cursor-pointer flex-col items-center justify-center gap-1 py-4 sm:py-5 ${
                        isRecording
                          ? 'bg-[#B91C1C] text-white'
                          : 'bg-[#E03131] text-white hover:bg-[#EE3B3B]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 font-display text-xl font-bold tracking-wider uppercase sm:text-2xl">
                        {isRecording ? (
                          <>
                            <Square className="h-6 w-6 fill-current" />
                            <span>STOP</span>
                          </>
                        ) : (
                          <>
                            <Mic className="h-6 w-6 stroke-[2.5]" />
                            <span>{isProcessing ? 'PROCESSING...' : 'REC SIDE A'}</span>
                          </>
                        )}
                      </div>
                      <span className="key-ridges mt-1 h-1.5 w-28 rounded-full opacity-70" />
                    </button>
                  ) : (
                    <div className="space-y-2 sm:space-y-2.5">
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          data-latched={playingSlot === 'original'}
                          onClick={() => togglePlay('original', originalClip.buffer)}
                          className="piano-key brushed-aluminum flex cursor-pointer flex-col items-center justify-center gap-1 py-2.5 font-mono text-xs font-bold text-[#142540] sm:py-3 sm:text-sm"
                        >
                          {playingSlot === 'original' ? (
                            <Square className="h-4 w-4 fill-current text-[#E03131]" />
                          ) : (
                            <Play className="h-4 w-4 fill-current" />
                          )}
                          <span>{playingSlot === 'original' ? 'STOP' : 'PLAY A'}</span>
                        </button>

                        <button
                          type="button"
                          data-latched={playingSlot === 'original-reversed'}
                          onClick={() => togglePlay('original-reversed', originalClip.reversedBuffer)}
                          className="piano-key flex cursor-pointer flex-col items-center justify-center gap-1 bg-[#F25C22] py-2.5 font-mono text-xs font-bold text-white sm:py-3 sm:text-sm"
                        >
                          {playingSlot === 'original-reversed' ? (
                            <Square className="h-4 w-4 fill-current" />
                          ) : (
                            <Rewind className="h-4 w-4 stroke-[2.5]" />
                          )}
                          <span>{playingSlot === 'original-reversed' ? 'STOP' : 'REV PLAY'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            playMechClick('stop')
                            stopAllPlayback()
                            onClearOriginal()
                          }}
                          className="piano-key flex cursor-pointer flex-col items-center justify-center gap-1 bg-[#2D3648] py-2.5 font-mono text-xs font-bold text-[#E2E8F0] sm:py-3 sm:text-sm"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>REDO</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          playMechClick('eject')
                          stopAllPlayback()
                          onProceedToHandoff()
                        }}
                        className="piano-key flex w-full cursor-pointer items-center justify-center gap-2.5 bg-[#22A055] px-5 py-3.5 font-display text-lg font-bold tracking-wider text-white uppercase sm:py-4 sm:text-xl"
                      >
                        <Eject className="h-5 w-5 sm:h-6 sm:w-6" />
                        <span>PASS TO {guesser.name}</span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* PHASE 2: HANDOFF (3D DOOR OPENS & FLIPS K7 TO SIDE B!) */}
              {phase === 'handoff' && (
                <div className="machined-slate space-y-4 rounded-2xl p-4 text-center sm:p-6">
                  <div className="flex flex-col items-center gap-2.5">
                    <PlayerAvatar name={guesser.name} color={guesser.color} size="lg" />
                    <h1 className="font-display text-2xl font-bold text-white uppercase sm:text-3xl lg:text-4xl">
                      Pass to {guesser.name}
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playMechClick('press')
                      onGuesserReady()
                    }}
                    className="piano-key flex w-full cursor-pointer items-center justify-center gap-2.5 bg-[#22A055] px-5 py-4 font-display text-xl font-bold tracking-wider text-white uppercase sm:py-5 sm:text-2xl"
                  >
                    <Play className="h-6 w-6 fill-current" />
                    <span>START SIDE B</span>
                  </button>
                </div>
              )}

              {/* PHASE 3: GUESSER LISTENS REVERSED & RECORDS SIDE B */}
              {phase === 'record-mimic' && originalClip && (
                <>
                  <div className="machined-slate flex items-center justify-between gap-2 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar name={guesser.name} color={guesser.color} size="sm" />
                      <h1 className="truncate font-display text-base font-bold text-white sm:text-xl lg:text-2xl">
                        {guesser.name} • Side B
                      </h1>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playMechClick('press')
                        setSlowMode((s) => !s)
                      }}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold sm:text-sm ${
                        slowMode
                          ? 'border-[#F59E0B] bg-[#F59E0B] text-[#11151D]'
                          : 'border-[#475569] bg-[#1E293B] text-[#E2E8F0]'
                      }`}
                    >
                      <Gauge className="h-4 w-4" />
                      {slowMode ? '0.8×' : '1.0×'}
                    </button>
                  </div>

                  <button
                    type="button"
                    data-latched={playingSlot === 'original-reversed'}
                    onClick={() =>
                      togglePlay('original-reversed', originalClip.reversedBuffer, {
                        rate: slowMode ? 0.8 : 1,
                        onStart: onIncrementReversedReplay,
                      })
                    }
                    className="piano-key flex w-full cursor-pointer items-center justify-between bg-[#F25C22] px-4 py-3.5 text-white sm:px-5 sm:py-4"
                  >
                    <span className="flex items-center gap-2.5 font-display text-lg font-bold tracking-wider uppercase sm:text-xl">
                      {playingSlot === 'original-reversed' ? (
                        <Square className="h-5 w-5 fill-current" />
                      ) : (
                        <Rewind className="h-5 w-5 stroke-[2.75]" />
                      )}
                      {playingSlot === 'original-reversed' ? 'STOP' : 'PLAY REVERSED'}
                    </span>
                    <span className="rounded bg-[#11151D]/35 px-2.5 py-1 font-mono text-xs font-bold tabular-nums sm:text-sm">
                      {reversedReplays}×
                    </span>
                  </button>

                  {recError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-[#EF4444]/60 bg-[#450A0A]/80 px-3 py-2 text-sm font-medium text-[#FECACA]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
                      <span>{recError}</span>
                    </div>
                  )}

                  {!mimicClip ? (
                    <button
                      type="button"
                      data-latched={isRecording}
                      disabled={isProcessing}
                      onClick={() => handleToggleRecord('mimic')}
                      className={`piano-key flex w-full cursor-pointer flex-col items-center justify-center gap-1 py-4 sm:py-5 ${
                        isRecording
                          ? 'bg-[#B91C1C] text-white'
                          : 'bg-[#E03131] text-white hover:bg-[#EE3B3B]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 font-display text-xl font-bold tracking-wider uppercase sm:text-2xl">
                        {isRecording ? (
                          <>
                            <Square className="h-6 w-6 fill-current" />
                            <span>STOP</span>
                          </>
                        ) : (
                          <>
                            <Mic className="h-6 w-6 stroke-[2.5]" />
                            <span>{isProcessing ? 'PROCESSING...' : 'REC SIDE B'}</span>
                          </>
                        )}
                      </div>
                      <span className="key-ridges mt-1 h-1.5 w-28 rounded-full opacity-70" />
                    </button>
                  ) : (
                    <div className="space-y-2 sm:space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-latched={playingSlot === 'mimic'}
                          onClick={() => togglePlay('mimic', mimicClip.buffer)}
                          className="piano-key brushed-aluminum flex cursor-pointer items-center justify-center gap-2 py-3 font-mono text-sm font-bold text-[#142540] sm:text-base"
                        >
                          {playingSlot === 'mimic' ? (
                            <Square className="h-4 w-4 fill-current text-[#E03131]" />
                          ) : (
                            <Play className="h-4 w-4 fill-current" />
                          )}
                          <span>{playingSlot === 'mimic' ? 'STOP' : 'PLAY B'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            playMechClick('stop')
                            stopAllPlayback()
                            onClearMimic()
                          }}
                          className="piano-key flex cursor-pointer items-center justify-center gap-2 bg-[#2D3648] py-3 font-mono text-sm font-bold text-[#E2E8F0] sm:text-base"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>REDO</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          playMechClick('eject')
                          stopAllPlayback()
                          onProceedToGuess()
                        }}
                        className="piano-key flex w-full cursor-pointer items-center justify-center gap-2.5 bg-[#22A055] px-5 py-3.5 font-display text-lg font-bold tracking-wider text-white uppercase sm:py-4 sm:text-xl"
                      >
                        <Rewind className="h-5 w-5 stroke-[2.75] sm:h-6 sm:w-6" />
                        <span>REVERSE &amp; GUESS</span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* PHASE 4: REVERSE AGAIN, GUESS ALOUD & SCORE */}
              {phase === 'guess-verdict' && originalClip && mimicClip && (
                <>
                  <div className="machined-slate flex items-center gap-2.5 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5">
                    <PlayerAvatar name={guesser.name} color={guesser.color} size="sm" />
                    <h1 className="font-display text-base font-bold text-white sm:text-xl lg:text-2xl">
                      {guesser.name}&apos;s Guess
                    </h1>
                  </div>

                  <button
                    type="button"
                    data-latched={playingSlot === 'final-reversed'}
                    onClick={() =>
                      togglePlay('final-reversed', mimicClip.reversedBuffer, {
                        onStart: onIncrementFinalReplay,
                      })
                    }
                    className="piano-key flex w-full cursor-pointer items-center justify-center gap-2.5 bg-[#F25C22] px-4 py-4 font-display text-lg font-bold tracking-wider text-white uppercase sm:py-5 sm:text-xl"
                  >
                    {playingSlot === 'final-reversed' ? (
                      <>
                        <Square className="h-5 w-5 fill-current sm:h-6 sm:w-6" />
                        <span>STOP</span>
                      </>
                    ) : (
                      <>
                        <Rewind className="h-5 w-5 stroke-[2.75] sm:h-6 sm:w-6" />
                        <span>PLAY FINAL REVERSED</span>
                      </>
                    )}
                  </button>

                  {!revealed ? (
                    <button
                      type="button"
                      onClick={() => {
                        playMechClick('press')
                        setRevealed(true)
                      }}
                      className="piano-key brushed-aluminum flex w-full cursor-pointer items-center justify-center gap-2 py-3 font-mono text-sm font-bold text-[#142540] uppercase sm:py-3.5 sm:text-base"
                    >
                      <Eye className="h-4 w-4 sm:h-5 sm:w-5" />
                      <span>REVEAL SIDE A</span>
                    </button>
                  ) : (
                    <div className="jcard-paper space-y-2 rounded-xl p-3 sm:p-4">
                      <div>
                        <span className="font-mono text-xs font-bold text-[#475569] uppercase">
                          SIDE A ({speaker.name})
                        </span>
                        {secretWord.trim() ? (
                          <p className="font-hand text-4xl leading-tight font-bold text-[#1C2B4B] sm:text-5xl">
                            &ldquo;{secretWord.trim()}&rdquo;
                          </p>
                        ) : (
                          <input
                            type="text"
                            value={secretWord}
                            onChange={(e) => onChangeSecretWord(e.target.value)}
                            placeholder="Label for Wrapped (optional)..."
                            maxLength={60}
                            className="mt-1 w-full rounded-lg border border-[#1C2B4B]/40 bg-[#FFFDF8] px-3 py-2 text-base font-semibold text-[#162032]"
                          />
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => togglePlay('original', originalClip.buffer)}
                          className="piano-key flex cursor-pointer items-center justify-center gap-1.5 bg-[#1F4E8C] py-2.5 font-mono text-xs font-bold text-white sm:text-sm"
                        >
                          {playingSlot === 'original' ? (
                            <Square className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5 fill-current" />
                          )}
                          SIDE A
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            toggleBeforeAfter(originalClip.buffer, mimicClip.reversedBuffer)
                          }
                          className="piano-key flex cursor-pointer items-center justify-center gap-1.5 bg-[#F25C22] py-2.5 font-mono text-xs font-bold text-white sm:text-sm"
                        >
                          {playingSlot === 'before-after' ? (
                            <Square className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5 fill-current" />
                          )}
                          {playingSlot === 'before-after' ? 'STOP' : 'A → B'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        playMechClick('stop')
                        stopAllPlayback()
                        triggerWalkman('miss')
                        onMarkVerdict(false)
                      }}
                      className="piano-key flex cursor-pointer items-center justify-center gap-1.5 bg-[#E03131] py-3.5 font-display text-base font-bold text-white uppercase sm:py-4 sm:text-lg"
                    >
                      <X className="h-5 w-5 stroke-[3]" />
                      <span>MISSED (0)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playMechClick('press')
                        stopAllPlayback()
                        triggerWalkman('win')
                        onMarkVerdict(true)
                      }}
                      className="piano-key flex cursor-pointer items-center justify-center gap-1.5 bg-[#22A055] py-3.5 font-display text-base font-bold text-white uppercase sm:py-4 sm:text-lg"
                    >
                      <Check className="h-5 w-5 stroke-[3]" />
                      <span>GOT IT (+1)</span>
                    </button>
                  </div>
                </>
              )}

              {/* PHASE 5: ROUND SUMMARY */}
              {phase === 'round-summary' && lastCompletedRound && (
                <>
                  <div className="jcard-paper space-y-2.5 rounded-xl p-3 sm:p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 font-mono text-xs font-bold text-white uppercase ${
                            lastCompletedRound.correct ? 'bg-[#22A055]' : 'bg-[#E03131]'
                          }`}
                        >
                          {lastCompletedRound.correct ? '+1 PT' : '0 PTS'}
                        </span>
                        <h1 className="truncate font-display text-lg font-bold text-[#162032] sm:text-xl">
                          {lastCompletedRound.correct
                            ? `${guesser.name} got it`
                            : `${guesser.name} missed`}
                        </h1>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          toggleBeforeAfter(
                            lastCompletedRound.originalClip.buffer,
                            lastCompletedRound.mimicClip.reversedBuffer,
                          )
                        }
                        className="piano-key inline-flex shrink-0 cursor-pointer items-center gap-1.5 bg-[#1F4E8C] px-3 py-1.5 font-mono text-xs font-bold text-white sm:text-sm"
                      >
                        {playingSlot === 'before-after' ? (
                          <Square className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                        A → B
                      </button>
                    </div>

                    <ul className="max-h-[145px] space-y-1.5 overflow-y-auto border-t border-[#1C2B4B]/25 pt-2 sm:max-h-[220px] lg:max-h-none">
                      {sortedPlayers.map((p, idx) => (
                        <li
                          key={p.id}
                          className="flex items-center justify-between rounded-lg bg-[#FFFDF8] px-3 py-1.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="w-5 font-mono text-xs font-bold text-[#64748B]">
                              #{idx + 1}
                            </span>
                            <PlayerAvatar name={p.name} color={p.color} size="xs" />
                            <span className="font-hand text-2xl leading-none font-bold text-[#162442]">
                              {p.name}
                            </span>
                          </div>
                          <span className="rounded bg-[#1C2B4B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F6F1E3] tabular-nums">
                            {p.score} {p.score === 1 ? 'PT' : 'PTS'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        playMechClick('eject')
                        stopAllPlayback()
                        triggerWalkman('eject-swap')
                        onNextRound()
                      }}
                      className="piano-key flex w-full cursor-pointer items-center justify-center gap-2 bg-[#22A055] px-4 py-3.5 font-display text-base font-bold tracking-wider text-white uppercase sm:py-4 sm:text-lg"
                    >
                      <Play className="h-5 w-5 fill-current" />
                      <span>
                        NEXT: {nextSpeaker.name} → {nextGuesser.name}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playMechClick('eject')
                        stopAllPlayback()
                        onEndGame()
                      }}
                      className="piano-key flex w-full cursor-pointer items-center justify-center gap-2 bg-[#F25C22] px-4 py-3 font-display text-base font-bold tracking-wider text-white uppercase sm:py-3.5 sm:text-lg"
                    >
                      <Disc3 className="h-5 w-5" />
                      <span>END GAME • WRAPPED</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Desktop-only persistent Standings J-Card */}
            {phase !== 'round-summary' && !showScoreboard && (
              <section
                aria-label="Live standings"
                className="jcard-paper hidden rounded-xl p-4 lg:block"
              >
                <div className="mb-2 flex items-center justify-between border-b-2 border-[#1C2B4B]/30 pb-1 font-mono text-xs font-bold text-[#1C2B4B]">
                  <span>STANDINGS</span>
                  <span>R{roundNumber}</span>
                </div>
                <ul className="space-y-1.5">
                  {sortedPlayers.map((p, idx) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-[#FFFDF8]/90 px-3 py-1.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 font-mono text-xs font-bold text-[#64748B] tabular-nums">
                          #{idx + 1}
                        </span>
                        <PlayerAvatar name={p.name} color={p.color} size="xs" />
                        <span className="font-hand text-2xl leading-none font-bold text-[#162442]">
                          {p.name}
                        </span>
                      </div>
                      <span className="rounded bg-[#1C2B4B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F6F1E3] tabular-nums">
                        {p.score} {p.score === 1 ? 'PT' : 'PTS'}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
