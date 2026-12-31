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

        {/* Full-Height Responsive Stage: Flex-Column on Mobile (Zero Scroll), 2-Column Studio Deck on Desktop */}
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 lg:grid lg:grid-cols-12 lg:gap-5">
          {/* Left Column: Full Interactive 3D Walkman fills all available height */}
          <div className="flex min-h-[145px] flex-1 flex-col lg:col-span-7 lg:min-h-0">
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
              heightClass="h-full min-h-[145px] flex-1"
            />
          </div>

          {/* Right Column: J-Card Roster + Category + Start Key */}
          <div className="flex shrink-0 flex-col justify-between gap-2.5 lg:col-span-5 lg:min-h-0 lg:gap-4">
            <section className="jcard-paper flex flex-col justify-between gap-2.5 rounded-xl p-3 sm:gap-3.5 sm:p-4 lg:flex-1 lg:p-5">
              <div className="space-y-2 sm:space-y-3">
                <div className="flex items-center justify-between gap-2 border-b-2 border-[#1C2B4B] pb-1">
                  <h2 className="font-display text-sm font-bold tracking-wider text-[#1C2B4B] uppercase sm:text-base">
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
                        className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#FEE2E2] px-2 py-0.5 font-mono text-xs font-bold text-[#B91C1C] transition-colors hover:bg-[#FECACA] sm:text-sm"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        CLEAR
                      </button>
                    )}
                    <span className="rounded bg-[#1C2B4B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#F6F1E3] tabular-nums sm:text-sm">
                      {players.length} / 12
                    </span>
                  </div>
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
                    placeholder="Add player..."
                    maxLength={22}
                    autoComplete="off"
                    className="min-w-0 flex-1 rounded-lg border-[1.5px] border-[#1C2B4B] bg-[#FFFDF8] px-3 py-2 text-base font-semibold text-[#162032] placeholder:text-[#6B7280] focus:border-[#F25C22] focus:outline-none sm:py-2.5 sm:text-lg"
                  />
                  <button
                    type="submit"
                    disabled={!nameInput.trim()}
                    className="piano-key inline-flex shrink-0 cursor-pointer items-center gap-1 bg-[#1F4E8C] px-4 py-2 font-display text-sm font-bold text-[#FAF7F0] uppercase sm:px-5 sm:text-base"
                  >
                    <Plus className="h-4 w-4 stroke-[2.75]" />
                    Add
                  </button>
                </form>

                {error && <p className="text-sm font-bold text-[#C92A2A]">{error}</p>}

                {players.length > 0 && (
                  <ul className="flex max-h-[96px] flex-wrap gap-1.5 overflow-y-auto pr-0.5 sm:max-h-[150px] lg:max-h-none">
                    {players.map((player, idx) => (
                      <li
                        key={player.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C2B4B]/40 bg-[#FFFDF8] py-1 pr-1.5 pl-2 shadow-[0_1px_2px_rgba(0,0,0,0.08)] sm:py-1.5 sm:pr-2 sm:pl-2.5"
                      >
                        <span className="font-mono text-xs font-bold text-[#64748B] tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <PlayerAvatar name={player.name} color={player.color} size="xs" />
                        <span className="font-hand text-2xl leading-none font-bold text-[#162442] sm:text-3xl">
                          {player.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playMechClick('stop')
                            onRemovePlayer(player.id)
                          }}
                          aria-label={`Remove ${player.name}`}
                          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#DC2626]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-[#1C2B4B]/25 pt-2.5 sm:pt-3">
                <label
                  htmlFor="lobby-category-select"
                  className="mb-1.5 block font-display text-sm font-bold tracking-wider text-[#1C2B4B] uppercase sm:text-base"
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
                  className="w-full cursor-pointer rounded-lg border-[1.5px] border-[#1C2B4B] bg-[#FFFDF8] px-3 py-2 text-base font-semibold text-[#162032] focus:border-[#F25C22] focus:outline-none sm:py-2.5 sm:text-lg"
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
                      className="w-full rounded-lg border-[1.5px] border-[#F25C22] bg-[#FFFDF8] px-3 py-2 text-base font-semibold text-[#162032] placeholder:text-[#6B7280] focus:outline-none sm:py-2.5"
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
              className="piano-key flex w-full shrink-0 cursor-pointer items-center justify-center gap-2.5 bg-[#F25C22] px-5 py-3.5 font-display text-xl font-bold tracking-wider text-white uppercase disabled:bg-[#475569] disabled:text-[#CBD5E1] sm:py-4 sm:text-2xl"
            >
              <Play className="h-6 w-6 fill-current" />
              <span>{canStart ? 'PLAY' : `ADD ${2 - players.length} MORE`}</span>
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
