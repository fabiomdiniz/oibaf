import { useState, type FormEvent } from 'react'
import { Play, Plus, Trash2, X } from 'lucide-react'
import { PROMPT_CATEGORIES, type CategoryId } from '../lib/categories'
import { unlockAudioForBluetooth } from '../lib/audioEngine'
import { playMechClick } from '../lib/mechSfx'
import type { Player } from '../types/game'
import { PlayerAvatar } from './PlayerAvatar'
import { WalkmanDeck3D, type WalkmanActionEvent } from './WalkmanDeck3D'

interface LobbyScreenProps {
  players: Player[]
  category: CategoryId
  customTheme: string
  onSelectCategory: (category: CategoryId) => void
  onChangeCustomTheme: (theme: string) => void
  onAddPlayer: (name: string) => void
  onRemovePlayer: (id: string) => void
  onClearPlayers: () => void
  onStartGame: () => void
}

export function LobbyScreen({
  players,
  category,
  customTheme,
  onSelectCategory,
  onChangeCustomTheme,
  onAddPlayer,
  onRemovePlayer,
  onClearPlayers,
  onStartGame,
}: LobbyScreenProps) {
  const [nameInput, setNameInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [actionEvent, setActionEvent] = useState<WalkmanActionEvent>(null)
  const [actionNonce, setActionNonce] = useState(0)

  const triggerWalkman = (ev: WalkmanActionEvent) => {
    setActionEvent(ev)
    setActionNonce((n) => n + 1)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = nameInput.trim()
    if (!trimmed) return
    if (players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('Already added.')
      return
    }
    if (players.length >= 12) {
      setError('Max 12 players.')
      return
    }
    playMechClick('press')
    onAddPlayer(trimmed)
    triggerWalkman('hotline')
    setNameInput('')
    setError(null)
  }

  const canStart = players.length >= 2
  const activeCategory = PROMPT_CATEGORIES.find((c) => c.id === category) ?? PROMPT_CATEGORIES[0]
  const activeCategorySubtitle =
    category === 'custom' ? customTheme.trim() || 'Custom AI' : activeCategory.shortLabel

  return (
    <main className="mx-auto flex h-dvh w-full max-w-[1440px] flex-col p-1.5 sm:p-3 lg:p-4">
      <div className="walkman-shell animate-deck-in relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] p-2.5 sm:rounded-[24px] sm:p-4 lg:p-5">
        <span className="screw-head absolute top-2.5 left-2.5" aria-hidden="true" />
        <span className="screw-head absolute top-2.5 right-2.5" aria-hidden="true" />
        <span className="screw-head absolute bottom-2.5 left-2.5" aria-hidden="true" />
        <span className="screw-head absolute right-2.5 bottom-2.5" aria-hidden="true" />

        {/* Full-Height Responsive Stage: Compact Walkman (~50% smaller) + Large Controls */}
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 sm:gap-3 lg:grid lg:grid-cols-12 lg:gap-5">
          {/* Left / Top: Compact Interactive 3D Walkman */}
          <div className="h-[23dvh] min-h-[126px] max-h-[185px] shrink-0 sm:h-[26dvh] sm:max-h-[220px] lg:col-span-5 lg:flex lg:h-full lg:max-h-none lg:min-h-0 lg:flex-col">
            <WalkmanDeck3D
              transport="idle"
              side="A"
              progress={0.3}
              sideATitle={players.length > 0 ? players.map((p) => p.name).join(' & ') : 'Oibaf K7'}
              sideASubtitle={activeCategorySubtitle}
              sideAAccent="#1F4E8C"
              sideBTitle="Oibaf • Side B"
              sideBSubtitle={activeCategorySubtitle}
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

          {/* Right / Bottom: Spacious J-Card Roster + Category + Giant PLAY Key */}
          <div className="flex min-h-0 flex-1 flex-col justify-between gap-2.5 sm:gap-3.5 lg:col-span-7 lg:gap-4">
            <section className="jcard-paper flex min-h-0 flex-1 flex-col justify-between gap-3 rounded-xl p-3.5 sm:p-5 lg:p-6">
              <div className="flex min-h-0 flex-1 flex-col gap-2.5 sm:gap-3.5">
                <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#1C2B4B] pb-1.5">
                  <h2 className="font-display text-base font-bold tracking-wider text-[#1C2B4B] uppercase sm:text-xl">
                    PLAYERS
                  </h2>
                  <div className="flex items-center gap-2">
                    {players.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          playMechClick('stop')
                          onClearPlayers()
                          triggerWalkman('eject-swap')
                          setError(null)
                        }}
                        aria-label="Remove all players"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#FEE2E2] px-2.5 py-1 font-mono text-xs font-bold text-[#B91C1C] transition-colors hover:bg-[#FECACA] sm:text-sm"
                      >
                        <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        CLEAR
                      </button>
                    )}
                    <span className="rounded-md bg-[#1C2B4B] px-2.5 py-1 font-mono text-xs font-bold text-[#F6F1E3] tabular-nums sm:text-sm">
                      {players.length} / 12
                    </span>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="flex shrink-0 gap-2">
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
                    placeholder="Add player..."
                    maxLength={22}
                    autoComplete="off"
                    className="min-w-0 flex-1 rounded-xl border-2 border-[#1C2B4B] bg-[#FFFDF8] px-3.5 py-2.5 text-lg font-semibold text-[#162032] placeholder:text-[#6B7280] focus:border-[#F25C22] focus:outline-none sm:py-3 sm:text-xl"
                  />
                  <button
                    type="submit"
                    disabled={!nameInput.trim()}
                    className="piano-key inline-flex shrink-0 cursor-pointer items-center gap-1.5 bg-[#1F4E8C] px-4 py-2.5 font-display text-base font-bold text-[#FAF7F0] uppercase sm:px-6 sm:text-lg"
                  >
                    <Plus className="h-5 w-5 stroke-[2.75]" />
                    Add
                  </button>
                </form>

                {error && <p className="shrink-0 text-sm font-bold text-[#C92A2A] sm:text-base">{error}</p>}

                {players.length > 0 && (
                  <ul className="flex min-h-0 flex-1 flex-wrap content-start gap-2 overflow-y-auto pr-0.5">
                    {players.map((player, idx) => (
                      <li
                        key={player.id}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#1C2B4B]/40 bg-[#FFFDF8] py-1.5 pr-2 pl-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.08)] sm:py-2 sm:pr-2.5 sm:pl-3"
                      >
                        <span className="font-mono text-xs font-bold text-[#64748B] tabular-nums sm:text-sm">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <PlayerAvatar name={player.name} color={player.color} size="sm" />
                        <span className="font-hand text-3xl leading-none font-bold text-[#162442] sm:text-4xl">
                          {player.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playMechClick('stop')
                            onRemovePlayer(player.id)
                          }}
                          aria-label={`Remove ${player.name}`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#DC2626]"
                        >
                          <X className="h-4 w-4 sm:h-5 sm:w-5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="shrink-0 border-t-2 border-[#1C2B4B]/25 pt-2.5 sm:pt-3.5">
                <label
                  htmlFor="lobby-category-select"
                  className="mb-1.5 block font-display text-base font-bold tracking-wider text-[#1C2B4B] uppercase sm:text-lg"
                >
                  IDEA CATEGORY
                </label>
                <select
                  id="lobby-category-select"
                  value={category}
                  onChange={(e) => {
                    playMechClick('press')
                    onSelectCategory(e.target.value as CategoryId)
                    triggerWalkman('eject-swap')
                  }}
                  className="w-full cursor-pointer rounded-xl border-2 border-[#1C2B4B] bg-[#FFFDF8] px-3.5 py-2.5 text-lg font-semibold text-[#162032] focus:border-[#F25C22] focus:outline-none sm:py-3 sm:text-xl"
                >
                  {PROMPT_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>

                {category === 'custom' && (
                  <div className="mt-2">
                    <label htmlFor="lobby-custom-theme" className="sr-only">
                      Custom category theme
                    </label>
                    <input
                      id="lobby-custom-theme"
                      type="text"
                      value={customTheme}
                      onChange={(e) => onChangeCustomTheme(e.target.value)}
                      placeholder="Enter theme (e.g. 90s cartoons, Anime)..."
                      maxLength={80}
                      autoComplete="off"
                      className="w-full rounded-xl border-2 border-[#F25C22] bg-[#FFFDF8] px-3.5 py-2.5 text-lg font-semibold text-[#162032] placeholder:text-[#6B7280] focus:outline-none sm:py-3"
                    />
                  </div>
                )}
              </div>
            </section>

            <button
              type="button"
              onClick={() => {
                unlockAudioForBluetooth()
                playMechClick('eject')
                onStartGame()
              }}
              disabled={!canStart}
              className="piano-key flex w-full shrink-0 cursor-pointer items-center justify-center gap-3 bg-[#F25C22] px-6 py-4 font-display text-2xl font-bold tracking-wider text-white uppercase disabled:bg-[#475569] disabled:text-[#CBD5E1] sm:py-5 sm:text-3xl"
            >
              <Play className="h-7 w-7 fill-current sm:h-8 sm:w-8" />
              <span>{canStart ? 'PLAY' : `ADD ${2 - players.length} MORE`}</span>
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
