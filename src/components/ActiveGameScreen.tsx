import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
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
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import type { VerdictFlash } from '../App'
import {
  formatTime,
  playAudioBuffer,
  playBeforeAndAfter,
  startMicRecording,
  stopAllPlayback,
  unlockAudioForBluetooth,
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
  category: CategoryId
  customTheme: string
  secretWord: string
  originalClip: AudioClip | null
  mimicClip: AudioClip | null
  reversedReplays: number
  mimicRedos: number
  autoFillNonce: number
  autoPlayFinalNonce: number
  verdictFlash: VerdictFlash | null
  onDismissVerdictFlash: () => void
  onUndoLastRound: () => void
  onSelectCategory: (category: CategoryId) => void
  onChangeCustomTheme: (theme: string) => void
  onChangePair: (speakerId: string, guesserId: string) => void
  onChangeSecretWord: (word: string) => void
  onOriginalRecorded: (clip: AudioClip) => void
  onClearOriginal: () => void
  onPassToGuesser: () => void
  onIncrementReversedReplay: () => void
  onMimicRecorded: (clip: AudioClip) => void
  onRedoMimic: () => void
  onIncrementFinalReplay: () => void
  onMarkVerdict: (correct: boolean) => void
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
const HOLD_THRESHOLD_MS = 320

export function ActiveGameScreen({
  players,
  rounds,
  phase,
  roundNumber,
  speakerId,
  guesserId,
  category,
  customTheme,
  secretWord,
  originalClip,
  mimicClip,
  reversedReplays,
  mimicRedos,
  autoFillNonce,
  autoPlayFinalNonce,
  verdictFlash,
  onDismissVerdictFlash,
  onUndoLastRound,
  onSelectCategory,
  onChangeCustomTheme,
  onChangePair,
  onChangeSecretWord,
  onOriginalRecorded,
  onClearOriginal,
  onPassToGuesser,
  onIncrementReversedReplay,
  onMimicRecorded,
  onRedoMimic,
  onIncrementFinalReplay,
  onMarkVerdict,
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
  const [pendingAutoPlay, setPendingAutoPlay] = useState(false)
  const autoPlayTimerRef = useRef<number | null>(null)

  const cancelPendingAutoPlay = () => {
    if (autoPlayTimerRef.current !== null) {
      window.clearTimeout(autoPlayTimerRef.current)
      autoPlayTimerRef.current = null
    }
    setPendingAutoPlay(false)
  }

  // Live 3D Walkman choreography event trigger
  const [actionEvent, setActionEvent] = useState<WalkmanActionEvent>(null)
  const [actionNonce, setActionNonce] = useState(0)

  const [isRecording, setIsRecording] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [vuLevel, setVuLevel] = useState(0)
  const [recError, setRecError] = useState<string | null>(null)

  const recSessionRef = useRef<RecordingSession | null>(null)
  const isStartingRecRef = useRef(false)
  const stopWhileStartingRef = useRef(false)
  const recTargetRef = useRef<'original' | 'mimic'>('original')
  const pointerDownAtRef = useRef(0)
  const pointerStartedNewRecRef = useRef(false)
  const stopOnPointerUpRef = useRef(false)
  const phaseGuardUntilRef = useRef(0)
  const mountedRef = useRef(true)

  const lastAutoFillNonceRef = useRef(0)
  const lastAutoPlayNonceRef = useRef(0)

  const triggerWalkman = (ev: WalkmanActionEvent) => {
    setActionEvent(ev)
    setActionNonce((n) => n + 1)
  }

  const speaker = players.find((p) => p.id === speakerId) ?? players[0]
  const guesser = players.find((p) => p.id === guesserId) ?? players[1]
  const sortedPlayers = [...players].sort((a, b) => b.score - a.score)
  const isOneShotEligible = reversedReplays <= 1 && mimicRedos === 0
  const cycleSize = Math.max(1, players.length)
  const fullRoundNumber = Math.floor(rounds.length / cycleSize) + 1
  const turnInFullRound = (rounds.length % cycleSize) + 1

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      cancelPendingAutoPlay()
      recSessionRef.current?.cancel()
      stopAllPlayback()
    }
  }, [])

  // Reset transient media state when switching phases or rounds
  useEffect(() => {
    recSessionRef.current?.cancel()
    recSessionRef.current = null
    isStartingRecRef.current = false
    stopWhileStartingRef.current = false
    pointerStartedNewRecRef.current = false
    stopOnPointerUpRef.current = false
    // Guard against ghost clicks right after phase transitions (e.g. releasing REC B over MISSED / GOT IT)
    phaseGuardUntilRef.current = performance.now() + 550
    cancelPendingAutoPlay()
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
    if (phase !== 'guess-verdict') {
      setRevealed(false)
    }
  }, [phase, roundNumber])

  // Also guard briefly when Side A finishes recording so a stray tap never triggers PASS TO X
  useEffect(() => {
    if (originalClip) {
      phaseGuardUntilRef.current = Math.max(phaseGuardUntilRef.current, performance.now() + 450)
    }
  }, [originalClip])

  // Auto-dismiss celebratory verdict banner (longer when a full round just completed!)
  useEffect(() => {
    if (!verdictFlash) return
    const ms = verdictFlash.completedFullRound ? 4500 : 2600
    const timer = window.setTimeout(() => {
      onDismissVerdictFlash()
    }, ms)
    return () => window.clearTimeout(timer)
  }, [verdictFlash, onDismissVerdictFlash])

  // Auto-fill fresh AI idea at the start of every new round
  useEffect(() => {
    if (autoFillNonce === 0 || autoFillNonce === lastAutoFillNonceRef.current) return
    if (phase !== 'record-original') return
    lastAutoFillNonceRef.current = autoFillNonce

    if (category === 'custom' && customTheme.trim().length < 2) {
      setIdeaSource(null)
      return
    }

    let cancelled = false
    setLoadingIdea(true)
    void getNextCategoryPrompt(category, customTheme)
      .then(({ prompt, fromAi }) => {
        if (!cancelled && mountedRef.current) {
          onChangeSecretWord(prompt)
          setIdeaSource(fromAi ? 'ai' : 'local')
        }
      })
      .finally(() => {
        if (!cancelled && mountedRef.current) setLoadingIdea(false)
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFillNonce, phase])

  // Auto-play Final Reversed clip after a 1.2s rewind pause so Bluetooth finishes switching
  // back from HFP mic profile to A2DP stereo speaker before the first syllable plays
  useEffect(() => {
    if (autoPlayFinalNonce === 0 || autoPlayFinalNonce === lastAutoPlayNonceRef.current) return
    if (phase !== 'guess-verdict' || !mimicClip) return
    lastAutoPlayNonceRef.current = autoPlayFinalNonce

    cancelPendingAutoPlay()
    setPendingAutoPlay(true)

    autoPlayTimerRef.current = window.setTimeout(() => {
      autoPlayTimerRef.current = null
      if (!mountedRef.current) return
      setPendingAutoPlay(false)
      setPlayingSlot('final-reversed')
      setProgress(0)
      onIncrementFinalReplay()
      playAudioBuffer(mimicClip.reversedBuffer, {
        onProgress: (p) => {
          if (mountedRef.current) {
            setProgress(p)
            setVuLevel(0.28 + Math.abs(Math.sin(p * 32)) * 0.55)
          }
        },
        onEnded: () => {
          if (mountedRef.current) {
            setPlayingSlot('none')
            setProgress(0)
            setVuLevel(0)
          }
        },
      })
    }, 1200)

    return () => {
      cancelPendingAutoPlay()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlayFinalNonce, phase, mimicClip])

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

  const finalizeRecording = async () => {
    const session = recSessionRef.current
    if (!session) return
    recSessionRef.current = null
    const target = recTargetRef.current

    playMechClick('stop')
    setIsRecording(false)
    setIsProcessing(true)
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
  }

  const beginRecording = async (target: 'original' | 'mimic') => {
    if (isProcessing || isRecording || isStartingRecRef.current) return
    unlockAudioForBluetooth()
    setRecError(null)
    stopAllPlayback()
    setPlayingSlot('none')
    playMechClick('rec')

    isStartingRecRef.current = true
    stopWhileStartingRef.current = false
    recTargetRef.current = target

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
            setElapsedMs(0)
            setVuLevel(0)
            setRecError(err.message)
          }
        },
      })

      isStartingRecRef.current = false
      if (!mountedRef.current) {
        session.cancel()
        return
      }

      recSessionRef.current = session
      setIsRecording(true)

      // If user held & released while getUserMedia was still spinning up, stop cleanly now
      if (stopWhileStartingRef.current) {
        stopWhileStartingRef.current = false
        void finalizeRecording()
      }
    } catch (err) {
      isStartingRecRef.current = false
      stopWhileStartingRef.current = false
      if (mountedRef.current) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Microphone permission denied.'
            : err instanceof Error
              ? err.message
              : 'Could not access microphone.'
        setRecError(msg)
      }
    }
  }

  /**
   * Hybrid Walkie-Talkie Hold + Quick-Tap gesture:
   * - Hold (>= 320ms) & release -> records while held, stops on release (1 gesture!).
   * - Quick tap (< 320ms) -> stays recording until tapped & released again.
   * Stopping ALWAYS happens on pointerup (never pointerdown) so the newly mounted next-screen
   * buttons at the bottom of the viewport can never catch a ghost click from lifting your finger.
   */
  const handleRecPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    target: 'original' | 'mimic',
  ) => {
    if (isProcessing) return
    e.preventDefault()

    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore if capture unavailable
    }

    // If already recording (from a quick tap), arm stop-on-release so finger is lifted before screen swaps!
    if (isRecording && recSessionRef.current) {
      pointerStartedNewRecRef.current = false
      stopOnPointerUpRef.current = true
      return
    }

    stopOnPointerUpRef.current = false
    pointerDownAtRef.current = performance.now()
    pointerStartedNewRecRef.current = true
    void beginRecording(target)
  }

  const handleRecPointerUp = (e?: ReactPointerEvent<HTMLButtonElement>) => {
    e?.preventDefault()

    if (stopOnPointerUpRef.current) {
      stopOnPointerUpRef.current = false
      if (recSessionRef.current) {
        void finalizeRecording()
      }
      return
    }

    if (!pointerStartedNewRecRef.current) return
    pointerStartedNewRecRef.current = false

    const heldMs = performance.now() - pointerDownAtRef.current
    if (heldMs >= HOLD_THRESHOLD_MS) {
      if (isStartingRecRef.current) {
        stopWhileStartingRef.current = true
      } else if (recSessionRef.current) {
        void finalizeRecording()
      }
    }
  }

  const togglePlay = (
    slot: Exclude<PlayingSlot, 'none' | 'before-after'>,
    buffer: AudioBuffer,
    opts?: { rate?: number; onStart?: () => void },
  ) => {
    cancelPendingAutoPlay()
    unlockAudioForBluetooth()
    if (playingSlot === slot) {
      playMechClick('stop')
      stopAllPlayback()
      setPlayingSlot('none')
      setProgress(0)
      setVuLevel(0)
      return
    }

    playMechClick('press')
    setPlayingSlot(slot)
    setProgress(0)
    opts?.onStart?.()
    playAudioBuffer(buffer, {
      playbackRate: opts?.rate ?? 1,
      onProgress: (p) => {
        if (mountedRef.current) {
          setProgress(p)
          setVuLevel(0.28 + Math.abs(Math.sin(p * 32)) * 0.55)
        }
      },
      onEnded: () => {
        if (mountedRef.current) {
          setPlayingSlot('none')
          setProgress(0)
          setVuLevel(0)
        }
      },
    })
  }

  const toggleBeforeAfter = (first: AudioBuffer, second: AudioBuffer) => {
    cancelPendingAutoPlay()
    unlockAudioForBluetooth()
    if (playingSlot === 'before-after') {
      playMechClick('stop')
      stopAllPlayback()
      setPlayingSlot('none')
      setBeforeAfterStage('idle')
      setProgress(0)
      setSecondProgress(0)
      setVuLevel(0)
      return
    }

    playMechClick('press')
    setPlayingSlot('before-after')
    setProgress(0)
    setSecondProgress(0)
    playBeforeAndAfter(first, second, {
      onStage: (stage) => {
        if (mountedRef.current) setBeforeAfterStage(stage)
      },
      onFirstProgress: (p) => {
        if (mountedRef.current) {
          setProgress(p)
          setVuLevel(0.32 + Math.abs(Math.sin(p * 26)) * 0.5)
        }
      },
      onSecondProgress: (p) => {
        if (mountedRef.current) {
          setSecondProgress(p)
          setVuLevel(0.32 + Math.abs(Math.sin(p * 26)) * 0.5)
        }
      },
      onEnded: () => {
        if (mountedRef.current) {
          setPlayingSlot('none')
          setBeforeAfterStage('idle')
          setProgress(0)
          setSecondProgress(0)
          setVuLevel(0)
        }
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
    setConfirmEnd(true)
  }

  const cassetteSide: 'A' | 'B' =
    phase === 'record-original'
      ? 'A'
      : phase === 'guess-verdict' && (playingSlot === 'original' || beforeAfterStage === 'first')
        ? 'A'
        : 'B'

  const cassetteTransport: WalkmanTransport = isRecording
    ? 'recording'
    : pendingAutoPlay ||
        playingSlot === 'original-reversed' ||
        playingSlot === 'final-reversed' ||
        (playingSlot === 'before-after' && beforeAfterStage === 'second')
      ? 'playing-reverse'
      : playingSlot === 'original' ||
          playingSlot === 'mimic' ||
          (playingSlot === 'before-after' && beforeAfterStage === 'first')
        ? 'playing-forward'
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

  // Redact Side A immediately on record-mimic and unrevealed guess-verdict so the 3D flip NEVER exposes the word!
  const isSideASecretVisible =
    phase === 'record-original' || (phase === 'guess-verdict' && revealed)

  const sideATitle = isSideASecretVisible
    ? secretWord.trim() || speaker.name
    : '••• HIDDEN •••'

  const sideASubtitle = `R${roundNumber} • ${speaker.name}`
  const sideBTitle = `${guesser.name} • Side B`
  const sideBSubtitle = `R${roundNumber} • ${speaker.name} -> ${guesser.name}`
  const sideAAccent = speaker.color

  const backLabel =
    phase === 'record-original'
      ? rounds.length === 0
        ? 'LOBBY'
        : 'RESCORE'
      : phase === 'record-mimic'
        ? 'SIDE A'
        : 'SIDE B'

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

        {/* Compact Utility Controls Strip */}
        <div className="mb-2 flex shrink-0 items-center justify-between gap-1 sm:mb-2.5 sm:gap-2 lg:mb-3">
          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleBackClick}
              aria-label={`Back to ${backLabel}`}
              title={`Back to ${backLabel}`}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/40 bg-[#EEF2F7] px-2.5 font-mono text-xs font-extrabold tracking-wide text-[#142540] shadow-[0_2px_6px_rgba(0,0,0,0.3)] hover:bg-white sm:h-10 sm:px-3.5 sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4 stroke-[3] sm:h-5 sm:w-5" />
              <span className="sm:hidden">BACK</span>
              <span className="hidden sm:inline">{backLabel}</span>
            </button>
            <span
              title={`Full Round ${fullRoundNumber}, Turn ${turnInFullRound} of ${cycleSize}`}
              className="whitespace-nowrap rounded-lg border border-white/15 bg-[#0F172A]/85 px-1.5 py-1 font-mono text-[11px] font-bold text-[#F5EFE0] tabular-nums sm:px-2.5 sm:text-sm"
            >
              R{fullRoundNumber}·{turnInFullRound}/{cycleSize}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !sfxMuted
                setSfxMutedState(next)
                setMechSfxMuted(next)
              }}
              aria-label={sfxMuted ? 'Unmute button clicks' : 'Mute button clicks'}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/20 bg-[#0F172A]/75 text-[#E2E8F0] hover:bg-[#1E293B] sm:h-10 sm:w-10"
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
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-[#0F172A]/75 font-mono text-xs font-bold text-[#E2E8F0] hover:bg-[#1E293B] min-[480px]:w-auto min-[480px]:px-2.5 sm:h-10 sm:px-3 sm:text-sm"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="hidden min-[480px]:inline">RESTART</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playMechClick('press')
                setConfirmRestart(false)
                setConfirmEnd(false)
                setShowScoreboard((v) => !v)
              }}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-[#0F172A]/75 px-2 font-mono text-xs font-bold text-[#F1F5F9] hover:bg-[#1E293B] sm:h-10 sm:px-3 sm:text-sm"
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
              className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 font-mono text-xs font-bold sm:h-10 sm:px-3 sm:text-sm ${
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

        {/* Celebratory Non-Blocking Verdict + Full Round Complete Banner */}
        {verdictFlash && (
          <div
            role="status"
            aria-live="polite"
            className={`animate-deck-in absolute inset-x-2.5 top-[50px] z-25 space-y-2 rounded-xl border px-3.5 py-2.5 shadow-2xl sm:inset-x-4 sm:top-[60px] lg:left-auto lg:right-5 lg:w-[460px] ${
              verdictFlash.completedFullRound
                ? 'border-[#F59E0B] bg-[#1E1B0E]/95 text-white'
                : verdictFlash.correct
                  ? 'border-[#22C55E] bg-[#0B2B1A]/95 text-white'
                  : 'border-[#EF4444] bg-[#3B0C0C]/95 text-white'
            }`}
          >
            {verdictFlash.completedFullRound && (
              <div className="flex items-center justify-between gap-2 border-b border-[#F59E0B]/35 pb-1.5">
                <span className="flex items-center gap-1.5 font-display text-sm font-bold tracking-wider text-[#FCD34D] uppercase sm:text-base">
                  <Trophy className="h-4 w-4 text-[#F59E0B]" />
                  FULL ROUND {verdictFlash.completedFullRound} DONE!
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playMechClick('eject')
                    stopAllPlayback()
                    onDismissVerdictFlash()
                    onEndGame()
                  }}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#F25C22] px-2.5 py-1 font-mono text-xs font-bold text-white hover:bg-[#FF6E35]"
                >
                  <Disc3 className="h-3.5 w-3.5" />
                  END GAME
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`shrink-0 rounded px-2 py-0.5 font-mono text-xs font-bold ${
                    verdictFlash.correct ? 'bg-[#22A055]' : 'bg-[#E03131]'
                  }`}
                >
                  {verdictFlash.correct
                    ? verdictFlash.oneShotBonus
                      ? '+2 / +0.5'
                      : '+1 / +0.5'
                    : '0 PTS'}
                </span>
                <span className="truncate font-display text-sm font-bold sm:text-base">
                  {verdictFlash.correct
                    ? verdictFlash.oneShotBonus
                      ? `${verdictFlash.guesserName} +2 (1-Shot!) • ${verdictFlash.speakerName} +0.5`
                      : `${verdictFlash.guesserName} +1 • ${verdictFlash.speakerName} +0.5`
                    : `${verdictFlash.guesserName} missed`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playMechClick('stop')
                  onUndoLastRound()
                }}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 font-mono text-xs font-bold text-white hover:bg-white/25"
              >
                <Undo2 className="h-3.5 w-3.5" />
                UNDO
              </button>
            </div>
          </div>
        )}

        {/* Restart Whole Game Confirmation Overlay */}
        {confirmRestart && (
          <div
            role="dialog"
            aria-label="Restart game confirmation"
            className="machined-slate animate-deck-in absolute inset-x-2.5 top-[48px] z-30 rounded-xl border border-[#F25C22]/70 p-4 shadow-2xl sm:inset-x-4 sm:top-[58px] lg:left-auto lg:right-5 lg:w-[440px]"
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

        {/* Scoreboard Overlay Drawer */}
        {showScoreboard && (
          <section
            aria-label="Scoreboard"
            className="jcard-paper animate-deck-in absolute inset-x-2.5 top-[48px] z-30 max-h-[60dvh] overflow-y-auto rounded-xl p-3.5 shadow-2xl sm:inset-x-4 sm:top-[58px] lg:left-auto lg:right-5 lg:w-[420px]"
          >
            <div className="mb-2 flex items-center justify-between border-b-2 border-[#1C2B4B] pb-1">
              <span className="font-display text-sm font-bold text-[#1C2B4B] uppercase">
                STANDINGS • ROUND {fullRoundNumber} ({turnInFullRound}/{cycleSize})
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

        {/* Full-Height Responsive Stage: Compact Walkman (~50% smaller) + Spacious Big-Font Controls */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-12 lg:gap-5">
          {/* LEFT / TOP: COMPACT 3D WALKMAN + VU/COUNTER */}
          <div className="flex shrink-0 flex-col gap-1.5 sm:gap-2 lg:col-span-5 lg:min-h-0 lg:gap-3">
            <div className="h-[22dvh] min-h-[122px] max-h-[176px] sm:h-[25dvh] sm:max-h-[215px] lg:h-full lg:max-h-none lg:flex-1">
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
                heightClass="h-full w-full"
              />
            </div>

            {/* Mechanical Tape Counter + 14-LED VU Peak Meter */}
            <div className="machined-slate flex shrink-0 items-center gap-3 rounded-xl px-3 py-1.5 sm:px-4 sm:py-2">
              <div className="tape-counter rounded px-2.5 py-0.5 font-mono text-sm font-bold tracking-wider text-[#F8FAFC] tabular-nums sm:text-base lg:text-lg">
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

          {/* RIGHT / BOTTOM: LARGE, SPACIOUS 3-SCREEN PHASE CONTROLS */}
          <main
            key={phase}
            className="animate-deck-in flex min-h-0 flex-1 flex-col justify-between gap-2.5 sm:gap-3.5 lg:col-span-7 lg:overflow-y-auto"
          >
            <div className="flex min-h-0 flex-1 flex-col justify-between gap-2.5 sm:gap-3.5">
              {/* SCREEN 1: SPEAKER RECORDS SIDE A */}
              {phase === 'record-original' && (
                <>
                  <div className="machined-slate flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 sm:px-5 sm:py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <PlayerAvatar name={speaker.name} color={speaker.color} size="md" />
                      <h1 className="truncate font-display text-xl font-bold text-white sm:text-2xl lg:text-3xl">
                        {speaker.name} <span className="text-[#94A3B8]">→</span> {guesser.name}
                      </h1>
                    </div>
                    {players.length > 2 && !originalClip && (
                      <button
                        type="button"
                        onClick={() => setShowPairPicker((v) => !v)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#475569] bg-[#1E293B] px-3 py-1.5 font-mono text-xs font-bold text-[#E2E8F0] hover:bg-[#334155] sm:text-sm"
                      >
                        <ArrowRightLeft className="h-4 w-4" />
                        SWAP
                      </button>
                    )}
                  </div>

                  {showPairPicker && (
                    <div className="machined-slate grid shrink-0 grid-cols-2 gap-2.5 rounded-xl p-3">
                      <label className="text-xs font-bold text-[#CBD5E1] sm:text-sm">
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
                          className="mt-1 w-full rounded-lg bg-[#0F172A] px-3 py-2 text-base font-semibold text-white"
                        >
                          {players.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-bold text-[#CBD5E1] sm:text-sm">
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
                          className="mt-1 w-full rounded-lg bg-[#0F172A] px-3 py-2 text-base font-semibold text-white"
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
                  <div className="shrink-0 space-y-2.5">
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
                        className="min-w-0 flex-1 cursor-pointer rounded-xl border border-[#3B465E] bg-[#0F141F] px-2.5 py-3 font-mono text-[13px] font-semibold text-[#F8FAFC] focus:border-[#F25C22] focus:outline-none sm:px-3.5 sm:text-lg"
                      >
                        {PROMPT_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={
                          loadingIdea || (category === 'custom' && customTheme.trim().length < 2)
                        }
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
                        className="piano-key inline-flex shrink-0 cursor-pointer items-center gap-1.5 bg-[#F25C22] px-3 py-3 font-mono text-sm font-bold text-white uppercase sm:px-5 sm:text-base"
                      >
                        {loadingIdea ? (
                          <Loader2 className="h-4 w-4 animate-spin sm:h-5 sm:w-5" />
                        ) : (
                          <Dices className="h-4 w-4 sm:h-5 sm:w-5" />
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
                          className="w-full rounded-xl border border-[#F25C22]/80 bg-[#0F141F] px-3.5 py-2.5 text-lg font-semibold text-[#FDBA74] placeholder:text-[#94A3B8] focus:border-[#F25C22] focus:outline-none sm:py-3"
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
                      className="w-full rounded-xl border-2 border-[#3B465E] bg-[#0F141F] px-4 py-3 text-xl font-bold text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#F25C22] focus:outline-none sm:py-4 sm:text-2xl"
                    />
                  </div>

                  {recError && (
                    <div
                      role="alert"
                      className="flex shrink-0 items-start gap-2 rounded-xl border border-[#EF4444]/60 bg-[#450A0A]/80 px-3.5 py-2.5 text-sm font-medium text-[#FECACA] sm:text-base"
                    >
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#F87171]" />
                      <span>{recError}</span>
                    </div>
                  )}

                  {!originalClip ? (
                    <button
                      type="button"
                      data-latched={isRecording}
                      disabled={isProcessing}
                      onPointerDown={(e) => handleRecPointerDown(e, 'original')}
                      onPointerUp={(e) => handleRecPointerUp(e)}
                      onPointerCancel={(e) => handleRecPointerUp(e)}
                      onClick={(e) => e.preventDefault()}
                      onContextMenu={(e) => e.preventDefault()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          if (isRecording) void finalizeRecording()
                          else void beginRecording('original')
                        }
                      }}
                      className={`piano-key flex min-h-[76px] w-full flex-1 touch-none select-none cursor-pointer flex-col items-center justify-center gap-1.5 py-5 sm:min-h-[96px] ${
                        isRecording
                          ? 'bg-[#B91C1C] text-white'
                          : 'bg-[#E03131] text-white hover:bg-[#EE3B3B]'
                      }`}
                    >
                      <div className="flex items-center gap-3 font-display text-2xl font-bold tracking-wider uppercase sm:text-3xl">
                        {isRecording ? (
                          <>
                            <Square className="h-7 w-7 fill-current sm:h-8 sm:w-8" />
                            <span>RELEASE / STOP</span>
                          </>
                        ) : (
                          <>
                            <Mic className="h-7 w-7 stroke-[2.5] sm:h-8 sm:w-8" />
                            <span>{isProcessing ? 'PROCESSING...' : 'HOLD TO REC A'}</span>
                          </>
                        )}
                      </div>
                      <span className="key-ridges mt-1 h-2 w-32 rounded-full opacity-70" />
                    </button>
                  ) : (
                    <div className="flex flex-1 flex-col justify-end gap-2.5 sm:gap-3">
                      <div className="grid grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          data-latched={playingSlot === 'original'}
                          onClick={() => togglePlay('original', originalClip.buffer)}
                          className="piano-key brushed-aluminum flex cursor-pointer flex-col items-center justify-center gap-1.5 py-3.5 font-mono text-sm font-bold text-[#142540] sm:py-4 sm:text-base"
                        >
                          {playingSlot === 'original' ? (
                            <Square className="h-5 w-5 fill-current text-[#E03131]" />
                          ) : (
                            <Play className="h-5 w-5 fill-current" />
                          )}
                          <span>{playingSlot === 'original' ? 'STOP' : 'PLAY A'}</span>
                        </button>

                        <button
                          type="button"
                          data-latched={playingSlot === 'original-reversed'}
                          onClick={() => togglePlay('original-reversed', originalClip.reversedBuffer)}
                          className="piano-key flex cursor-pointer flex-col items-center justify-center gap-1.5 bg-[#F25C22] py-3.5 font-mono text-sm font-bold text-white sm:py-4 sm:text-base"
                        >
                          {playingSlot === 'original-reversed' ? (
                            <Square className="h-5 w-5 fill-current" />
                          ) : (
                            <Rewind className="h-5 w-5 stroke-[2.5]" />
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
                          className="piano-key flex cursor-pointer flex-col items-center justify-center gap-1.5 bg-[#2D3648] py-3.5 font-mono text-sm font-bold text-[#E2E8F0] sm:py-4 sm:text-base"
                        >
                          <RotateCcw className="h-5 w-5" />
                          <span>REDO</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (performance.now() < phaseGuardUntilRef.current) return
                          playMechClick('eject')
                          stopAllPlayback()
                          onPassToGuesser()
                        }}
                        className="piano-key flex min-h-[68px] w-full flex-1 cursor-pointer items-center justify-center gap-2.5 bg-[#22A055] px-5 py-4 font-display text-xl font-bold tracking-wider text-white uppercase sm:text-2xl"
                      >
                        <Eject className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" />
                        <span>PRESS TO PASS TO {guesser.name}</span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* SCREEN 2: GUESSER LISTENS REVERSED & HOLDS TO REC SIDE B (auto-advances & plays Final!) */}
              {phase === 'record-mimic' && originalClip && (
                <>
                  <div className="machined-slate flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 sm:px-5 sm:py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <PlayerAvatar name={guesser.name} color={guesser.color} size="md" />
                      <h1 className="truncate font-display text-xl font-bold text-white sm:text-2xl lg:text-3xl">
                        {guesser.name} • Side B
                      </h1>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playMechClick('press')
                        setSlowMode((s) => !s)
                      }}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-sm font-bold sm:text-base ${
                        slowMode
                          ? 'border-[#F59E0B] bg-[#F59E0B] text-[#11151D]'
                          : 'border-[#475569] bg-[#1E293B] text-[#E2E8F0]'
                      }`}
                    >
                      <Gauge className="h-4 w-4 sm:h-5 sm:w-5" />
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
                    className="piano-key flex min-h-[76px] w-full flex-1 cursor-pointer items-center justify-between bg-[#F25C22] px-5 py-5 text-white sm:px-6"
                  >
                    <span className="flex items-center gap-3 font-display text-2xl font-bold tracking-wider uppercase sm:text-3xl">
                      {playingSlot === 'original-reversed' ? (
                        <Square className="h-7 w-7 fill-current" />
                      ) : (
                        <Rewind className="h-7 w-7 stroke-[2.75]" />
                      )}
                      {playingSlot === 'original-reversed' ? 'STOP' : 'PLAY REVERSED'}
                    </span>
                    <span className="rounded-lg bg-[#11151D]/35 px-3 py-1 font-mono text-base font-bold tabular-nums sm:text-lg">
                      {reversedReplays}×
                    </span>
                  </button>

                  {recError && (
                    <div
                      role="alert"
                      className="flex shrink-0 items-start gap-2 rounded-xl border border-[#EF4444]/60 bg-[#450A0A]/80 px-3.5 py-2.5 text-sm font-medium text-[#FECACA] sm:text-base"
                    >
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#F87171]" />
                      <span>{recError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    data-latched={isRecording}
                    disabled={isProcessing}
                    onPointerDown={(e) => handleRecPointerDown(e, 'mimic')}
                    onPointerUp={(e) => handleRecPointerUp(e)}
                    onPointerCancel={(e) => handleRecPointerUp(e)}
                    onClick={(e) => e.preventDefault()}
                    onContextMenu={(e) => e.preventDefault()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        if (isRecording) void finalizeRecording()
                        else void beginRecording('mimic')
                      }
                    }}
                    className={`piano-key flex min-h-[82px] w-full flex-1 touch-none select-none cursor-pointer flex-col items-center justify-center gap-1.5 py-5 ${
                      isRecording
                        ? 'bg-[#B91C1C] text-white'
                        : 'bg-[#E03131] text-white hover:bg-[#EE3B3B]'
                    }`}
                  >
                    <div className="flex items-center gap-3 font-display text-2xl font-bold tracking-wider uppercase sm:text-3xl">
                      {isRecording ? (
                        <>
                          <Square className="h-7 w-7 fill-current sm:h-8 sm:w-8" />
                          <span>RELEASE / STOP</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-7 w-7 stroke-[2.5] sm:h-8 sm:w-8" />
                          <span>{isProcessing ? 'REVERSING...' : 'HOLD TO REC B'}</span>
                        </>
                      )}
                    </div>
                    <span className="key-ridges mt-1 h-2 w-32 rounded-full opacity-70" />
                  </button>
                </>
              )}

              {/* SCREEN 3: AUTO-PLAYS FINAL REVERSED, GUESS ALOUD & SCORE (auto-advances!) */}
              {phase === 'guess-verdict' && originalClip && mimicClip && (
                <>
                  <div className="machined-slate flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 sm:px-5 sm:py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <PlayerAvatar name={guesser.name} color={guesser.color} size="md" />
                      <h1 className="truncate font-display text-xl font-bold text-white sm:text-2xl lg:text-3xl">
                        {guesser.name}&apos;s Guess
                      </h1>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playMechClick('stop')
                        stopAllPlayback()
                        onRedoMimic()
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#475569] bg-[#1E293B] px-3 py-2 font-mono text-xs font-bold text-[#E2E8F0] hover:bg-[#334155] sm:text-sm"
                    >
                      <RotateCcw className="h-4 w-4" />
                      REDO B
                    </button>
                  </div>

                  <button
                    type="button"
                    data-latched={playingSlot === 'final-reversed' || pendingAutoPlay}
                    onClick={() =>
                      togglePlay('final-reversed', mimicClip.reversedBuffer, {
                        onStart: onIncrementFinalReplay,
                      })
                    }
                    className="piano-key flex min-h-[68px] w-full flex-1 cursor-pointer items-center justify-center gap-3 bg-[#F25C22] px-5 py-4 font-display text-2xl font-bold tracking-wider text-white uppercase sm:text-3xl"
                  >
                    {playingSlot === 'final-reversed' ? (
                      <>
                        <Square className="h-7 w-7 fill-current" />
                        <span>STOP</span>
                      </>
                    ) : pendingAutoPlay ? (
                      <>
                        <Loader2 className="h-7 w-7 animate-spin" />
                        <span>REWINDING...</span>
                      </>
                    ) : (
                      <>
                        <Rewind className="h-7 w-7 stroke-[2.75]" />
                        <span>REPLAY FINAL</span>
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
                      className="piano-key brushed-aluminum flex shrink-0 w-full cursor-pointer items-center justify-center gap-2.5 py-4 font-mono text-base font-bold text-[#142540] uppercase sm:py-5 sm:text-lg"
                    >
                      <Eye className="h-5 w-5 sm:h-6 sm:w-6" />
                      <span>REVEAL SIDE A</span>
                    </button>
                  ) : (
                    <div className="jcard-paper shrink-0 space-y-2.5 rounded-xl p-3.5 sm:p-5">
                      <div>
                        <span className="font-mono text-xs font-bold text-[#475569] uppercase sm:text-sm">
                          SIDE A ({speaker.name})
                        </span>
                        {secretWord.trim() ? (
                          <p className="font-hand text-5xl leading-tight font-bold text-[#1C2B4B] sm:text-6xl">
                            &ldquo;{secretWord.trim()}&rdquo;
                          </p>
                        ) : (
                          <input
                            type="text"
                            value={secretWord}
                            onChange={(e) => onChangeSecretWord(e.target.value)}
                            placeholder="Label for Wrapped (optional)..."
                            maxLength={60}
                            className="mt-1 w-full rounded-lg border-2 border-[#1C2B4B]/40 bg-[#FFFDF8] px-3 py-2 text-lg font-semibold text-[#162032]"
                          />
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => togglePlay('original', originalClip.buffer)}
                          className="piano-key flex cursor-pointer items-center justify-center gap-2 bg-[#1F4E8C] py-3 font-mono text-sm font-bold text-white sm:text-base"
                        >
                          {playingSlot === 'original' ? (
                            <Square className="h-4 w-4 fill-current" />
                          ) : (
                            <Play className="h-4 w-4 fill-current" />
                          )}
                          SIDE A
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            toggleBeforeAfter(originalClip.buffer, mimicClip.reversedBuffer)
                          }
                          className="piano-key flex cursor-pointer items-center justify-center gap-2 bg-[#F25C22] py-3 font-mono text-sm font-bold text-white sm:text-base"
                        >
                          {playingSlot === 'before-after' ? (
                            <Square className="h-4 w-4 fill-current" />
                          ) : (
                            <Play className="h-4 w-4 fill-current" />
                          )}
                          {playingSlot === 'before-after' ? 'STOP' : 'A → B'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid min-h-[68px] flex-1 grid-cols-2 gap-3 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (performance.now() < phaseGuardUntilRef.current) return
                        playMechClick('stop')
                        stopAllPlayback()
                        triggerWalkman('miss')
                        onMarkVerdict(false)
                      }}
                      className="piano-key flex cursor-pointer flex-col items-center justify-center gap-0.5 bg-[#E03131] px-2 py-3 text-white uppercase"
                    >
                      <span className="flex items-center gap-1.5 font-display text-xl font-bold sm:text-2xl">
                        <X className="h-6 w-6 stroke-[3]" />
                        <span>MISSED</span>
                      </span>
                      <span className="font-mono text-[11px] font-bold opacity-85 sm:text-xs">
                        0 PTS
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (performance.now() < phaseGuardUntilRef.current) return
                        playMechClick('press')
                        stopAllPlayback()
                        triggerWalkman('win')
                        onMarkVerdict(true)
                      }}
                      className="piano-key flex cursor-pointer flex-col items-center justify-center gap-0.5 bg-[#22A055] px-2 py-3 text-white uppercase"
                    >
                      <span className="flex items-center gap-1.5 font-display text-xl font-bold sm:text-2xl">
                        <Check className="h-6 w-6 stroke-[3]" />
                        <span>GOT IT</span>
                      </span>
                      <span className="font-mono text-[11px] font-bold opacity-95 sm:text-xs">
                        {isOneShotEligible ? 'B +2 (1-SHOT!) • A +0.5' : 'B +1 • A +0.5'}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Desktop-only persistent Standings J-Card */}
            {!showScoreboard && (
              <section
                aria-label="Live standings"
                className="jcard-paper hidden shrink-0 rounded-xl p-4 lg:block"
              >
                <div className="mb-2 flex items-center justify-between border-b-2 border-[#1C2B4B]/30 pb-1 font-mono text-sm font-bold text-[#1C2B4B]">
                  <span>STANDINGS</span>
                  <span>
                    ROUND {fullRoundNumber} • {turnInFullRound}/{cycleSize}
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {sortedPlayers.map((p, idx) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-[#FFFDF8]/90 px-3 py-1.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 font-mono text-sm font-bold text-[#64748B] tabular-nums">
                          #{idx + 1}
                        </span>
                        <PlayerAvatar name={p.name} color={p.color} size="xs" />
                        <span className="font-hand text-3xl leading-none font-bold text-[#162442]">
                          {p.name}
                        </span>
                      </div>
                      <span className="rounded bg-[#1C2B4B] px-3 py-0.5 font-mono text-sm font-bold text-[#F6F1E3] tabular-nums">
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
