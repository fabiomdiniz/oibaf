import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Dices,
  Eye,
  Flag,
  Gauge,
  Play,
  Rewind,
  RotateCcw,
  Square,
  Trophy,
  Volume2,
  X,
} from 'lucide-react'
import {
  formatTime,
  playAudioBuffer,
  playBeforeAndAfter,
  stopAllPlayback,
} from '../lib/audioEngine'
import { getRandomPartyWord } from '../lib/wordBank'
import type { AudioClip, GamePhase, Player, RoundRecord } from '../types/game'
import { PlayerAvatar } from './PlayerAvatar'
import { RecordButton } from './RecordButton'
import { WaveformBars } from './WaveformBars'

interface ActiveGameScreenProps {
  players: Player[]
  rounds: RoundRecord[]
  phase: Exclude<GamePhase, 'lobby' | 'wrapped'>
  roundNumber: number
  speakerId: string
  guesserId: string
  nextPair: { speakerId: string; guesserId: string }
  secretWord: string
  originalClip: AudioClip | null
  mimicClip: AudioClip | null
  reversedReplays: number
  lastCompletedRound: RoundRecord | null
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

export function ActiveGameScreen({
  players,
  rounds,
  phase,
  roundNumber,
  speakerId,
  guesserId,
  nextPair,
  secretWord,
  originalClip,
  mimicClip,
  reversedReplays,
  lastCompletedRound,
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

  const speaker = players.find((p) => p.id === speakerId) ?? players[0]
  const guesser = players.find((p) => p.id === guesserId) ?? players[1]
  const nextSpeaker = players.find((p) => p.id === nextPair.speakerId) ?? players[0]
  const nextGuesser = players.find((p) => p.id === nextPair.guesserId) ?? players[1]

  const sortedPlayers = [...players].sort((a, b) => b.score - a.score)

  useEffect(() => {
    stopAllPlayback()
    setPlayingSlot('none')
    setProgress(0)
    setSecondProgress(0)
    setBeforeAfterStage('idle')
    setShowPairPicker(false)
    setConfirmEnd(false)
    if (phase !== 'guess-verdict') {
      setRevealed(false)
    }
  }, [phase, roundNumber])

  useEffect(() => {
    return () => {
      stopAllPlayback()
    }
  }, [])

  const togglePlay = (
    slot: Exclude<PlayingSlot, 'none' | 'before-after'>,
    buffer: AudioBuffer,
    options?: { rate?: number; onStart?: () => void },
  ) => {
    if (playingSlot === slot) {
      stopAllPlayback()
      setPlayingSlot('none')
      setProgress(0)
      return
    }
    options?.onStart?.()
    setPlayingSlot(slot)
    setProgress(0)
    playAudioBuffer(buffer, {
      playbackRate: options?.rate ?? 1,
      onProgress: (p) => setProgress(p),
      onEnded: () => {
        setPlayingSlot('none')
        setProgress(0)
      },
    })
  }

  const toggleBeforeAfter = (orig: AudioBuffer, finalRev: AudioBuffer) => {
    if (playingSlot === 'before-after') {
      stopAllPlayback()
      setPlayingSlot('none')
      setProgress(0)
      setSecondProgress(0)
      setBeforeAfterStage('idle')
      return
    }
    setPlayingSlot('before-after')
    setProgress(0)
    setSecondProgress(0)
    playBeforeAndAfter(orig, finalRev, {
      onStage: (stage) => setBeforeAfterStage(stage),
      onFirstProgress: (p) => setProgress(p),
      onSecondProgress: (p) => setSecondProgress(p),
      onEnded: () => {
        setPlayingSlot('none')
        setProgress(0)
        setSecondProgress(0)
        setBeforeAfterStage('idle')
      },
    })
  }

  const handleEndButton = () => {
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

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 py-4 sm:px-6 sm:py-6">
      {/* Top Ink & Cel Matinee Header */}
      <header className="mb-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="cel-logo-shadow font-display text-2xl leading-none text-[#1F6DB2] sm:text-3xl">
            OIBAF
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowScoreboard((v) => !v)}
            className="cel-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FAF6EC] px-3 py-1.5 text-xs font-extrabold text-[#15141A] hover:bg-[#FFFDF7]"
          >
            <Trophy className="h-3.5 w-3.5 text-[#C9352B]" />
            <span>Scores</span>
            {showScoreboard ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleEndButton}
            className={`cel-btn-sm inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold ${
              rounds.length > 0
                ? 'bg-[#C9352B] text-[#FAF6EC] hover:bg-[#DA3E33]'
                : 'bg-[#FAF6EC] text-[#15141A] hover:bg-[#FFFDF7]'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            <span>{rounds.length > 0 ? 'End' : 'Lobby'}</span>
          </button>
        </div>
      </header>

      {/* Expandable Live Scoreboard */}
      {showScoreboard && (
        <section
          aria-label="Live scoreboard"
          className="cel-card animate-cel-in mb-4 p-3.5"
        >
          <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-[#15141A]">
            <span>Scoreboard</span>
            <span className="font-mono text-[#4E4742] tabular-nums">
              {rounds.length} {rounds.length === 1 ? 'ROUND' : 'ROUNDS'} DONE
            </span>
          </div>
          <ul className="space-y-1.5">
            {sortedPlayers.map((p, idx) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-xl border-2 border-[#15141A] bg-[#FFFDF7] px-3 py-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-5 font-mono text-xs font-bold text-[#4E4742] tabular-nums">
                    #{idx + 1}
                  </span>
                  <PlayerAvatar name={p.name} color={p.color} size="xs" />
                  <span className="text-sm font-extrabold text-[#15141A]">{p.name}</span>
                </div>
                <span className="rounded-md border-[1.5px] border-[#15141A] bg-[#E5B83B] px-2 py-0.5 font-mono text-xs font-bold text-[#15141A] tabular-nums">
                  {p.score} {p.score === 1 ? 'PT' : 'PTS'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Mid-round End Game confirmation */}
      {confirmEnd && (
        <div
          role="dialog"
          aria-label="End game confirmation"
          className="cel-card animate-cel-in mb-4 bg-[#FFF7DF] p-4"
        >
          <p className="font-display text-base text-[#15141A]">
            Wrap up the show now?
          </p>
          <p className="mt-1 text-xs font-semibold text-[#4E4742]">
            You have {rounds.length} completed {rounds.length === 1 ? 'round' : 'rounds'}. The
            current unfinished round will be skipped and Oibaf Wrapped will launch.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                stopAllPlayback()
                onEndGame()
              }}
              className="cel-btn-sm flex-1 cursor-pointer rounded-xl bg-[#C9352B] px-3.5 py-2.5 text-xs font-extrabold text-[#FAF6EC] hover:bg-[#D93F34]"
            >
              Yes, Show Wrapped
            </button>
            <button
              type="button"
              onClick={() => setConfirmEnd(false)}
              className="cel-btn-sm cursor-pointer rounded-xl bg-[#FAF6EC] px-3.5 py-2.5 text-xs font-extrabold text-[#15141A] hover:bg-white"
            >
              Keep Playing
            </button>
          </div>
        </div>
      )}

      {/* MAIN PHASE STAGE */}
      <main key={phase} className="animate-cel-in flex flex-1 flex-col justify-between gap-4 pb-3">
        {/* ============================================================
            PHASE 1: SPEAKER RECORDS ORIGINAL WORD
           ============================================================ */}
        {phase === 'record-original' && (
          <>
            <div className="space-y-4">
              {/* Cobalt Captain Banner with Gold Cuff Stripes */}
              <div className="cel-banner overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <PlayerAvatar name={speaker.name} color={speaker.color} size="md" />
                    <div>
                      <h1 className="font-display text-xl leading-tight text-[#FAF6EC]">
                        {speaker.name}&apos;s Turn
                      </h1>
                      <p className="mt-0.5 text-xs font-bold text-[#DCEEFF]">
                        Keep it secret from {guesser.name}!
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {players.length > 2 && !originalClip && (
                      <button
                        type="button"
                        onClick={() => setShowPairPicker((v) => !v)}
                        className="cel-btn-sm inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#FAF6EC] px-2.5 py-1.5 text-xs font-extrabold text-[#15141A]"
                        title="Change speaker or guesser"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Swap
                      </button>
                    )}
                    <span className="rounded-lg border-2 border-[#15141A] bg-[#E5B83B] px-2.5 py-1 font-mono text-xs font-bold text-[#15141A] shadow-[2px_2px_0_#15141A] tabular-nums">
                      R{roundNumber}
                    </span>
                  </div>
                </div>
                <div className="cuff-trim" aria-hidden="true" />

                {showPairPicker && (
                  <div className="grid grid-cols-2 gap-2.5 bg-[#FAF6EC] p-3.5 text-[#15141A]">
                    <label className="block text-xs font-extrabold">
                      Speaker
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
                        className="mt-1 w-full rounded-lg border-2 border-[#15141A] bg-[#FFFDF7] px-2.5 py-2 text-sm font-bold text-[#15141A]"
                      >
                        {players.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs font-extrabold">
                      Guesser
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
                        className="mt-1 w-full rounded-lg border-2 border-[#15141A] bg-[#FFFDF7] px-2.5 py-2 text-sm font-bold text-[#15141A]"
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
              </div>

              {/* Main White-Glove Recording Card */}
              <div className="cel-card space-y-4 p-4">
                {/* Optional secret word field + random idea chip */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="secret-word-input"
                      className="text-xs font-extrabold text-[#15141A]"
                    >
                      Secret word <span className="font-semibold text-[#4E4742]">(optional)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => onChangeSecretWord(getRandomPartyWord(secretWord))}
                      className="cel-btn-sm inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#E5B83B] px-2.5 py-1 text-xs font-extrabold text-[#15141A] hover:bg-[#EFC756]"
                    >
                      <Dices className="h-3.5 w-3.5" />
                      Idea
                    </button>
                  </div>
                  <input
                    id="secret-word-input"
                    type="text"
                    value={secretWord}
                    onChange={(e) => onChangeSecretWord(e.target.value)}
                    placeholder="Tag what you're saying (shown in Wrapped)..."
                    maxLength={60}
                    autoComplete="off"
                    className="w-full rounded-xl border-[2.5px] border-[#15141A] bg-[#FFFDF7] px-3.5 py-2.5 text-sm font-bold text-[#15141A] placeholder:font-medium placeholder:text-[#7A7168] focus:border-[#1F6DB2] focus:outline-none"
                  />
                </div>

                {/* Recorder OR Preview */}
                {!originalClip ? (
                  <RecordButton
                    onRecorded={onOriginalRecorded}
                    idleLabel="Tap to Record Word"
                    recordingLabel="Tap to Stop"
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="cel-reel px-3.5 py-3">
                      <div className="mb-2 flex items-center justify-between font-mono text-xs font-bold text-[#E5B83B] tabular-nums">
                        <span>
                          {playingSlot === 'original-reversed'
                            ? '◀◀ PLAYING REVERSED'
                            : 'RECORDING CAPTURED'}
                        </span>
                        <span>{formatTime(originalClip.durationSec)}</span>
                      </div>
                      <WaveformBars
                        bars={
                          playingSlot === 'original-reversed'
                            ? originalClip.reversedPeaks
                            : originalClip.peaks
                        }
                        progress={
                          playingSlot === 'original' || playingSlot === 'original-reversed'
                            ? progress
                            : 0
                        }
                        direction={playingSlot === 'original-reversed' ? 'reverse' : 'forward'}
                        accentColor={playingSlot === 'original-reversed' ? '#E5B83B' : '#C9352B'}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => togglePlay('original', originalClip.buffer)}
                        className={`cel-btn-sm inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-extrabold ${
                          playingSlot === 'original'
                            ? 'bg-[#C9352B] text-[#FAF6EC]'
                            : 'bg-[#F3E7CC] text-[#15141A] hover:bg-[#EFE0BF]'
                        }`}
                      >
                        {playingSlot === 'original' ? (
                          <Square className="h-4 w-4 fill-current" />
                        ) : (
                          <Play className="h-4 w-4 fill-current" />
                        )}
                        {playingSlot === 'original' ? 'Stop' : 'Original'}
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePlay('original-reversed', originalClip.reversedBuffer)}
                        className={`cel-btn-sm inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-extrabold ${
                          playingSlot === 'original-reversed'
                            ? 'bg-[#E5B83B] text-[#15141A]'
                            : 'bg-[#1F6DB2] text-[#FAF6EC] hover:bg-[#247BC7]'
                        }`}
                      >
                        {playingSlot === 'original-reversed' ? (
                          <Square className="h-4 w-4 fill-current" />
                        ) : (
                          <Rewind className="h-4 w-4 stroke-[2.5]" />
                        )}
                        {playingSlot === 'original-reversed' ? 'Stop' : 'Play Reversed'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        stopAllPlayback()
                        onClearOriginal()
                      }}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-extrabold text-[#4E4742] hover:text-[#15141A]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Re-record word
                    </button>
                  </div>
                )}
              </div>

              {/* Compact Brass Standings Strip when rounds already played */}
              {rounds.length > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-xl border-[2.5px] border-[#15141A] bg-[#E5B83B] px-3.5 py-2.5 text-xs font-extrabold text-[#15141A] shadow-[3px_3px_0_#15141A]">
                  <span className="truncate">
                    Leader: {sortedPlayers[0]?.name} ({sortedPlayers[0]?.score}{' '}
                    {sortedPlayers[0]?.score === 1 ? 'pt' : 'pts'})
                  </span>
                  <span className="shrink-0 font-mono tabular-nums">
                    {rounds.length} {rounds.length === 1 ? 'ROUND' : 'ROUNDS'}
                  </span>
                </div>
              )}
            </div>

            {originalClip && (
              <button
                type="button"
                onClick={() => {
                  stopAllPlayback()
                  onProceedToHandoff()
                }}
                className="cel-btn flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#2E7D3E] px-6 py-4 font-display text-lg text-[#FAF6EC] hover:bg-[#359148]"
              >
                <span>Pass to {guesser.name}</span>
                <ArrowRight className="h-5 w-5 stroke-[2.75]" />
              </button>
            )}
          </>
        )}

        {/* ============================================================
            PHASE 2: PASS-THE-PHONE PRIVACY SHIELD
           ============================================================ */}
        {phase === 'handoff' && (
          <div className="cel-card my-auto overflow-hidden text-center">
            <div className="bg-[#1F6DB2] px-6 pt-8 pb-6 text-[#FAF6EC]">
              <PlayerAvatar
                name={guesser.name}
                color={guesser.color}
                size="lg"
                className="mx-auto mb-4"
              />
              <h1 className="cel-logo-shadow font-display text-2xl leading-snug sm:text-3xl">
                Pass the phone to {guesser.name}
              </h1>
            </div>
            <div className="cuff-trim" aria-hidden="true" />
            <div className="space-y-6 px-6 py-7">
              <p className="mx-auto max-w-xs text-sm font-bold text-[#4E4742]">
                {speaker.name}&apos;s secret word is safely hidden. Ready to hear it backwards and
                mimic the gibberish?
              </p>
              <button
                type="button"
                onClick={onGuesserReady}
                className="cel-btn flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#2E7D3E] px-6 py-4 font-display text-lg text-[#FAF6EC] hover:bg-[#359148]"
              >
                <span>I&apos;m {guesser.name} — Ready</span>
                <ArrowRight className="h-5 w-5 stroke-[2.75]" />
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            PHASE 3: GUESSER LISTENS REVERSED & RECORDS MIMIC
           ============================================================ */}
        {phase === 'record-mimic' && originalClip && (
          <>
            <div className="space-y-4">
              {/* Banner */}
              <div className="cel-banner overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <PlayerAvatar name={guesser.name} color={guesser.color} size="md" />
                    <div>
                      <h1 className="font-display text-xl leading-tight text-[#FAF6EC]">
                        {guesser.name}, Mimic It!
                      </h1>
                      <p className="mt-0.5 text-xs font-bold text-[#DCEEFF]">
                        Listen to {speaker.name} backwards, then imitate it
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg border-2 border-[#15141A] bg-[#E5B83B] px-2.5 py-1 font-mono text-xs font-bold text-[#15141A] shadow-[2px_2px_0_#15141A] tabular-nums">
                    R{roundNumber}
                  </span>
                </div>
                <div className="cuff-trim" aria-hidden="true" />
              </div>

              {/* Listen to Speaker's Reversed Audio */}
              <div className="cel-card space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-extrabold text-[#15141A]">
                    <Volume2 className="h-4 w-4 text-[#1F6DB2] stroke-[2.5]" />
                    {speaker.name}&apos;s Reversed Clip
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSlowMode((s) => !s)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border-2 border-[#15141A] px-2 py-0.5 font-mono text-xs font-bold ${
                        slowMode
                          ? 'bg-[#E5B83B] text-[#15141A]'
                          : 'bg-[#FFFDF7] text-[#4E4742] hover:text-[#15141A]'
                      }`}
                      title="Toggle slower 0.8x playback"
                    >
                      <Gauge className="h-3 w-3" />
                      {slowMode ? '0.8x' : '1.0x'}
                    </button>
                    <span className="font-mono text-xs font-bold text-[#4E4742] tabular-nums">
                      {reversedReplays}×
                    </span>
                  </div>
                </div>

                <div className="cel-reel px-3.5 py-3">
                  <WaveformBars
                    bars={originalClip.reversedPeaks}
                    progress={playingSlot === 'original-reversed' ? progress : 0}
                    direction="reverse"
                    accentColor="#E5B83B"
                  />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    togglePlay('original-reversed', originalClip.reversedBuffer, {
                      rate: slowMode ? 0.8 : 1,
                      onStart: onIncrementReversedReplay,
                    })
                  }
                  className={`cel-btn-sm flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-extrabold ${
                    playingSlot === 'original-reversed'
                      ? 'bg-[#E5B83B] text-[#15141A]'
                      : 'bg-[#1F6DB2] text-[#FAF6EC] hover:bg-[#247BC7]'
                  }`}
                >
                  {playingSlot === 'original-reversed' ? (
                    <>
                      <Square className="h-4 w-4 fill-current" />
                      Stop Reversed Audio
                    </>
                  ) : (
                    <>
                      <Rewind className="h-4 w-4 stroke-[2.75]" />
                      Play Reversed Audio ({formatTime(originalClip.durationSec)})
                    </>
                  )}
                </button>
              </div>

              {/* Record Guesser's Mimic */}
              <div className="cel-card p-4">
                {!mimicClip ? (
                  <RecordButton
                    onRecorded={onMimicRecorded}
                    idleLabel="Record Your Reverse Mimic"
                    recordingLabel="Tap to Stop"
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="cel-reel px-3.5 py-3">
                      <div className="mb-2 flex items-center justify-between font-mono text-xs font-bold text-[#E5B83B] tabular-nums">
                        <span>IMITATION CAPTURED</span>
                        <span>{formatTime(mimicClip.durationSec)}</span>
                      </div>
                      <WaveformBars
                        bars={mimicClip.peaks}
                        progress={playingSlot === 'mimic' ? progress : 0}
                        direction="forward"
                        accentColor="#E5B83B"
                      />
                    </div>

                    <div className="flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => togglePlay('mimic', mimicClip.buffer)}
                        className="cel-btn-sm inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F3E7CC] px-3 py-2.5 text-xs font-extrabold text-[#15141A]"
                      >
                        {playingSlot === 'mimic' ? (
                          <Square className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                        {playingSlot === 'mimic' ? 'Stop' : 'Preview Mimic'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopAllPlayback()
                          onClearMimic()
                        }}
                        className="cel-btn-sm inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#FFFDF7] px-3.5 py-2.5 text-xs font-extrabold text-[#4E4742] hover:text-[#15141A]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Redo
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {mimicClip && (
              <button
                type="button"
                onClick={() => {
                  stopAllPlayback()
                  onProceedToGuess()
                }}
                className="cel-btn flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#E5B83B] px-6 py-4 font-display text-lg text-[#15141A] hover:bg-[#EFC756]"
              >
                <Rewind className="h-5 w-5 stroke-[2.75]" />
                <span>Reverse It Again &amp; Guess!</span>
              </button>
            )}
          </>
        )}

        {/* ============================================================
            PHASE 4: LISTEN DOUBLY-REVERSED, GUESS ALOUD, REVEAL & MARK
           ============================================================ */}
        {phase === 'guess-verdict' && originalClip && mimicClip && (
          <div className="space-y-4">
            {/* Banner */}
            <div className="cel-banner overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <PlayerAvatar name={guesser.name} color={guesser.color} size="md" />
                  <div>
                    <h1 className="font-display text-xl leading-tight text-[#FAF6EC]">
                      Time to Guess!
                    </h1>
                    <p className="mt-0.5 text-xs font-bold text-[#DCEEFF]">
                      Play the reversed mimic — guess {speaker.name}&apos;s word aloud
                    </p>
                  </div>
                </div>
                <span className="rounded-lg border-2 border-[#15141A] bg-[#E5B83B] px-2.5 py-1 font-mono text-xs font-bold text-[#15141A] shadow-[2px_2px_0_#15141A] tabular-nums">
                  R{roundNumber}
                </span>
              </div>
              <div className="cuff-trim" aria-hidden="true" />
            </div>

            {/* Hero Final Audio (Reversed Again) Player */}
            <div className="cel-card space-y-3 p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-[#15141A]">
                  Final Reversed Audio
                </span>
                <span className="font-mono text-xs font-bold text-[#4E4742] tabular-nums">
                  {formatTime(mimicClip.durationSec)}
                </span>
              </div>

              <div className="cel-reel px-3.5 py-3">
                <WaveformBars
                  bars={mimicClip.reversedPeaks}
                  progress={
                    playingSlot === 'final-reversed'
                      ? progress
                      : playingSlot === 'before-after' && beforeAfterStage === 'second'
                        ? secondProgress
                        : 0
                  }
                  direction="reverse"
                  accentColor="#E5B83B"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  togglePlay('final-reversed', mimicClip.reversedBuffer, {
                    onStart: onIncrementFinalReplay,
                  })
                }
                className={`cel-btn flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-4 font-display text-base ${
                  playingSlot === 'final-reversed'
                    ? 'bg-[#E5B83B] text-[#15141A]'
                    : 'bg-[#1F6DB2] text-[#FAF6EC] hover:bg-[#247BC7]'
                }`}
              >
                {playingSlot === 'final-reversed' ? (
                  <>
                    <Square className="h-5 w-5 fill-current" />
                    Stop Final Audio
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-current" />
                    Play Reversed Again
                  </>
                )}
              </button>
            </div>

            {/* Reveal & Compare Original */}
            <div className="cel-card p-4">
              {!revealed ? (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="cel-btn-sm flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F3E7CC] px-4 py-3 text-sm font-extrabold text-[#15141A] hover:bg-[#EFE0BF]"
                >
                  <Eye className="h-4 w-4 stroke-[2.5]" />
                  Reveal Original Word &amp; Audio
                </button>
              ) : (
                <div className="space-y-3">
                  <div>
                    <span className="text-xs font-extrabold text-[#4E4742]">
                      {speaker.name}&apos;s original word
                    </span>
                    {secretWord.trim() ? (
                      <p className="mt-1 font-display text-2xl text-[#1F6DB2]">
                        &ldquo;{secretWord.trim()}&rdquo;
                      </p>
                    ) : (
                      <input
                        type="text"
                        value={secretWord}
                        onChange={(e) => onChangeSecretWord(e.target.value)}
                        placeholder="Add word label for Wrapped (optional)..."
                        maxLength={60}
                        className="mt-1.5 w-full rounded-xl border-2 border-[#15141A] bg-[#FFFDF7] px-3 py-2 text-sm font-bold text-[#15141A] placeholder:font-medium placeholder:text-[#7A7168]"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => togglePlay('original', originalClip.buffer)}
                      className={`cel-btn-sm inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-extrabold ${
                        playingSlot === 'original'
                          ? 'bg-[#C9352B] text-[#FAF6EC]'
                          : 'bg-[#F3E7CC] text-[#15141A]'
                      }`}
                    >
                      {playingSlot === 'original' ? (
                        <Square className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      Play Original
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        toggleBeforeAfter(originalClip.buffer, mimicClip.reversedBuffer)
                      }
                      className={`cel-btn-sm inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-extrabold ${
                        playingSlot === 'before-after'
                          ? 'bg-[#15141A] text-[#E5B83B]'
                          : 'bg-[#E5B83B] text-[#15141A]'
                      }`}
                    >
                      {playingSlot === 'before-after' ? (
                        <Square className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      {playingSlot === 'before-after' ? 'Stop' : 'Original → Final'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mark Right or Missed (Zero-friction buttons) */}
            <div className="space-y-2.5 pt-1">
              <p className="text-center text-sm font-extrabold text-[#15141A]">
                Did {guesser.name} get it right?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    stopAllPlayback()
                    onMarkVerdict(false)
                  }}
                  className="cel-btn flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#C9352B] px-4 py-4 font-display text-base text-[#FAF6EC] hover:bg-[#DA3E33]"
                >
                  <X className="h-5 w-5 stroke-[3]" />
                  <span>Missed (0)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopAllPlayback()
                    onMarkVerdict(true)
                  }}
                  className="cel-btn flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#2E7D3E] px-4 py-4 font-display text-base text-[#FAF6EC] hover:bg-[#359148]"
                >
                  <Check className="h-5 w-5 stroke-[3]" />
                  <span>Got It! (+1)</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            PHASE 5: ROUND COMPLETE SUMMARY + LIVE SCOREBOARD
           ============================================================ */}
        {phase === 'round-summary' && lastCompletedRound && (
          <>
            <div className="space-y-4">
              <div className="cel-card overflow-hidden text-center">
                <div
                  className={`px-5 py-5 ${
                    lastCompletedRound.correct
                      ? 'bg-[#2E7D3E] text-[#FAF6EC]'
                      : 'bg-[#C9352B] text-[#FAF6EC]'
                  }`}
                >
                  <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-full border-[2.5px] border-[#15141A] bg-[#FAF6EC] text-[#15141A] shadow-[2.5px_2.5px_0_#15141A]">
                    {lastCompletedRound.correct ? (
                      <Check className="h-6 w-6 stroke-[3] text-[#2E7D3E]" />
                    ) : (
                      <X className="h-6 w-6 stroke-[3] text-[#C9352B]" />
                    )}
                  </div>
                  <h1 className="cel-logo-shadow font-display text-2xl">
                    {lastCompletedRound.correct
                      ? `${guesser.name} Nailed It! +1`
                      : `${guesser.name} Got Stumped!`}
                  </h1>
                </div>
                <div className="cuff-trim" aria-hidden="true" />
                <div className="space-y-3 px-5 py-4">
                  {lastCompletedRound.secretWord && (
                    <p className="text-sm font-bold text-[#4E4742]">
                      Word:{' '}
                      <strong className="font-display text-base text-[#15141A]">
                        &ldquo;{lastCompletedRound.secretWord}&rdquo;
                      </strong>
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      toggleBeforeAfter(
                        lastCompletedRound.originalClip.buffer,
                        lastCompletedRound.mimicClip.reversedBuffer,
                      )
                    }
                    className="cel-btn-sm inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#E5B83B] px-4 py-2 text-xs font-extrabold text-[#15141A]"
                  >
                    {playingSlot === 'before-after' ? (
                      <Square className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                    {playingSlot === 'before-after'
                      ? 'Stop Replay'
                      : 'Replay Original → Final Audio'}
                  </button>
                </div>
              </div>

              {/* Updated Leaderboard */}
              <div className="cel-card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-display text-base text-[#15141A]">
                    <Trophy className="h-4 w-4 text-[#C9352B]" />
                    Standings
                  </h2>
                  <span className="font-mono text-xs font-bold text-[#4E4742] tabular-nums">
                    AFTER {rounds.length} {rounds.length === 1 ? 'ROUND' : 'ROUNDS'}
                  </span>
                </div>
                <ul className="space-y-2">
                  {sortedPlayers.map((p, idx) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border-2 border-[#15141A] bg-[#FFFDF7] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 font-mono text-xs font-bold text-[#4E4742] tabular-nums">
                          #{idx + 1}
                        </span>
                        <PlayerAvatar name={p.name} color={p.color} size="sm" />
                        <span className="text-sm font-extrabold text-[#15141A]">{p.name}</span>
                      </div>
                      <span className="rounded-md border-[1.5px] border-[#15141A] bg-[#E5B83B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#15141A] tabular-nums">
                        {p.score} {p.score === 1 ? 'PT' : 'PTS'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Next Round or End Game */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  stopAllPlayback()
                  onNextRound()
                }}
                className="cel-btn flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#2E7D3E] px-5 py-4 font-display text-base text-[#FAF6EC] hover:bg-[#359148]"
              >
                <span>
                  Next: {nextSpeaker.name} → {nextGuesser.name}
                </span>
                <ArrowRight className="h-5 w-5 stroke-[2.75]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  stopAllPlayback()
                  onEndGame()
                }}
                className="cel-btn flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#E5B83B] px-5 py-3.5 font-display text-base text-[#15141A] hover:bg-[#EFC756]"
              >
                <Flag className="h-4 w-4 stroke-[2.5]" />
                <span>End Game &amp; See Wrapped</span>
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
