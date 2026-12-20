import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, Download, Mic, Pause, Play } from 'lucide-react';
import { formatTime } from '../lib/formatters.js';
import { formatBytes } from '../lib/webrtcTransfer.js';

const SPEED_OPTIONS = [1, 1.5, 2];
const PLAY_EVENT = 'huddle:voice-note-play';

// Subtle decorative waveform bar heights for visual voice-note motif
const WAVE_BARS = [
  32, 54, 72, 46, 86, 60, 40, 76, 92, 52, 68, 38, 82, 64, 48, 74, 56, 36, 66,
  84, 50, 42, 62, 34,
];

function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function getValidDuration(audio) {
  if (!audio) return 0;
  const d = audio.duration;
  return Number.isFinite(d) && d > 0 ? d : 0;
}

export default function VoiceMessagePlayer({
  src,
  name,
  size,
  timestamp,
  isOwn,
  verified,
  downloadable = false,
}) {
  const playerId = useId();
  const audioRef = useRef(null);
  const trackRef = useRef(null);
  const isScrubbingRef = useRef(false);
  const maxSeenTimeRef = useRef(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIndex, setSpeedIndex] = useState(0);
  const [hasError, setHasError] = useState(false);

  const playbackRate = SPEED_OPTIONS[speedIndex];
  const effectiveDuration =
    duration > 0 ? duration : maxSeenTimeRef.current > 0 ? maxSeenTimeRef.current : 0;
  const progress =
    duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  // Reset state when src changes
  useEffect(() => {
    maxSeenTimeRef.current = 0;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setHasError(false);
  }, [src]);

  // Pause this player if another voice note starts playing
  useEffect(() => {
    const handleOtherPlay = (e) => {
      if (e.detail !== playerId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener(PLAY_EVENT, handleOtherPlay);
    return () => window.removeEventListener(PLAY_EVENT, handleOtherPlay);
  }, [playerId]);

  // Keep playbackRate synced
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Pause on unmount
  useEffect(() => {
    const el = audioRef.current;
    return () => {
      if (el) {
        try {
          el.pause();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const syncDuration = useCallback((el) => {
    const valid = getValidDuration(el);
    if (valid > 0) {
      setDuration(valid);
    }
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !src || hasError) return;

    if (!audio.paused) {
      audio.pause();
      return;
    }

    try {
      audio.playbackRate = playbackRate;
      window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: playerId }));
      await audio.play();
    } catch {
      setIsPlaying(false);
    }
  };

  const cycleSpeed = () => {
    setSpeedIndex((prev) => (prev + 1) % SPEED_OPTIONS.length);
  };

  const seekToRatio = useCallback((ratio) => {
    const audio = audioRef.current;
    if (!audio) return;
    const valid = getValidDuration(audio) || duration;
    if (valid <= 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const targetTime = clamped * valid;
    audio.currentTime = targetTime;
    setCurrentTime(targetTime);
  }, [duration]);

  const computeRatioFromClientX = (clientX) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handleTrackPointerDown = (e) => {
    if (duration <= 0) return;
    e.preventDefault();
    isScrubbingRef.current = true;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
    seekToRatio(computeRatioFromClientX(e.clientX));
  };

  const handleTrackPointerMove = (e) => {
    if (!isScrubbingRef.current) return;
    seekToRatio(computeRatioFromClientX(e.clientX));
  };

  const handleTrackPointerUp = (e) => {
    if (!isScrubbingRef.current) return;
    isScrubbingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleTrackKeyDown = (e) => {
    const audio = audioRef.current;
    if (!audio || duration <= 0) return;
    const step = 2;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      seekToRatio((audio.currentTime + step) / duration);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      seekToRatio((audio.currentTime - step) / duration);
    } else if (e.key === 'Home') {
      e.preventDefault();
      seekToRatio(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      seekToRatio(1);
    }
  };

  const formattedTime = formatTime(timestamp);
  const formattedSize = Number.isFinite(size) && size > 0 ? formatBytes(size) : '';
  const speedLabel = `${playbackRate}x`;

  return (
    <div
      style={{ boxShadow: 'var(--shadow-card)' }}
      className={`w-full min-w-[210px] max-w-[min(80dvw,22rem)] rounded-2xl border px-3 py-2.5 space-y-2 ${
        isOwn
          ? 'bg-[var(--color-accent-subtle)] border-[var(--color-accent-border)] text-[var(--color-text-primary)]'
          : 'bg-[var(--color-elevated)] border-[var(--color-border)] text-[var(--color-text-primary)]'
      }`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(e) => {
          syncDuration(e.currentTarget);
          e.currentTarget.playbackRate = playbackRate;
        }}
        onDurationChange={(e) => syncDuration(e.currentTarget)}
        onTimeUpdate={(e) => {
          const ct = e.currentTarget.currentTime;
          if (Number.isFinite(ct) && ct >= 0) {
            if (ct > maxSeenTimeRef.current) {
              maxSeenTimeRef.current = ct;
            }
            if (!isScrubbingRef.current) {
              setCurrentTime(ct);
            }
          }
          syncDuration(e.currentTarget);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={(e) => {
          setIsPlaying(false);
          const valid = getValidDuration(e.currentTarget);
          if (valid > 0) {
            setDuration(valid);
          } else if (maxSeenTimeRef.current > 0) {
            setDuration(maxSeenTimeRef.current);
          }
          setCurrentTime(0);
          try {
            e.currentTarget.currentTime = 0;
          } catch {
            // Ignore
          }
        }}
        onError={() => {
          setIsPlaying(false);
          setHasError(true);
        }}
      />

      {/* Main inline player row */}
      <div className="flex items-center gap-2.5 min-w-0">
        {/* Circular Play / Pause button */}
        <button
          type="button"
          onClick={togglePlay}
          disabled={!src || hasError}
          aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
          className="shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] disabled:opacity-50 text-white transition-colors active:scale-95 cursor-pointer"
        >
          {isPlaying ? (
            <Pause size={17} strokeWidth={2.2} fill="currentColor" />
          ) : (
            <Play
              size={17}
              strokeWidth={2.2}
              fill="currentColor"
              className="translate-x-[1px]"
            />
          )}
        </button>

        {/* Waveform + scrubbable progress track + readout */}
        <div className="flex-1 min-w-0 space-y-1.5">
          {/* Interactive slider track with acoustic bars */}
          <div
            ref={trackRef}
            role="slider"
            tabIndex={duration > 0 ? 0 : -1}
            aria-label="Voice message playback progress"
            aria-valuemin={0}
            aria-valuemax={Math.round(effectiveDuration)}
            aria-valuenow={Math.round(currentTime)}
            aria-valuetext={
              effectiveDuration > 0
                ? `${formatDuration(currentTime)} of ${formatDuration(effectiveDuration)}`
                : formatDuration(currentTime)
            }
            onPointerDown={handleTrackPointerDown}
            onPointerMove={handleTrackPointerMove}
            onPointerUp={handleTrackPointerUp}
            onPointerCancel={handleTrackPointerUp}
            onKeyDown={handleTrackKeyDown}
            className={`relative flex h-6 items-center touch-none select-none ${
              duration > 0 ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            {/* Subtle waveform motif bars */}
            <div
              aria-hidden="true"
              className="flex w-full h-5 items-center justify-between gap-[2px]"
            >
              {WAVE_BARS.map((heightPct, idx) => {
                const barPos = (idx + 0.5) / WAVE_BARS.length;
                const filled = progress > 0 && barPos <= progress;
                return (
                  <span
                    key={idx}
                    style={{ height: `${heightPct}%` }}
                    className={`flex-1 max-w-[3px] rounded-full transition-colors ${
                      filled
                        ? 'bg-[var(--color-accent-solid)] dark:bg-[var(--color-accent)]'
                        : 'bg-[var(--color-border-strong)]/60 dark:bg-[var(--color-border-strong)]/70'
                    }`}
                  />
                );
              })}
            </div>

            {/* Thin progress rail + thumb dot */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--color-border)]/70"
            >
              <div
                className="h-full rounded-full bg-[var(--color-accent-solid)] dark:bg-[var(--color-accent)]"
                style={{ width: `${progress * 100}%` }}
              />
              {duration > 0 && (
                <span
                  style={{ left: `${progress * 100}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full bg-[var(--color-accent-solid)] dark:bg-[var(--color-accent)] ring-2 ring-[var(--color-bg)] shadow-xs"
                />
              )}
            </div>
          </div>

          {/* Readout + speed pill */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="font-mono tabular-nums text-[11px] leading-none text-[var(--color-text-muted)]">
              {hasError ? (
                <span className="text-[#DF2616] dark:text-[#F87171]">
                  Playback error
                </span>
              ) : effectiveDuration > 0 ? (
                `${formatDuration(currentTime)} / ${formatDuration(effectiveDuration)}`
              ) : (
                formatDuration(currentTime)
              )}
            </span>

            <button
              type="button"
              onClick={cycleSpeed}
              aria-label={`Playback speed ${speedLabel}. Click to change.`}
              title="Change playback speed"
              className="shrink-0 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-accent-border)] px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-[var(--color-text-body)] transition-colors cursor-pointer"
            >
              {speedLabel}
            </button>
          </div>
        </div>
      </div>

      {/* Subtle footer metadata */}
      <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-[var(--color-text-muted)] min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Mic
            size={11}
            strokeWidth={2}
            aria-hidden="true"
            className="shrink-0 text-[var(--color-accent-solid)] dark:text-[var(--color-accent)]"
          />
          <span className="truncate font-medium text-[var(--color-text-body)]">
            Voice note
          </span>
          {formattedSize && (
            <span className="font-mono tabular-nums shrink-0 opacity-85">
              · {formattedSize}
            </span>
          )}
          {verified && (
            <span
              title="SHA-256 verified"
              className="inline-flex items-center text-[var(--color-accent-on-subtle)] shrink-0"
            >
              <CheckCircle2 size={11} strokeWidth={2} />
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {formattedTime && (
            <time
              dateTime={new Date(timestamp).toISOString()}
              className="font-mono tabular-nums"
            >
              {formattedTime}
            </time>
          )}
          {downloadable && src && (
            <a
              href={src}
              download={name || 'voice-note'}
              aria-label={`Download ${name || 'voice note'}`}
              title="Download voice note"
              className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-body)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] transition-colors"
            >
              <Download size={12} strokeWidth={1.85} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
