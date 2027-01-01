import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Disc3,
  Download,
  Ear,
  Flame,
  Mic,
  Play,
  Repeat,
  Rewind,
  RotateCcw,
  Sparkles,
  Square,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import {
  formatTime,
  playAudioBuffer,
  playBeforeAndAfter,
  stitchBeforeAfterWav,
  stopAllPlayback,
} from '../lib/audioEngine'
import { playMechClick } from '../lib/mechSfx'
import { getContrastTextForColor } from '../lib/wordBank'
import {
  buildShareableRecapText,
  computePlayerStats,
  computeWrappedAwards,
} from '../lib/wrappedStats'
import type { Player, RoundRecord, WrappedAward } from '../types/game'
import { PlayerAvatar } from './PlayerAvatar'
import {
  WalkmanDeck3D,
  type WalkmanActionEvent,
  type WalkmanTransport,
} from './WalkmanDeck3D'
import { WaveformBars } from './WaveformBars'

interface WrappedScreenProps {
  players: Player[]
  rounds: RoundRecord[]
  initialView?: 'story' | 'vault'
  onUpdateRoundWord: (roundId: string, word: string) => void
  onBackToGame: () => void
  onPlayAgainSamePlayers: () => void
  onNewParty: () => void
}

type WrappedView = 'story' | 'vault'

interface ActiveAudioState {
  roundId: string
  track: 'original' | 'final' | 'mimic' | 'pair'
  stage?: 'first' | 'gap' | 'second' | 'idle'
  progress: number
  secondProgress: number
}

function AwardIcon({ icon }: { icon: WrappedAward['icon'] }) {
  switch (icon) {
    case 'crown':
      return <Crown className="h-5 w-5" />
    case 'ear':
      return <Ear className="h-5 w-5" />
    case 'repeat':
      return <Repeat className="h-5 w-5" />
    case 'flame':
      return <Flame className="h-5 w-5" />
    case 'mic':
      return <Mic className="h-5 w-5" />
    default:
      return <Sparkles className="h-5 w-5" />
  }
}

const STORY_SLIDES = 4

