import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Mic, Square } from 'lucide-react'
import {
  formatTime,
  startMicRecording,
  stopAllPlayback,
  type RecordingSession,
} from '../lib/audioEngine'
import type { AudioClip } from '../types/game'
import { WaveformBars } from './WaveformBars'

interface RecordButtonProps {
  onRecorded: (clip: AudioClip) => void
  maxDurationMs?: number
  idleLabel?: string
  recordingLabel?: string
  disabled?: boolean
}

const IDLE_BARS = Array.from({ length: 32 }, (_, i) => {
  const wave = Math.sin((i / 31) * Math.PI)
  return 0.16 + wave * 0.22
})

export function RecordButton({
  onRecorded,
  maxDurationMs = 12000,
  idleLabel = 'Tap to Record',
  recordingLabel = 'Tap to Stop',
  disabled = false,
}: RecordButtonProps) {
  const [isRecording, setIsRecording] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [liveLevels, setLiveLevels] = useState<number[]>(IDLE_BARS)
  const [error, setError] = useState<string | null>(null)

  const sessionRef = useRef<RecordingSession | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (sessionRef.current) {
        sessionRef.current.cancel()
        sessionRef.current = null
      }
    }
  }, [])

  const handleToggle = async () => {
    if (disabled || isProcessing) return
    setError(null)

    if (isRecording && sessionRef.current) {
      setIsRecording(false)
      setIsProcessing(true)
      const session = sessionRef.current
      sessionRef.current = null
      try {
        const clip = await session.stop()
        if (mountedRef.current) {
          setIsProcessing(false)
          setElapsedMs(0)
          setLiveLevels(IDLE_BARS)
          onRecorded(clip)
        }
      } catch (err) {
        if (mountedRef.current) {
          setIsProcessing(false)
          setElapsedMs(0)
          setLiveLevels(IDLE_BARS)
          const msg = err instanceof Error ? err.message : 'Recording failed.'
          if (msg !== 'CANCELLED') {
            setError(msg)
          }
        }
      }
      return
    }

    stopAllPlayback()
    try {
      const session = await startMicRecording({
        maxDurationMs,
        onElapsedMs: (ms) => {
          if (mountedRef.current) setElapsedMs(ms)
        },
        onLiveLevels: (levels) => {
          if (mountedRef.current) setLiveLevels(levels)
        },
        onAutoStop: (clip) => {
          sessionRef.current = null
          if (mountedRef.current) {
            setIsRecording(false)
            setIsProcessing(false)
            setElapsedMs(0)
            setLiveLevels(IDLE_BARS)
            onRecorded(clip)
          }
        },
        onError: (err) => {
          sessionRef.current = null
          if (mountedRef.current) {
            setIsRecording(false)
            setIsProcessing(false)
            setError(err.message)
          }
        },
      })
      if (!mountedRef.current) {
        session.cancel()
        return
      }
      sessionRef.current = session
      setIsRecording(true)
      setElapsedMs(0)
    } catch (err) {
      if (mountedRef.current) {
        const raw = err instanceof Error ? err.message : 'Microphone access failed.'
        const isDenied =
          raw.toLowerCase().includes('permission') ||
          raw.toLowerCase().includes('denied') ||
          raw.toLowerCase().includes('notallowed')
        setError(
          isDenied
            ? 'Microphone permission was denied. Allow mic access in your browser bar and tap Record again.'
            : raw,
        )
      }
    }
  }

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Deep navy Voice Reel monitor */}
      <div className="cel-reel w-full px-3.5 py-3">
        <div className="mb-2 flex items-center justify-between font-mono text-xs font-bold text-[#E5B83B] tabular-nums">
          <span className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full border border-[#15141A] ${
                isRecording ? 'bg-[#C9352B]' : 'bg-[#6F7FA8]'
              }`}
            />
            {isRecording ? 'ON AIR' : isProcessing ? 'FLIPPING REEL...' : 'VOICE REEL'}
          </span>
          <span>
            {formatTime(elapsedMs / 1000)} / {formatTime(maxDurationMs / 1000)}
          </span>
        </div>
        <WaveformBars
          bars={liveLevels}
          isLive={isRecording}
          accentColor="#C9352B"
          inactiveColor="#3E4C73"
          heightClass="h-12"
        />
      </div>

      {/* Oversized inked cartoon crimson record button */}
      <div className="relative flex flex-col items-center gap-2.5 pt-1">
        {isRecording && (
          <span
            className="animate-rec-pulse pointer-events-none absolute top-1 h-[84px] w-[84px] rounded-full bg-[#C9352B]"
            aria-hidden="true"
          />
        )}
        <button
          type="button"
          onClick={handleToggle}
          disabled={disabled || isProcessing}
          aria-label={isRecording ? recordingLabel : idleLabel}
          className="cel-btn relative z-10 flex h-[84px] w-[84px] cursor-pointer items-center justify-center rounded-full bg-[#C9352B] text-[#FAF6EC] hover:bg-[#D93D32] disabled:cursor-not-allowed"
        >
          {isRecording ? (
            <Square className="h-7 w-7 fill-current stroke-[#15141A] stroke-[1.5]" />
          ) : (
            <Mic className="h-8 w-8 stroke-[2.5]" />
          )}
        </button>
        <span className="text-sm font-extrabold text-[#15141A]">
          {isProcessing ? 'Flipping audio backwards...' : isRecording ? recordingLabel : idleLabel}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="flex w-full items-start gap-2.5 rounded-xl border-[2.5px] border-[#15141A] bg-[#FDE4E1] px-3.5 py-2.5 text-sm font-semibold text-[#8A1C15]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C9352B]" />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
