import { useState, type FormEvent } from 'react'
import { ArrowRight, Plus, Rewind, Users, X } from 'lucide-react'
import type { Player } from '../types/game'
import { PlayerAvatar } from './PlayerAvatar'

interface LobbyScreenProps {
  players: Player[]
  onAddPlayer: (name: string) => void
  onRemovePlayer: (id: string) => void
  onStartGame: () => void
}

export function LobbyScreen({
  players,
  onAddPlayer,
  onRemovePlayer,
  onStartGame,
}: LobbyScreenProps) {
  const [nameInput, setNameInput] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = nameInput.trim()
    if (!trimmed) return
    if (players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('That player is already on the cast list.')
      return
    }
    if (players.length >= 12) {
      setError('Maximum 12 players per game.')
      return
    }
    onAddPlayer(trimmed)
    setNameInput('')
    setError(null)
  }

  const canStart = players.length >= 2

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-start px-4 py-5 sm:justify-center sm:px-6 sm:py-10">
      <div className="space-y-4">
        {/* Vintage Cartoon Crest + Captain Cobalt Feature Banner */}
        <header className="cel-banner overflow-hidden">
          <div className="px-5 pt-5 pb-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-[2.5px] border-[#15141A] bg-[#E5B83B] text-[#15141A] shadow-[2.5px_2.5px_0_#15141A]">
                  <Rewind className="h-6 w-6 stroke-[2.5]" />
                </span>
                <h1 className="cel-logo-shadow font-display text-4xl leading-none text-[#FAF6EC] sm:text-5xl">
                  OIBAF
                </h1>
              </div>
              <span className="rounded-lg border-2 border-[#15141A] bg-[#FAF6EC] px-2.5 py-1 font-mono text-xs font-bold text-[#15141A] shadow-[2px_2px_0_#15141A]">
                PASS &amp; PLAY
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed font-semibold text-[#EAF4FF] sm:text-base">
              Record a word, flip it backwards, and pass the phone. Mimic the gibberish, reverse
              it again, and guess the original!
            </p>
          </div>
          <div className="cuff-trim" aria-hidden="true" />
          {/* Unified 4-beat reel sequence bar */}
          <ol
            aria-label="How Oibaf works"
            className="grid grid-cols-4 divide-x-2 divide-[#15141A] border-t-2 border-[#15141A] bg-[#1A2238] text-center font-mono text-[11px] font-bold text-[#FAF6EC]"
          >
            <li className="px-1.5 py-2">
              <span className="block text-[#FF7D73]">01</span>
              Record
            </li>
            <li className="px-1.5 py-2">
              <span className="block text-[#E5B83B]">02</span>
              Flip
            </li>
            <li className="px-1.5 py-2">
              <span className="block text-[#7CC4FF]">03</span>
              Mimic
            </li>
            <li className="px-1.5 py-2">
              <span className="block text-[#7EE893]">04</span>
              Guess
            </li>
          </ol>
        </header>

        {/* White-Glove Cast / Players Card */}
        <section className="cel-card p-4 sm:p-5">
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-lg text-[#15141A]">
              <Users className="h-5 w-5 text-[#1F6DB2] stroke-[2.5]" />
              Who&apos;s Playing?
            </h2>
            <span className="rounded-lg border-2 border-[#15141A] bg-[#E5B83B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#15141A] tabular-nums">
              {players.length} {players.length === 1 ? 'PLAYER' : 'PLAYERS'}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <label htmlFor="player-name-input" className="sr-only">
              Player name
            </label>
            <input
              id="player-name-input"
              type="text"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value)
                if (error) setError(null)
              }}
              placeholder="Enter player name..."
              maxLength={22}
              autoComplete="off"
              className="min-w-0 flex-1 rounded-xl border-[2.5px] border-[#15141A] bg-[#FFFDF7] px-3.5 py-3 text-base font-bold text-[#15141A] placeholder:font-medium placeholder:text-[#6B6259] focus:border-[#1F6DB2] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!nameInput.trim()}
              className="cel-btn-sm inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#E5B83B] px-4 py-3 text-sm font-extrabold text-[#15141A] hover:bg-[#EFC756] disabled:cursor-not-allowed disabled:bg-[#E5D7B9] disabled:text-[#4E4742]"
            >
              <Plus className="h-4 w-4 stroke-[2.75]" />
              Add
            </button>
          </form>

          {error && <p className="mt-2 text-xs font-bold text-[#C9352B]">{error}</p>}

          {players.length > 0 ? (
            <ul className="mt-4 flex flex-wrap gap-2">
              {players.map((player) => (
                <li
                  key={player.id}
                  className="flex items-center gap-2 rounded-full border-[2.5px] border-[#15141A] bg-[#FFFDF7] py-1 pr-2 pl-1 shadow-[2px_2px_0_#15141A]"
                >
                  <PlayerAvatar name={player.name} color={player.color} size="xs" />
                  <span className="text-sm font-extrabold text-[#15141A]">{player.name}</span>
                  <button
                    type="button"
                    onClick={() => onRemovePlayer(player.id)}
                    aria-label={`Remove ${player.name}`}
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#4E4742] transition-colors hover:bg-[#F3E7CC] hover:text-[#C9352B]"
                  >
                    <X className="h-3.5 w-3.5 stroke-[2.75]" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl border-2 border-dashed border-[#A69578] bg-[#F3E7CC]/60 px-4 py-3.5 text-center text-sm font-bold text-[#3F3832]">
              Add at least 2 players above to start passing the phone.
            </p>
          )}
        </section>

        {/* Launch Button anchored tightly below roster */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onStartGame}
            disabled={!canStart}
            className="cel-btn flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#2E7D3E] px-6 py-4 font-display text-lg text-[#FAF6EC] hover:bg-[#359148] disabled:cursor-not-allowed disabled:bg-[#DFD0B1] disabled:text-[#3F3832]"
          >
            <span>{canStart ? 'Start Game' : `Add ${2 - players.length} More to Start`}</span>
            <ArrowRight className="h-5 w-5 stroke-[2.75]" />
          </button>
          <p className="text-center text-xs font-bold text-[#4E4742]">
            All audio stays privately on your device — turn volume up!
          </p>
        </div>
      </div>
    </main>
  )
}