export function WrappedScreen({
  players,
  rounds,
  initialView = 'story',
  onUpdateRoundWord,
  onBackToGame,
  onPlayAgainSamePlayers,
  onNewParty,
}: WrappedScreenProps) {
  const [view, setView] = useState<WrappedView>(initialView)
  const [slideIdx, setSlideIdx] = useState(0)
  const [audioState, setAudioState] = useState<ActiveAudioState | null>(null)
  const [playingMixtape, setPlayingMixtape] = useState(false)
  const [copied, setCopied] = useState(false)
  const [expandedMimicIds, setExpandedMimicIds] = useState<Record<string, boolean>>({})
  const [actionEvent, setActionEvent] = useState<WalkmanActionEvent>(null)
  const [actionNonce, setActionNonce] = useState(0)

  const triggerWalkman = (ev: WalkmanActionEvent) => {
    setActionEvent(ev)
    setActionNonce((n) => n + 1)
  }

  const mixtapeAbortRef = useRef(false)

  const stats = useMemo(() => computePlayerStats(players, rounds), [players, rounds])
  const awards = useMemo(() => computeWrappedAwards(stats, rounds), [stats, rounds])

  const totalCorrect = rounds.filter((r) => r.correct).length
  const accuracyPct = rounds.length > 0 ? Math.round((totalCorrect / rounds.length) * 100) : 0
  const totalAudioSec = rounds.reduce(
    (sum, r) => sum + r.originalClip.durationSec + r.mimicClip.durationSec,
    0,
  )

  const featuredRound = useMemo(() => {
    return (
      rounds.find((r) => r.correct && r.secretWord.trim()) ??
      rounds.find((r) => r.secretWord.trim()) ??
      rounds[rounds.length - 1] ??
      null
    )
  }, [rounds])

  const activeRound =
    rounds.find((r) => r.id === audioState?.roundId) ?? featuredRound ?? rounds[0] ?? null

  const getPlayer = (id: string) => players.find((p) => p.id === id)

  useEffect(() => {
    return () => {
      mixtapeAbortRef.current = true
      stopAllPlayback()
    }
  }, [])

  const stopEverything = () => {
    mixtapeAbortRef.current = true
    setPlayingMixtape(false)
    stopAllPlayback()
    setAudioState(null)
  }

  const playSingleTrack = (round: RoundRecord, track: 'original' | 'final' | 'mimic') => {
    if (audioState?.roundId === round.id && audioState.track === track && !playingMixtape) {
      playMechClick('stop')
      stopEverything()
      return
    }
    playMechClick('press')
    stopEverything()
    const buffer =
      track === 'original'
        ? round.originalClip.buffer
        : track === 'final'
          ? round.mimicClip.reversedBuffer
          : round.mimicClip.buffer

    setAudioState({ roundId: round.id, track, progress: 0, secondProgress: 0 })
    playAudioBuffer(buffer, {
      onProgress: (p) => setAudioState((prev) => (prev ? { ...prev, progress: p } : null)),
      onEnded: () => setAudioState(null),
    })
  }

  const playRoundPair = (round: RoundRecord, onComplete?: () => void) => {
    if (!onComplete && audioState?.roundId === round.id && audioState.track === 'pair') {
      playMechClick('stop')
      stopEverything()
      return
    }
    if (!onComplete) {
      playMechClick('press')
      stopEverything()
    }
    setAudioState({
      roundId: round.id,
      track: 'pair',
      stage: 'first',
      progress: 0,
      secondProgress: 0,
    })
    playBeforeAndAfter(round.originalClip.buffer, round.mimicClip.reversedBuffer, {
      gapMs: 480,
      onStage: (stage) => setAudioState((prev) => (prev ? { ...prev, stage } : null)),
      onFirstProgress: (p) => setAudioState((prev) => (prev ? { ...prev, progress: p } : null)),
      onSecondProgress: (p) =>
        setAudioState((prev) => (prev ? { ...prev, secondProgress: p } : null)),
      onEnded: () => {
        setAudioState(null)
        onComplete?.()
      },
    })
  }

  const toggleMixtape = () => {
    if (playingMixtape) {
      playMechClick('stop')
      stopEverything()
      return
    }
    if (rounds.length === 0) return
    playMechClick('press')
    stopEverything()
    mixtapeAbortRef.current = false
    setPlayingMixtape(true)

    const playAtIndex = (index: number) => {
      if (mixtapeAbortRef.current || index >= rounds.length) {
        setPlayingMixtape(false)
        setAudioState(null)
        return
      }
      playRoundPair(rounds[index], () => {
        if (mixtapeAbortRef.current) return
        window.setTimeout(() => {
          playAtIndex(index + 1)
        }, 650)
      })
    }
    playAtIndex(0)
  }

  const handleDownloadRoundWav = (round: RoundRecord) => {
    const wavBlob = stitchBeforeAfterWav(
      round.originalClip.buffer,
      round.mimicClip.reversedBuffer,
    )
    const url = URL.createObjectURL(wavBlob)
    const slug = (round.secretWord.trim() || `round-${round.roundNumber}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    const a = document.createElement('a')
    a.href = url
    a.download = `oibaf-${slug || `round-${round.roundNumber}`}.wav`
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  const handleCopyRecap = async () => {
    const text = buildShareableRecapText(stats, rounds)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      // Clipboard may be blocked
    }
  }

  const topScore = stats[0]?.finalScore ?? 0
  const winners = stats.filter((s) => s.finalScore === topScore)

  const deckTransport: WalkmanTransport =
    audioState?.track === 'final' ||
    (audioState?.track === 'pair' && audioState.stage === 'second')
      ? 'playing-reverse'
      : audioState
        ? 'playing-forward'
        : 'idle'

  const deckSide: 'A' | 'B' =
    audioState?.track === 'final' ||
    (audioState?.track === 'pair' && audioState.stage === 'second')
      ? 'B'
      : 'A'

  const deckProgress = audioState
    ? audioState.track === 'pair' && audioState.stage === 'second'
      ? audioState.secondProgress
      : audioState.progress
    : 0.42

  if (view === 'story') {
    const slideThemes = [
      'bg-[#13294B] text-[#F8FAFC]',
      'bg-[#E5A728] text-[#141923]',
      'bg-[#B92B27] text-[#F8FAFC]',
      'bg-[#153B2E] text-[#F8FAFC]',
    ]
    const isLightSlide = slideIdx === 1

    return (
      <div
        className={`flex h-dvh w-full flex-col overflow-hidden transition-colors duration-300 ${slideThemes[slideIdx]}`}
      >
        <div className="mx-auto flex h-dvh w-full max-w-4xl flex-col justify-between gap-3 px-3 py-3 sm:px-6 sm:py-5 lg:px-8 lg:py-6">
          <header className="shrink-0 space-y-2.5">
            <div className="flex gap-2" role="tablist" aria-label="Wrapped slides">
              {Array.from({ length: STORY_SLIDES }, (_, idx) => (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={idx === slideIdx}
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => {
                    playMechClick('press')
                    stopEverything()
                    setSlideIdx(idx)
                  }}
                  className="h-2.5 flex-1 cursor-pointer overflow-hidden rounded-full"
                  style={{
                    backgroundColor: isLightSlide
                      ? 'rgba(20, 25, 35, 0.22)'
                      : 'rgba(255, 255, 255, 0.24)',
                  }}
                >
                  <span
                    className="block h-full transition-all duration-300"
                    style={{
                      width: idx <= slideIdx ? '100%' : '0%',
                      backgroundColor: isLightSlide ? '#141923' : '#F25C22',
                    }}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playMechClick('stop')
                    stopEverything()
                    onBackToGame()
                  }}
                  aria-label="Back to game"
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 font-mono text-xs font-extrabold tracking-wide shadow-sm sm:h-10 sm:text-sm ${
                    isLightSlide
                      ? 'bg-[#141923] text-[#F8FAFC] hover:bg-[#1E293B]'
                      : 'bg-[#EEF2F7] text-[#142540] hover:bg-white'
                  }`}
                >
                  <ArrowLeft className="h-4 w-4 stroke-[3] sm:h-5 sm:w-5" />
                  BACK
                </button>
                <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold tracking-wider uppercase sm:text-base">
                  <Disc3 className="h-4 w-4 sm:h-5 sm:w-5" />
                  <span className="hidden min-[380px]:inline">OIBAF WRAPPED</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playMechClick('eject')
                  stopEverything()
                  setView('vault')
                }}
                className={`cursor-pointer rounded-lg px-3 py-1.5 font-mono text-xs font-bold sm:text-sm ${
                  isLightSlide
                    ? 'bg-[#141923] text-[#F8FAFC]'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                J-CARD ({rounds.length}) →
              </button>
            </div>
          </header>

          <main
            key={slideIdx}
            className="animate-deck-in flex min-h-0 flex-1 flex-col justify-center py-1"
          >
            {slideIdx === 0 && (
              <div className="flex min-h-0 flex-1 flex-col justify-between gap-3 sm:gap-4">
                <h1 className="shrink-0 text-center font-display text-4xl leading-none font-bold uppercase sm:text-6xl">
                  OIBAF WRAPPED
                </h1>

                <div className="h-[26dvh] min-h-[145px] max-h-[225px] shrink-0 sm:h-[30dvh] sm:max-h-[260px]">
                  <WalkmanDeck3D
                    transport="playing-reverse"
                    side="A"
                    progress={0.45}
                    vuLevel={0.62}
                    sideATitle="Oibaf Wrapped"
                    sideASubtitle={`${rounds.length} TRACKS • ${accuracyPct}%`}
                    sideAAccent="#F25C22"
                    sideBTitle="Side B • Mixtape"
                    sideBSubtitle={`${rounds.length} TRACKS`}
                    sideBAccent="#1F4E8C"
                    actionEvent={actionEvent}
                    actionNonce={actionNonce}
                    onManualFlip={() => {
                      playMechClick('eject')
                      triggerWalkman('flip')
                    }}
                    heightClass="h-full w-full"
                  />
                </div>

                <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-4">
                  <div className="machined-slate flex items-center justify-between rounded-xl px-5 py-3 sm:flex-col sm:justify-center sm:p-5 sm:text-center">
                    <div className="font-mono text-base font-bold tracking-wider text-[#CBD5E1] sm:order-2 sm:mt-1 sm:text-base">
                      TRACKS
                    </div>
                    <div className="font-display text-5xl leading-none font-bold text-[#F25C22] tabular-nums sm:order-1 sm:text-6xl">
                      {rounds.length}
                    </div>
                  </div>
                  <div className="machined-slate flex items-center justify-between rounded-xl px-5 py-3 sm:flex-col sm:justify-center sm:p-5 sm:text-center">
                    <div className="font-mono text-base font-bold tracking-wider text-[#CBD5E1] sm:order-2 sm:mt-1 sm:text-base">
                      RIGHT
                    </div>
                    <div className="font-display text-5xl leading-none font-bold text-[#22C55E] tabular-nums sm:order-1 sm:text-6xl">
                      {accuracyPct}%
                    </div>
                  </div>
                  <div className="machined-slate flex items-center justify-between rounded-xl px-5 py-3 sm:flex-col sm:justify-center sm:p-5 sm:text-center">
                    <div className="font-mono text-base font-bold tracking-wider text-[#CBD5E1] sm:order-2 sm:mt-1 sm:text-base">
                      AUDIO
                    </div>
                    <div className="font-display text-5xl leading-none font-bold text-[#60A5FA] tabular-nums sm:order-1 sm:text-6xl">
                      {Math.max(1, Math.round(totalAudioSec))}s
                    </div>
                  </div>
                </div>
              </div>
            )}

            {slideIdx === 1 && (
              <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
                <div className="shrink-0">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#141923] px-3 py-1 font-mono text-xs font-bold text-[#E5A728] sm:text-sm">
                    <Crown className="h-4 w-4" />
                    {winners.length > 1 ? 'TIED #1' : 'WINNER'}
                  </span>
                  <h1 className="mt-2 font-display text-4xl leading-tight font-bold sm:text-5xl lg:text-6xl">
                    {topScore > 0 ? winners.map((w) => w.player.name).join(' & ') : 'No Points'}
                  </h1>
                </div>

                <div className="jcard-paper min-h-0 overflow-y-auto rounded-xl p-4 sm:p-5">
                  <ul className="space-y-2.5">
                    {stats.map((s) => (
                      <li
                        key={s.player.id}
                        className="flex items-center justify-between rounded-lg bg-[#FFFDF8] px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-6 font-mono text-sm font-bold text-[#1F4E8C] tabular-nums sm:text-base">
                            #{s.rank}
                          </span>
                          <PlayerAvatar name={s.player.name} color={s.player.color} size="sm" />
                          <div>
                            <div className="font-hand text-3xl leading-none font-bold text-[#162442] sm:text-4xl">
                              {s.player.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[11px] font-bold text-[#64748B]">
                              <span>
                                {s.correctGuesses}/{s.roundsGuessed} right
                              </span>
                              {s.fewestReplaysBonus > 0 && (
                                <span className="rounded bg-[#E0F2FE] px-1.5 py-0.5 text-[10px] text-[#0369A1]">
                                  +1 LISTENS
                                </span>
                              )}
                              {s.fewestRedosBonus > 0 && (
                                <span className="rounded bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] text-[#15803D]">
                                  +1 RE-RECORDS
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md bg-[#1C2B4B] px-3 py-1 font-mono text-sm font-bold text-[#F6F1E3] tabular-nums sm:text-base">
                          {s.finalScore} {s.finalScore === 1 ? 'PT' : 'PTS'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {slideIdx === 2 && (
              <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
                <h1 className="shrink-0 font-display text-4xl font-bold uppercase sm:text-5xl">
                  AWARDS
                </h1>
                <div className="min-h-0 space-y-3 overflow-y-auto">
                  {awards.length > 0 ? (
                    awards.map((award) => (
                      <div
                        key={award.id}
                        className="jcard-paper flex items-center justify-between gap-3 rounded-xl p-4 sm:p-5"
                      >
                        <div className="flex items-center gap-3.5">
                          <span
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                            style={{
                              backgroundColor: award.playerColor,
                              color: getContrastTextForColor(award.playerColor),
                            }}
                          >
                            <AwardIcon icon={award.icon} />
                          </span>
                          <div>
                            <div className="font-mono text-xs font-bold text-[#B92B27] uppercase sm:text-sm">
                              {award.title}
                            </div>
                            <div className="font-hand text-3xl leading-none font-bold text-[#162442] sm:text-4xl">
                              {award.playerName}
                            </div>
                            <div className="mt-0.5 text-xs font-medium text-[#475569] sm:text-sm">
                              {award.detail}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md bg-[#1C2B4B] px-3 py-1.5 font-mono text-sm font-bold text-[#F6F1E3] tabular-nums sm:text-base">
                          {award.stat}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="jcard-paper rounded-xl p-5 font-mono text-sm font-bold">
                      Play more rounds for awards.
                    </div>
                  )}
                </div>
              </div>
            )}

            {slideIdx === 3 && featuredRound && (
              <div className="flex min-h-0 flex-1 flex-col justify-between gap-3 sm:gap-4">
                <h1 className="shrink-0 text-center font-display text-4xl font-bold uppercase sm:text-6xl">
                  REPLAY
                </h1>

                <div className="h-[26dvh] min-h-[145px] max-h-[225px] shrink-0 sm:h-[30dvh] sm:max-h-[260px]">
                  <WalkmanDeck3D
                    transport={deckTransport}
                    side={deckSide}
                    progress={deckProgress}
                    vuLevel={audioState ? 0.65 : 0}
                    sideATitle={featuredRound.secretWord || `Track #${featuredRound.roundNumber}`}
                    sideASubtitle={`SIDE A • ${getPlayer(featuredRound.speakerId)?.name ?? ''}`}
                    sideAAccent="#22A055"
                    sideBTitle={`${getPlayer(featuredRound.guesserId)?.name ?? ''} • Final`}
                    sideBSubtitle={`TRACK #${featuredRound.roundNumber}`}
                    sideBAccent="#F25C22"
                    actionEvent={actionEvent}
                    actionNonce={actionNonce}
                    onManualFlip={() => {
                      playMechClick('eject')
                      triggerWalkman('flip')
                    }}
                    heightClass="h-full w-full"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => playRoundPair(featuredRound)}
                  className="piano-key flex min-h-[76px] w-full flex-1 cursor-pointer items-center justify-center gap-3 bg-[#F25C22] py-5 font-display text-2xl font-bold tracking-wider text-white uppercase sm:text-3xl"
                >
                  {audioState?.roundId === featuredRound.id && audioState.track === 'pair' ? (
                    <>
                      <Square className="h-6 w-6 fill-current" />
                      STOP
                    </>
                  ) : (
                    <>
                      <Play className="h-6 w-6 fill-current" />
                      PLAY ORIGINAL → FINAL
                    </>
                  )}
                </button>
              </div>
            )}
          </main>

          <footer className="flex shrink-0 items-center justify-between gap-3">
            <button
              type="button"
              disabled={slideIdx === 0}
              onClick={() => {
                playMechClick('press')
                stopEverything()
                setSlideIdx((i) => Math.max(0, i - 1))
              }}
              className="piano-key brushed-aluminum inline-flex cursor-pointer items-center gap-1.5 px-5 py-3.5 font-mono text-sm font-bold text-[#142540] sm:text-base"
            >
              <ChevronLeft className="h-5 w-5" />
              PREV
            </button>

            {slideIdx < STORY_SLIDES - 1 ? (
              <button
                type="button"
                onClick={() => {
                  playMechClick('press')
                  stopEverything()
                  setSlideIdx((i) => i + 1)
                }}
                className="piano-key flex flex-1 cursor-pointer items-center justify-center gap-2 bg-[#F25C22] py-3.5 font-display text-lg font-bold tracking-wider text-white uppercase sm:text-xl"
              >
                NEXT
                <ChevronRight className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playMechClick('eject')
                  stopEverything()
                  setView('vault')
                }}
                className="piano-key flex flex-1 cursor-pointer items-center justify-center gap-2 bg-[#F25C22] py-3.5 font-display text-lg font-bold tracking-wider text-white uppercase sm:text-xl"
              >
                ALL TRACKS ({rounds.length})
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </footer>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1440px] flex-col p-1.5 sm:p-3 lg:p-4">
      <div className="walkman-shell relative flex-1 overflow-hidden rounded-[18px] p-2.5 sm:rounded-[24px] sm:p-4 lg:p-5">
        <span className="screw-head absolute top-2.5 left-2.5" aria-hidden="true" />
        <span className="screw-head absolute top-2.5 right-2.5" aria-hidden="true" />

        <header className="brushed-aluminum mb-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2 sm:rounded-2xl sm:px-4 sm:py-2.5 lg:mb-4">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => {
                playMechClick('stop')
                stopEverything()
                onBackToGame()
              }}
              aria-label="Back to game"
              title="Back to game"
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-2 border-[#142540]/40 bg-white px-3 font-mono text-xs font-extrabold tracking-wide text-[#142540] shadow-sm hover:bg-[#F8FAFC] sm:h-10 sm:px-3.5 sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4 stroke-[3] sm:h-5 sm:w-5" />
              <span>BACK</span>
            </button>
            <div>
              <h1 className="font-display text-xl leading-none font-bold text-[#142540] sm:text-2xl">
                OIBAF WRAPPED
              </h1>
              <p className="mt-0.5 font-mono text-xs font-bold text-[#43526B] tabular-nums sm:text-sm">
                {rounds.length} {rounds.length === 1 ? 'TRACK' : 'TRACKS'} • {accuracyPct}%
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playMechClick('press')
              stopEverything()
              setSlideIdx(0)
              setView('story')
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1F4E8C] px-3 py-2 font-mono text-xs font-bold text-white sm:px-3.5 sm:text-sm"
          >
            <Sparkles className="h-4 w-4" />
            STORY
          </button>
        </header>

        {/* Responsive Wrapped Grid: Stacked on Mobile, Sticky 3D Deck + Scrollable J-Card on Desktop */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-5">
          {/* Left Sticky Column: Live 3D Walkman + Master Controls + Final Standings + Footer Actions */}
          <div className="space-y-3 lg:sticky lg:top-5 lg:col-span-5">
            <WalkmanDeck3D
              transport={deckTransport}
              side={deckSide}
              progress={deckProgress}
              vuLevel={audioState ? 0.65 : 0}
              sideATitle={activeRound?.secretWord || 'Oibaf Mixtape'}
              sideASubtitle={
                activeRound
                  ? `T${String(activeRound.roundNumber).padStart(2, '0')} • ${getPlayer(activeRound.speakerId)?.name ?? ''}`
                  : 'OIBAF'
              }
              sideAAccent="#1F4E8C"
              sideBTitle={
                activeRound
                  ? `${getPlayer(activeRound.guesserId)?.name ?? ''} • Final`
                  : 'Side B'
              }
              sideBSubtitle={
                activeRound
                  ? `T${String(activeRound.roundNumber).padStart(2, '0')} • REVERSED`
                  : 'OIBAF'
              }
              sideBAccent="#F25C22"
              actionEvent={actionEvent}
              actionNonce={actionNonce}
              onManualFlip={() => {
                playMechClick('eject')
                triggerWalkman('flip')
              }}
              heightClass="h-[clamp(140px,22dvh,185px)] sm:h-52 lg:h-56"
            />

            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={toggleMixtape}
                className={`piano-key col-span-2 flex cursor-pointer items-center justify-center gap-2 py-3.5 font-display text-base font-bold tracking-wider text-white uppercase sm:text-lg ${
                  playingMixtape ? 'bg-[#E03131]' : 'bg-[#F25C22]'
                }`}
              >
                {playingMixtape ? (
                  <>
                    <Square className="h-5 w-5 fill-current" />
                    STOP
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-current" />
                    PLAY ALL ({rounds.length})
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyRecap}
                className="piano-key brushed-aluminum flex cursor-pointer items-center justify-center gap-1.5 py-3.5 font-mono text-xs font-bold text-[#142540] sm:text-sm"
              >
                {copied ? <Check className="h-4 w-4 text-[#16A34A]" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? 'COPIED' : 'COPY'}</span>
              </button>
            </div>

            <div className="jcard-paper rounded-xl p-4">
              <div className="mb-2 flex items-center justify-between border-b-2 border-[#1C2B4B] pb-1">
                <h2 className="flex items-center gap-1.5 font-display text-sm font-bold tracking-wider text-[#1C2B4B] uppercase sm:text-base">
                  <Trophy className="h-4 w-4 text-[#F25C22]" />
                  STANDINGS
                </h2>
              </div>
              <ul className="space-y-1.5">
                {stats.map((s) => (
                  <li
                    key={s.player.id}
                    className="flex items-center justify-between rounded-lg bg-[#FFFDF8] px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 font-mono text-xs font-bold text-[#1F4E8C] sm:text-sm">
                        #{s.rank}
                      </span>
                      <PlayerAvatar name={s.player.name} color={s.player.color} size="xs" />
                      <span className="font-hand text-2xl leading-none font-bold text-[#162442] sm:text-3xl">
                        {s.player.name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {s.fewestReplaysBonus > 0 && (
                        <span
                          title="Fewest reverse listens bonus (+1)"
                          className="rounded bg-[#E0F2FE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0369A1]"
                        >
                          +1 LISTENS
                        </span>
                      )}
                      {s.fewestRedosBonus > 0 && (
                        <span
                          title="Fewest re-records bonus (+1)"
                          className="rounded bg-[#DCFCE7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#15803D]"
                        >
                          +1 REDOS
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold text-[#64748B] tabular-nums">
                        {s.correctGuesses}/{s.roundsGuessed}
                      </span>
                      <span className="rounded bg-[#1C2B4B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F6F1E3] tabular-nums sm:text-sm">
                        {s.finalScore} {s.finalScore === 1 ? 'PT' : 'PTS'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <footer className="hidden grid-cols-2 gap-2.5 lg:grid">
              <button
                type="button"
                onClick={() => {
                  playMechClick('eject')
                  stopEverything()
                  onPlayAgainSamePlayers()
                }}
                className="piano-key flex cursor-pointer items-center justify-center gap-2 bg-[#22A055] py-3.5 font-display text-sm font-bold tracking-wider text-white uppercase sm:text-base"
              >
                <RotateCcw className="h-4 w-4" />
                PLAY AGAIN
              </button>

              <button
                type="button"
                onClick={() => {
                  playMechClick('eject')
                  stopEverything()
                  onNewParty()
                }}
                className="piano-key brushed-aluminum flex cursor-pointer items-center justify-center gap-2 py-3.5 font-display text-sm font-bold tracking-wider text-[#142540] uppercase sm:text-base"
              >
                <Users className="h-4 w-4" />
                NEW CREW
              </button>
            </footer>
          </div>

          {/* Right Column: Full Unfolded J-Card Tracklist */}
          <div className="jcard-paper rounded-xl p-3.5 sm:p-5 lg:col-span-7">
            <div className="mb-3 border-b-2 border-[#1C2B4B] pb-1">
              <h2 className="font-display text-sm font-bold tracking-wider text-[#1C2B4B] uppercase sm:text-base">
                TRACKLIST
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {rounds.map((round) => {
                const sp = getPlayer(round.speakerId)
                const gu = getPlayer(round.guesserId)
                const isActiveRound = audioState?.roundId === round.id
                const isOrigPlaying =
                  isActiveRound &&
                  (audioState.track === 'original' ||
                    (audioState.track === 'pair' && audioState.stage === 'first'))
                const isFinalPlaying =
                  isActiveRound &&
                  (audioState.track === 'final' ||
                    (audioState.track === 'pair' && audioState.stage === 'second'))
                const isPairPlaying = isActiveRound && audioState.track === 'pair'
                const isMimicPlaying = isActiveRound && audioState.track === 'mimic'
                const showMimic = Boolean(expandedMimicIds[round.id])

                return (
                  <article
                    key={round.id}
                    className="space-y-2.5 rounded-xl border border-[#1C2B4B]/30 bg-[#FFFDF8] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#475569]">
                          <span>{String(round.roundNumber).padStart(2, '0')}</span>
                          <span>•</span>
                          <span>
                            {sp?.name} → {gu?.name}
                          </span>
                        </div>
                        {round.secretWord.trim() ? (
                          <h3 className="font-hand text-3xl leading-tight font-bold text-[#162442] sm:text-4xl">
                            &ldquo;{round.secretWord.trim()}&rdquo;
                          </h3>
                        ) : (
                          <input
                            type="text"
                            value={round.secretWord}
                            onChange={(e) => onUpdateRoundWord(round.id, e.target.value)}
                            placeholder="Label (optional)..."
                            maxLength={60}
                            className="mt-1 w-full rounded-lg border border-[#1C2B4B]/30 bg-[#F6F1E3] px-2.5 py-1.5 text-sm font-semibold text-[#162032]"
                          />
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-mono text-xs font-bold text-white uppercase ${
                            round.correct ? 'bg-[#22A055]' : 'bg-[#E03131]'
                          }`}
                        >
                          {round.correct ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                          {round.correct ? 'RIGHT' : 'MISS'}
                        </span>
                        {round.oneShotBonus && (
                          <span className="rounded bg-[#F59E0B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#11151D] uppercase">
                            1-SHOT +1
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#141923] px-3 py-2.5">
                      <div className="mb-1.5 flex items-center justify-between font-mono text-xs font-bold text-[#CBD5E1]">
                        <button
                          type="button"
                          onClick={() => playSingleTrack(round, 'original')}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-white hover:text-[#F25C22]"
                        >
                          {isOrigPlaying && audioState?.track === 'original' ? (
                            <Square className="h-3.5 w-3.5 fill-current text-[#EF4444]" />
                          ) : (
                            <Play className="h-3.5 w-3.5 fill-current text-[#60A5FA]" />
                          )}
                          ORIGINAL
                        </button>
                        <span className="tabular-nums">{formatTime(round.originalClip.durationSec)}</span>
                      </div>
                      <WaveformBars
                        bars={round.originalClip.peaks}
                        progress={isOrigPlaying ? audioState.progress : 0}
                        accentColor="#60A5FA"
                        heightClass="h-7"
                      />
                    </div>

                    <div className="rounded-lg bg-[#141923] px-3 py-2.5">
                      <div className="mb-1.5 flex items-center justify-between font-mono text-xs font-bold text-[#CBD5E1]">
                        <button
                          type="button"
                          onClick={() => playSingleTrack(round, 'final')}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-[#FDBA74] hover:text-white"
                        >
                          {isFinalPlaying && audioState?.track === 'final' ? (
                            <Square className="h-3.5 w-3.5 fill-current text-[#F25C22]" />
                          ) : (
                            <Rewind className="h-3.5 w-3.5 text-[#F25C22]" />
                          )}
                          FINAL AUDIO
                        </button>
                        <span className="tabular-nums">{formatTime(round.mimicClip.durationSec)}</span>
                      </div>
                      <WaveformBars
                        bars={round.mimicClip.reversedPeaks}
                        progress={
                          isFinalPlaying
                            ? audioState.track === 'pair'
                              ? audioState.secondProgress
                              : audioState.progress
                            : 0
                        }
                        direction="reverse"
                        accentColor="#F25C22"
                        heightClass="h-7"
                      />
                    </div>

                    {showMimic && (
                      <div className="rounded-lg bg-[#141923] px-3 py-2.5">
                        <div className="mb-1.5 flex items-center justify-between font-mono text-xs font-bold text-[#CBD5E1]">
                          <button
                            type="button"
                            onClick={() => playSingleTrack(round, 'mimic')}
                            className="inline-flex cursor-pointer items-center gap-1.5 text-[#FDE047]"
                          >
                            {isMimicPlaying ? (
                              <Square className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Play className="h-3.5 w-3.5 fill-current" />
                            )}
                            RAW MIMIC
                          </button>
                          <span className="tabular-nums">{formatTime(round.mimicClip.durationSec)}</span>
                        </div>
                        <WaveformBars
                          bars={round.mimicClip.peaks}
                          progress={isMimicPlaying ? audioState.progress : 0}
                          accentColor="#FDE047"
                          heightClass="h-6"
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => playRoundPair(round)}
                        className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 font-mono text-xs font-bold text-white sm:text-sm ${
                          isPairPlaying ? 'bg-[#E03131]' : 'bg-[#1F4E8C] hover:bg-[#2560AD]'
                        }`}
                      >
                        {isPairPlaying ? (
                          <Square className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                        {isPairPlaying ? 'STOP' : 'ORIG → FINAL'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadRoundWav(round)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#1C2B4B]/40 bg-[#F6F1E3] px-3 py-2 font-mono text-xs font-bold text-[#1C2B4B] hover:bg-[#EBE2CA] sm:text-sm"
                      >
                        <Download className="h-3.5 w-3.5" />
                        WAV
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMimicIds((prev) => ({
                            ...prev,
                            [round.id]: !prev[round.id],
                          }))
                        }
                        className="cursor-pointer px-2 py-2 font-mono text-xs font-bold text-[#475569] hover:text-[#162032]"
                      >
                        {showMimic ? 'HIDE' : 'RAW'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </div>

        {/* Mobile/Tablet Footer Actions */}
        <footer className="mt-3.5 grid grid-cols-2 gap-2.5 lg:hidden">
          <button
            type="button"
            onClick={() => {
              playMechClick('eject')
              stopEverything()
              onPlayAgainSamePlayers()
            }}
            className="piano-key flex cursor-pointer items-center justify-center gap-2 bg-[#22A055] py-3.5 font-display text-sm font-bold tracking-wider text-white uppercase sm:text-base"
          >
            <RotateCcw className="h-4 w-4" />
            PLAY AGAIN
          </button>

          <button
            type="button"
            onClick={() => {
              playMechClick('eject')
              stopEverything()
              onNewParty()
            }}
            className="piano-key brushed-aluminum flex cursor-pointer items-center justify-center gap-2 py-3.5 font-display text-sm font-bold tracking-wider text-[#142540] uppercase sm:text-base"
          >
            <Users className="h-4 w-4" />
            NEW CREW
          </button>
        </footer>
      </div>
    </div>
  )
}
