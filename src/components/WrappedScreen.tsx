import { useEffect, useMemo, useRef, useState } from 'react'
import {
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
import {
  buildShareableRecapText,
  computePlayerStats,
  computeWrappedAwards,
} from '../lib/wrappedStats'
import { getContrastTextForColor } from '../lib/wordBank'
import type { Player, RoundRecord, WrappedAward } from '../types/game'
import { PlayerAvatar } from './PlayerAvatar'
import { WaveformBars } from './WaveformBars'

interface WrappedScreenProps {
  players: Player[]
  rounds: RoundRecord[]
  onUpdateRoundWord: (roundId: string, word: string) => void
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
  onUpdateRoundWord,
  onPlayAgainSamePlayers,
  onNewParty,
}: WrappedScreenProps) {
  const [view, setView] = useState<WrappedView>('story')
  const [slideIdx, setSlideIdx] = useState(0)
  const [audioState, setAudioState] = useState<ActiveAudioState | null>(null)
  const [playingMixtape, setPlayingMixtape] = useState(false)
  const [copied, setCopied] = useState(false)
  const [expandedMimicIds, setExpandedMimicIds] = useState<Record<string, boolean>>({})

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
      stopEverything()
      return
    }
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
      stopEverything()
      return
    }
    if (!onComplete) {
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
      stopEverything()
      return
    }
    if (rounds.length === 0) return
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
      // Clipboard may be blocked in insecure contexts
    }
  }

  const topScore = stats[0]?.player.score ?? 0
  const winners = stats.filter((s) => s.player.score === topScore)

  /* =====================================================================
     VIEW 1: 1920s TECHNICOLOR WRAPPED STORY CAROUSEL
     ===================================================================== */
  if (view === 'story') {
    const slideThemes = [
      'bg-[#1F6DB2] text-[#FAF6EC]', // Slide 0: Captain Cobalt
      'bg-[#E5B83B] text-[#15141A]', // Slide 1: Brass Cuff Gold
      'bg-[#C9352B] text-[#FAF6EC]', // Slide 2: Sweater Crimson
      'bg-[#2E7D3E] text-[#FAF6EC]', // Slide 3: Riverbank Green
    ]
    const isLightSlide = slideIdx === 1

    return (
      <div
        className={`flex min-h-dvh w-full flex-col transition-colors duration-300 ${slideThemes[slideIdx]}`}
      >
        <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-between px-4 py-5 sm:px-6 sm:py-8">
          {/* Top Story Progress Bars + Skip */}
          <header className="space-y-3">
            <div className="flex gap-1.5" role="tablist" aria-label="Wrapped slides">
              {Array.from({ length: STORY_SLIDES }, (_, idx) => (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={idx === slideIdx}
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => {
                    stopEverything()
                    setSlideIdx(idx)
                  }}
                  className="h-2.5 flex-1 cursor-pointer overflow-hidden rounded-full border-2 border-[#15141A] bg-[#FAF6EC]/35"
                >
                  <span
                    className="block h-full transition-all duration-300"
                    style={{
                      width: idx <= slideIdx ? '100%' : '0%',
                      backgroundColor: isLightSlide ? '#15141A' : '#E5B83B',
                    }}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-display text-sm tracking-wide">
                <Disc3 className="h-4 w-4" />
                OIBAF WRAPPED
              </span>
              <button
                type="button"
                onClick={() => {
                  stopEverything()
                  setView('vault')
                }}
                className="cel-btn-sm cursor-pointer rounded-full bg-[#FAF6EC] px-3 py-1 text-xs font-extrabold text-[#15141A]"
              >
                Full Tape ({rounds.length}) →
              </button>
            </div>
          </header>

          {/* Story Slide Body */}
          <main key={slideIdx} className="animate-cel-in my-auto py-7">
            {/* SLIDE 0: OPENING TITLE CARD */}
            {slideIdx === 0 && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <h1 className="cel-logo-shadow font-display text-4xl leading-[1.05] text-[#FAF6EC] sm:text-5xl">
                    That&apos;s All, Folks!
                  </h1>
                  <p className="text-base font-semibold text-[#EAF4FF]">
                    Your crew cranked the audio reel backwards, survived the gibberish, and cut a
                    hilarious soundtrack of the night.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="cel-card p-3.5 text-center">
                    <div className="font-display text-3xl text-[#1F6DB2] tabular-nums">
                      {rounds.length}
                    </div>
                    <div className="mt-1 text-xs font-extrabold text-[#15141A]">
                      {rounds.length === 1 ? 'Round' : 'Rounds'}
                    </div>
                  </div>
                  <div className="cel-card p-3.5 text-center">
                    <div className="font-display text-3xl text-[#2E7D3E] tabular-nums">
                      {accuracyPct}%
                    </div>
                    <div className="mt-1 text-xs font-extrabold text-[#15141A]">Right</div>
                  </div>
                  <div className="cel-card p-3.5 text-center">
                    <div className="font-display text-3xl text-[#C9352B] tabular-nums">
                      {Math.max(1, Math.round(totalAudioSec))}s
                    </div>
                    <div className="mt-1 text-xs font-extrabold text-[#15141A]">Flipped</div>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 1: CHAMPION & SCOREBOARD */}
            {slideIdx === 1 && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#15141A] bg-[#15141A] px-3.5 py-1 text-xs font-extrabold text-[#E5B83B]">
                    <Crown className="h-3.5 w-3.5" />
                    {winners.length > 1 ? 'CO-CHAMPIONS' : 'TOP OF THE BILL'}
                  </div>
                  <h1 className="font-display text-4xl leading-tight text-[#15141A] sm:text-5xl">
                    {topScore > 0
                      ? winners.map((w) => w.player.name).join(' & ')
                      : 'Nobody Cracked It!'}
                  </h1>
                  <p className="text-sm font-extrabold text-[#3B2E08]">
                    {topScore > 0
                      ? `Won the matinee with ${topScore} ${topScore === 1 ? 'point' : 'points'}.`
                      : 'Backwards speech stumped every player on deck.'}
                  </p>
                </div>

                <ul className="space-y-2.5">
                  {stats.map((s) => (
                    <li
                      key={s.player.id}
                      className="cel-card flex items-center justify-between px-3.5 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 font-mono text-sm font-bold text-[#1F6DB2] tabular-nums">
                          #{s.rank}
                        </span>
                        <PlayerAvatar name={s.player.name} color={s.player.color} size="sm" />
                        <div>
                          <div className="font-extrabold text-[#15141A]">{s.player.name}</div>
                          <div className="text-xs font-semibold text-[#4E4742]">
                            {s.correctGuesses}/{s.roundsGuessed} guessed right
                          </div>
                        </div>
                      </div>
                      <span className="rounded-lg border-2 border-[#15141A] bg-[#2E7D3E] px-2.5 py-1 font-mono text-sm font-bold text-[#FAF6EC] tabular-nums">
                        {s.player.score} {s.player.score === 1 ? 'PT' : 'PTS'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* SLIDE 2: SHOWTIME SUPERLATIVES */}
            {slideIdx === 2 && (
              <div className="space-y-5">
                <h1 className="cel-logo-shadow font-display text-4xl text-[#FAF6EC]">
                  The Awards
                </h1>

                {awards.length > 0 ? (
                  <div className="space-y-3">
                    {awards.map((award) => (
                      <div
                        key={award.id}
                        className="cel-card flex items-center justify-between gap-3 px-4 py-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#15141A] shadow-[2px_2px_0_#15141A]"
                            style={{
                              backgroundColor: award.playerColor,
                              color: getContrastTextForColor(award.playerColor),
                            }}
                          >
                            <AwardIcon icon={award.icon} />
                          </span>
                          <div>
                            <div className="text-xs font-extrabold text-[#C9352B]">
                              {award.title}
                            </div>
                            <div className="font-display text-lg text-[#15141A]">
                              {award.playerName}
                            </div>
                            <div className="text-xs font-semibold text-[#4E4742]">
                              {award.detail}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-lg border-2 border-[#15141A] bg-[#E5B83B] px-2.5 py-1 font-mono text-xs font-bold text-[#15141A] tabular-nums">
                          {award.stat}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="cel-card p-5 text-sm font-bold text-[#15141A]">
                    Play another round next time to unlock full party awards!
                  </div>
                )}
              </div>
            )}

            {/* SLIDE 3: FEATURED AUDIO HIGHLIGHT */}
            {slideIdx === 3 && (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h1 className="cel-logo-shadow font-display text-4xl text-[#FAF6EC]">
                    Roll the Tape!
                  </h1>
                  <p className="text-sm font-bold text-[#E1FCE6]">
                    Hear the original recording back-to-back with the final audio your friend tried
                    to guess.
                  </p>
                </div>

                {featuredRound && (
                  <div className="cel-card space-y-3.5 p-4 text-[#15141A]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#4E4742]">
                        R{featuredRound.roundNumber} • {getPlayer(featuredRound.speakerId)?.name}{' '}
                        → {getPlayer(featuredRound.guesserId)?.name}
                      </span>
                      <span
                        className={`rounded-full border-2 border-[#15141A] px-2.5 py-0.5 text-xs font-extrabold ${
                          featuredRound.correct
                            ? 'bg-[#2E7D3E] text-[#FAF6EC]'
                            : 'bg-[#C9352B] text-[#FAF6EC]'
                        }`}
                      >
                        {featuredRound.correct ? 'Got it!' : 'Missed'}
                      </span>
                    </div>

                    {featuredRound.secretWord && (
                      <p className="font-display text-2xl text-[#1F6DB2]">
                        &ldquo;{featuredRound.secretWord}&rdquo;
                      </p>
                    )}

                    <div className="space-y-2.5">
                      <div className="cel-reel px-3 py-2.5">
                        <div className="mb-1.5 flex items-center justify-between font-mono text-xs font-bold text-[#FAF6EC]">
                          <span>ORIGINAL RECORDING</span>
                          <span>{formatTime(featuredRound.originalClip.durationSec)}</span>
                        </div>
                        <WaveformBars
                          bars={featuredRound.originalClip.peaks}
                          progress={
                            audioState?.roundId === featuredRound.id &&
                            (audioState.track === 'original' ||
                              (audioState.track === 'pair' && audioState.stage === 'first'))
                              ? audioState.progress
                              : 0
                          }
                          accentColor="#C9352B"
                          heightClass="h-9"
                        />
                      </div>

                      <div className="cel-reel px-3 py-2.5">
                        <div className="mb-1.5 flex items-center justify-between font-mono text-xs font-bold text-[#E5B83B]">
                          <span>FINAL AUDIO (GUESSED FROM)</span>
                          <span>{formatTime(featuredRound.mimicClip.durationSec)}</span>
                        </div>
                        <WaveformBars
                          bars={featuredRound.mimicClip.reversedPeaks}
                          progress={
                            audioState?.roundId === featuredRound.id &&
                            (audioState.track === 'final' ||
                              (audioState.track === 'pair' && audioState.stage === 'second'))
                              ? audioState.track === 'pair'
                                ? audioState.secondProgress
                                : audioState.progress
                              : 0
                          }
                          direction="reverse"
                          accentColor="#E5B83B"
                          heightClass="h-9"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => playRoundPair(featuredRound)}
                      className="cel-btn-sm flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E5B83B] px-4 py-3 text-sm font-extrabold text-[#15141A]"
                    >
                      {audioState?.roundId === featuredRound.id && audioState.track === 'pair' ? (
                        <>
                          <Square className="h-4 w-4 fill-current" />
                          Stop Preview
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-current" />
                          Play Original → Final Audio
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </main>

          {/* Bottom Story Navigation */}
          <footer className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={slideIdx === 0}
              onClick={() => {
                stopEverything()
                setSlideIdx((i) => Math.max(0, i - 1))
              }}
              className="cel-btn-sm inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#FAF6EC] px-4 py-3 text-sm font-extrabold text-[#15141A] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4 stroke-[2.75]" />
              Back
            </button>

            {slideIdx < STORY_SLIDES - 1 ? (
              <button
                type="button"
                onClick={() => {
                  stopEverything()
                  setSlideIdx((i) => i + 1)
                }}
                className="cel-btn inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#FAF6EC] px-5 py-3 font-display text-base text-[#15141A]"
              >
                Next
                <ChevronRight className="h-5 w-5 stroke-[2.75]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  stopEverything()
                  setView('vault')
                }}
                className="cel-btn inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E5B83B] px-5 py-3 font-display text-base text-[#15141A]"
              >
                Open All {rounds.length} Clips
                <ChevronRight className="h-5 w-5 stroke-[2.75]" />
              </button>
            )}
          </footer>
        </div>
      </div>
    )
  }

  /* =====================================================================
     VIEW 2: FULL WRAPPED AUDIO VAULT (SUNLIT CEL PAPER + ALL ROUNDS)
     ===================================================================== */
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 py-5 sm:px-6 sm:py-8">
      {/* Cobalt & Gold-Cuff Wrapped Banner */}
      <header className="cel-banner mb-5 overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#15141A] bg-[#E5B83B] text-[#15141A] shadow-[2px_2px_0_#15141A]">
              <Disc3 className="h-5 w-5" />
            </span>
            <div>
              <h1 className="cel-logo-shadow font-display text-2xl leading-none text-[#FAF6EC]">
                Oibaf Wrapped
              </h1>
              <p className="mt-1 font-mono text-xs font-bold text-[#DCEEFF] tabular-nums">
                {rounds.length} {rounds.length === 1 ? 'ROUND' : 'ROUNDS'} • {accuracyPct}% RIGHT
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopEverything()
              setSlideIdx(0)
              setView('story')
            }}
            className="cel-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FAF6EC] px-3 py-1.5 text-xs font-extrabold text-[#15141A]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C9352B]" />
            Story
          </button>
        </div>
        <div className="cuff-trim" aria-hidden="true" />
      </header>

      {/* Final Scoreboard Card */}
      <section className="cel-card mb-5 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-base text-[#15141A]">
            <Trophy className="h-4 w-4 text-[#C9352B]" />
            Final Scoreboard
          </h2>
          <button
            type="button"
            onClick={handleCopyRecap}
            className="cel-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#E5B83B] px-3 py-1 text-xs font-extrabold text-[#15141A]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Recap
              </>
            )}
          </button>
        </div>

        <ul className="space-y-2">
          {stats.map((s) => (
            <li
              key={s.player.id}
              className="flex items-center justify-between rounded-xl border-2 border-[#15141A] bg-[#FFFDF7] px-3 py-2"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-5 font-mono text-xs font-bold text-[#4E4742] tabular-nums">
                  #{s.rank}
                </span>
                <PlayerAvatar name={s.player.name} color={s.player.color} size="xs" />
                <span className="text-sm font-extrabold text-[#15141A]">{s.player.name}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold text-[#4E4742] tabular-nums">
                  {s.correctGuesses}/{s.roundsGuessed}
                </span>
                <span className="rounded-md border-[1.5px] border-[#15141A] bg-[#2E7D3E] px-2 py-0.5 font-mono text-xs font-bold text-[#FAF6EC] tabular-nums">
                  {s.player.score} {s.player.score === 1 ? 'PT' : 'PTS'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Play Full Tape Button */}
      {rounds.length > 0 && (
        <button
          type="button"
          onClick={toggleMixtape}
          className={`cel-btn mb-5 flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl px-5 py-4 font-display text-base ${
            playingMixtape
              ? 'bg-[#C9352B] text-[#FAF6EC]'
              : 'bg-[#E5B83B] text-[#15141A] hover:bg-[#EFC756]'
          }`}
        >
          {playingMixtape ? (
            <>
              <Square className="h-5 w-5 fill-current" />
              Stop Full Audio Tape
            </>
          ) : (
            <>
              <Play className="h-5 w-5 fill-current" />
              Play Full Tape ({rounds.length} {rounds.length === 1 ? 'Round' : 'Rounds'})
            </>
          )}
        </button>
      )}

      {/* Round-by-Round Audio Vault */}
      <section aria-label="Round recordings" className="mb-8 space-y-4">
        <h2 className="font-display text-xl text-[#15141A]">Original vs. Final Audio</h2>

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
            <article key={round.id} className="cel-card space-y-3 p-4">
              {/* Round Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border-[1.5px] border-[#15141A] bg-[#E5B83B] px-2 py-0.5 font-mono text-xs font-bold text-[#15141A] tabular-nums">
                      R{round.roundNumber}
                    </span>
                    <span className="text-xs font-extrabold text-[#4E4742]">
                      {sp?.name ?? 'Speaker'} → {gu?.name ?? 'Guesser'}
                    </span>
                  </div>
                  {round.secretWord.trim() ? (
                    <h3 className="mt-1.5 font-display text-xl text-[#1F6DB2]">
                      &ldquo;{round.secretWord.trim()}&rdquo;
                    </h3>
                  ) : (
                    <input
                      type="text"
                      value={round.secretWord}
                      onChange={(e) => onUpdateRoundWord(round.id, e.target.value)}
                      placeholder="Label this word (optional)..."
                      maxLength={60}
                      className="mt-1.5 w-full rounded-lg border-2 border-[#15141A] bg-[#FFFDF7] px-2.5 py-1 text-sm font-bold text-[#15141A] placeholder:font-medium placeholder:text-[#7A7168]"
                    />
                  )}
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#15141A] px-2.5 py-1 text-xs font-extrabold ${
                    round.correct
                      ? 'bg-[#2E7D3E] text-[#FAF6EC]'
                      : 'bg-[#C9352B] text-[#FAF6EC]'
                  }`}
                >
                  {round.correct ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                  {round.correct ? 'Right' : 'Missed'}
                </span>
              </div>

              {/* Track 1: Original Recording */}
              <div className="cel-reel p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => playSingleTrack(round, 'original')}
                    className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold text-[#FAF6EC] hover:text-[#E5B83B]"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#15141A] bg-[#C9352B] text-[#FAF6EC]">
                      {isOrigPlaying && audioState?.track === 'original' ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Play className="h-3 w-3 fill-current" />
                      )}
                    </span>
                    Original ({sp?.name})
                  </button>
                  <span className="font-mono text-xs font-bold text-[#B8C4E0] tabular-nums">
                    {formatTime(round.originalClip.durationSec)}
                  </span>
                </div>
                <WaveformBars
                  bars={round.originalClip.peaks}
                  progress={isOrigPlaying ? audioState.progress : 0}
                  accentColor="#C9352B"
                  heightClass="h-8"
                />
              </div>

              {/* Track 2: Final Audio (Guessed From) */}
              <div className="cel-reel p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => playSingleTrack(round, 'final')}
                    className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold text-[#E5B83B] hover:text-[#FAF6EC]"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#15141A] bg-[#1F6DB2] text-[#FAF6EC]">
                      {isFinalPlaying && audioState?.track === 'final' ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Play className="h-3 w-3 fill-current" />
                      )}
                    </span>
                    Final Audio ({gu?.name}&apos;s reversed mimic)
                  </button>
                  <span className="font-mono text-xs font-bold text-[#B8C4E0] tabular-nums">
                    {formatTime(round.mimicClip.durationSec)}
                  </span>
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
                  accentColor="#E5B83B"
                  heightClass="h-8"
                />
              </div>

              {/* Optional Raw Mimic */}
              {showMimic && (
                <div className="cel-reel p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => playSingleTrack(round, 'mimic')}
                      className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold text-[#FAF6EC]"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#15141A] bg-[#E5B83B] text-[#15141A]">
                        {isMimicPlaying ? (
                          <Square className="h-3 w-3 fill-current" />
                        ) : (
                          <Rewind className="h-3 w-3" />
                        )}
                      </span>
                      Raw Mimic ({gu?.name})
                    </button>
                    <span className="font-mono text-xs font-bold text-[#B8C4E0] tabular-nums">
                      {formatTime(round.mimicClip.durationSec)}
                    </span>
                  </div>
                  <WaveformBars
                    bars={round.mimicClip.peaks}
                    progress={isMimicPlaying ? audioState.progress : 0}
                    accentColor="#E5B83B"
                    heightClass="h-7"
                  />
                </div>
              )}

              {/* Card Action Row */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => playRoundPair(round)}
                  className={`cel-btn-sm inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-extrabold ${
                    isPairPlaying
                      ? 'bg-[#15141A] text-[#E5B83B]'
                      : 'bg-[#1F6DB2] text-[#FAF6EC] hover:bg-[#247BC7]'
                  }`}
                >
                  {isPairPlaying ? (
                    <Square className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current" />
                  )}
                  {isPairPlaying ? 'Stop' : 'Original → Final'}
                </button>

                <button
                  type="button"
                  onClick={() => handleDownloadRoundWav(round)}
                  className="cel-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#FAF6EC] px-3 py-2.5 text-xs font-extrabold text-[#15141A]"
                  title="Download stitched Original + Final audio as WAV"
                >
                  <Download className="h-3.5 w-3.5" />
                  WAV
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedMimicIds((prev) => ({ ...prev, [round.id]: !prev[round.id] }))
                  }
                  className="cursor-pointer rounded-xl px-2 py-2 text-xs font-extrabold text-[#4E4742] hover:text-[#15141A]"
                >
                  {showMimic ? 'Hide mimic' : 'Raw mimic'}
                </button>
              </div>
            </article>
          )
        })}
      </section>

      {/* Footer Replay Controls */}
      <footer className="mt-auto space-y-2.5 pt-2">
        <button
          type="button"
          onClick={() => {
            stopEverything()
            onPlayAgainSamePlayers()
          }}
          className="cel-btn flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#2E7D3E] px-6 py-4 font-display text-base text-[#FAF6EC] hover:bg-[#359148]"
        >
          <RotateCcw className="h-4 w-4 stroke-[2.75]" />
          Play Again (Same Crew)
        </button>

        <button
          type="button"
          onClick={() => {
            stopEverything()
            onNewParty()
          }}
          className="cel-btn flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FAF6EC] px-6 py-3.5 text-sm font-extrabold text-[#15141A] hover:bg-white"
        >
          <Users className="h-4 w-4" />
          Edit Players / New Party
        </button>
      </footer>
    </div>
  )
}
