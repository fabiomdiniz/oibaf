import { getAudioContext, reverseAudioBuffer } from './audioEngine'
import type { CategoryId } from './categories'
import type { TurnPair } from './turnOrder'
import type { AudioClip, GamePhase, Player, RoundRecord } from '../types/game'

const DB_NAME = 'oibaf-current-game-v1'
const STORE_NAME = 'session'
const SESSION_KEY = 'active'

interface SerializedClip {
  id: string
  sampleRate: number
  numberOfChannels: number
  length: number
  /** 16-bit PCM per channel (compact & fast to restore without codec re-decoding) */
  pcmChannels: Int16Array[]
  peaks: number[]
  reversedPeaks: number[]
  durationSec: number
  createdAt: number
}

interface SerializedRound {
  id: string
  roundNumber: number
  speakerId: string
  guesserId: string
  secretWord: string
  originalClip: SerializedClip
  mimicClip: SerializedClip
  reversedReplays: number
  mimicRedos?: number
  finalReplays: number
  oneShotBonus?: boolean
  correct: boolean
  completedAt: number
}

export interface PersistedGameState {
  version: 1
  savedAt: number
  players: Player[]
  phase: GamePhase
  rounds: RoundRecord[]
  turnIndex: number
  turnQueue: TurnPair[]
  category: CategoryId
  customTheme: string
  overridePair: { speakerId: string; guesserId: string } | null
  secretWord: string
  originalClip: AudioClip | null
  mimicClip: AudioClip | null
  reversedReplays: number
  mimicRedos: number
  finalReplays: number
}

interface SerializedGameState {
  version: 1
  savedAt: number
  players: Player[]
  phase: GamePhase
  rounds: SerializedRound[]
  turnIndex: number
  turnQueue?: TurnPair[]
  category: CategoryId
  customTheme: string
  overridePair: { speakerId: string; guesserId: string } | null
  secretWord: string
  originalClip: SerializedClip | null
  mimicClip: SerializedClip | null
  reversedReplays: number
  mimicRedos?: number
  finalReplays: number
}

// Cache serialized clips in memory so saving after each keystroke/round doesn't re-encode old rounds
const serializedClipCache = new WeakMap<AudioClip, SerializedClip>()

function serializeClip(clip: AudioClip): SerializedClip {
  const cached = serializedClipCache.get(clip)
  if (cached) return cached

  const { buffer } = clip
  const numberOfChannels = Math.min(2, buffer.numberOfChannels)
  const length = buffer.length
  const pcmChannels: Int16Array[] = []

  for (let ch = 0; ch < numberOfChannels; ch++) {
    const f32 = buffer.getChannelData(ch)
    const i16 = new Int16Array(length)
    for (let i = 0; i < length; i++) {
      const s = Math.max(-1, Math.min(1, f32[i]))
      i16[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff)
    }
    pcmChannels.push(i16)
  }

  const out: SerializedClip = {
    id: clip.id,
    sampleRate: buffer.sampleRate,
    numberOfChannels,
    length,
    pcmChannels,
    peaks: clip.peaks,
    reversedPeaks: clip.reversedPeaks,
    durationSec: clip.durationSec,
    createdAt: clip.createdAt,
  }
  serializedClipCache.set(clip, out)
  return out
}

function deserializeClip(raw: SerializedClip): AudioClip {
  const ctx = getAudioContext()
  const buffer = ctx.createBuffer(raw.numberOfChannels, raw.length, raw.sampleRate)

  for (let ch = 0; ch < raw.numberOfChannels; ch++) {
    const i16 = raw.pcmChannels[ch]
    const dst = buffer.getChannelData(ch)
    for (let i = 0; i < raw.length; i++) {
      dst[i] = i16[i] / (i16[i] < 0 ? 0x8000 : 0x7fff)
    }
  }

  const reversedBuffer = reverseAudioBuffer(buffer)
  const clip: AudioClip = {
    id: raw.id,
    buffer,
    reversedBuffer,
    peaks: raw.peaks,
    reversedPeaks: raw.reversedPeaks,
    durationSec: raw.durationSec,
    createdAt: raw.createdAt,
  }
  serializedClipCache.set(clip, raw)
  return clip
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'))
  })
}

export async function saveCurrentGame(
  state: Omit<PersistedGameState, 'version' | 'savedAt'>,
): Promise<void> {
  try {
    const payload: SerializedGameState = {
      version: 1,
      savedAt: Date.now(),
      players: state.players,
      phase: state.phase,
      rounds: state.rounds.map((r) => ({
        id: r.id,
        roundNumber: r.roundNumber,
        speakerId: r.speakerId,
        guesserId: r.guesserId,
        secretWord: r.secretWord,
        originalClip: serializeClip(r.originalClip),
        mimicClip: serializeClip(r.mimicClip),
        reversedReplays: r.reversedReplays,
        mimicRedos: r.mimicRedos,
        finalReplays: r.finalReplays,
        oneShotBonus: r.oneShotBonus,
        correct: r.correct,
        completedAt: r.completedAt,
      })),
      turnIndex: state.turnIndex,
      turnQueue: state.turnQueue,
      category: state.category,
      customTheme: state.customTheme,
      overridePair: state.overridePair,
      secretWord: state.secretWord,
      originalClip: state.originalClip ? serializeClip(state.originalClip) : null,
      mimicClip: state.mimicClip ? serializeClip(state.mimicClip) : null,
      reversedReplays: state.reversedReplays,
      mimicRedos: state.mimicRedos,
      finalReplays: state.finalReplays,
    }

    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(payload, SESSION_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to persist session'))
      tx.onabort = () => reject(tx.error ?? new Error('Persist transaction aborted'))
    })
    db.close()
  } catch {
    // Gracefully ignore storage errors (e.g., Private Browsing quota restrictions)
  }
}

export async function loadCurrentGame(): Promise<PersistedGameState | null> {
  try {
    const db = await openDb()
    const raw = await new Promise<SerializedGameState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(SESSION_KEY)
      req.onsuccess = () => resolve(req.result as SerializedGameState | undefined)
      req.onerror = () => reject(req.error ?? new Error('Failed to read session'))
    })
    db.close()

    if (!raw || raw.version !== 1 || !Array.isArray(raw.players)) {
      return null
    }

    const validPhases: GamePhase[] = [
      'lobby',
      'record-original',
      'record-mimic',
      'guess-verdict',
      'wrapped',
    ]
    const safePhase: GamePhase = validPhases.includes(raw.phase) ? raw.phase : 'lobby'

    const restoredRounds: RoundRecord[] = (raw.rounds ?? []).map((r) => ({
      id: r.id,
      roundNumber: r.roundNumber,
      speakerId: r.speakerId,
      guesserId: r.guesserId,
      secretWord: r.secretWord,
      originalClip: deserializeClip(r.originalClip),
      mimicClip: deserializeClip(r.mimicClip),
      reversedReplays: r.reversedReplays,
      mimicRedos: typeof r.mimicRedos === 'number' ? r.mimicRedos : 0,
      finalReplays: r.finalReplays,
      oneShotBonus: Boolean(r.oneShotBonus),
      correct: r.correct,
      completedAt: r.completedAt,
    }))

    const restoredOrig = raw.originalClip ? deserializeClip(raw.originalClip) : null
    const restoredMimic = raw.mimicClip ? deserializeClip(raw.mimicClip) : null

    // Guard against inconsistent phase vs missing clips
    let finalPhase = safePhase
    if (finalPhase !== 'lobby' && raw.players.length < 2) {
      finalPhase = 'lobby'
    } else if (finalPhase === 'record-mimic' && !restoredOrig) {
      finalPhase = 'record-original'
    } else if (finalPhase === 'guess-verdict' && (!restoredOrig || !restoredMimic)) {
      finalPhase = restoredOrig ? 'record-mimic' : 'record-original'
    } else if (finalPhase === 'wrapped' && restoredRounds.length === 0) {
      finalPhase = 'lobby'
    }

    return {
      version: 1,
      savedAt: raw.savedAt,
      players: raw.players,
      phase: finalPhase,
      rounds: restoredRounds,
      turnIndex: typeof raw.turnIndex === 'number' ? raw.turnIndex : 0,
      turnQueue: Array.isArray(raw.turnQueue) ? raw.turnQueue : [],
      category: raw.category ?? 'br-celebrity',
      customTheme: typeof raw.customTheme === 'string' ? raw.customTheme : '',
      overridePair: raw.overridePair ?? null,
      secretWord: typeof raw.secretWord === 'string' ? raw.secretWord : '',
      originalClip: restoredOrig,
      mimicClip: restoredMimic,
      reversedReplays: typeof raw.reversedReplays === 'number' ? raw.reversedReplays : 0,
      mimicRedos: typeof raw.mimicRedos === 'number' ? raw.mimicRedos : 0,
      finalReplays: typeof raw.finalReplays === 'number' ? raw.finalReplays : 0,
    }
  } catch {
    return null
  }
}

export async function clearCurrentGame(): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(SESSION_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear session'))
    })
    db.close()
  } catch {
    // ignore
  }
}
