import { useCallback, useEffect, useRef, useState } from 'react';
import { SendHorizontal, Trash2 } from 'lucide-react';

const MAX_DURATION_SEC = 60;
const BAR_COUNT = 22;

const MIME_CANDIDATES = [
  { mime: 'audio/webm;codecs=opus', baseMime: 'audio/webm', ext: 'webm' },
  { mime: 'audio/webm', baseMime: 'audio/webm', ext: 'webm' },
  { mime: 'audio/mp4', baseMime: 'audio/mp4', ext: 'm4a' },
  { mime: 'audio/ogg;codecs=opus', baseMime: 'audio/ogg', ext: 'ogg' },
  { mime: 'audio/ogg', baseMime: 'audio/ogg', ext: 'ogg' },
];

function pickSupportedMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  if (typeof MediaRecorder.isTypeSupported !== 'function') {
    return MIME_CANDIDATES[0];
  }
  for (const candidate of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mime)) {
        return candidate;
      }
    } catch {
      // Try next candidate
    }
  }
  return { mime: '', baseMime: 'audio/webm', ext: 'webm' };
}

function getBaseMimeAndExt(rawType, fallback) {
  const clean = (rawType || fallback?.baseMime || 'audio/webm')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (clean === 'audio/mp4' || clean === 'audio/x-m4a' || clean === 'audio/aac') {
    return { baseMime: 'audio/mp4', ext: 'm4a' };
  }
  if (clean === 'audio/ogg') {
    return { baseMime: 'audio/ogg', ext: 'ogg' };
  }
  return { baseMime: 'audio/webm', ext: 'webm' };
}

function formatTimer(seconds) {
  const safe = Math.max(0, Math.min(MAX_DURATION_SEC, Math.floor(seconds)));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export default function VoiceRecorderBar({ onSendVoiceNote, onCancel, onError }) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [status, setStatus] = useState('starting'); // 'starting' | 'recording' | 'ready' | 'sending'

  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(null);
  const timerRef = useRef(null);
  const startedAtRef = useRef(0);
  const chunksRef = useRef([]);
  const mimeInfoRef = useRef(MIME_CANDIDATES[0]);
  const readyBlobRef = useRef(null);
  const shouldSendOnStopRef = useRef(false);
  const isCancellingRef = useRef(false);
  const barRefs = useRef([]);
  const onSendRef = useRef(onSendVoiceNote);
  const onCancelRef = useRef(onCancel);
  const onErrorRef = useRef(onError);

  onSendRef.current = onSendVoiceNote;
  onCancelRef.current = onCancel;
  onErrorRef.current = onError;

  const stopWaveform = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const releaseHardware = useCallback(() => {
    stopWaveform();
    stopTimer();

    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    analyserRef.current = null;
    if (ctx) {
      ctx.close?.().catch(() => {});
    }

    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
    }
  }, [stopTimer, stopWaveform]);

  const finalizeAndSend = useCallback((blob) => {
    if (!blob || blob.size === 0) {
      onErrorRef.current?.('Voice note was too short. Try recording again.');
      onCancelRef.current?.();
      return;
    }
    const { baseMime, ext } = getBaseMimeAndExt(blob.type, mimeInfoRef.current);
    const file = new File([blob], `voice-note-${Date.now()}.${ext}`, {
      type: baseMime,
    });
    onSendRef.current?.(file);
  }, []);

  useEffect(() => {
    let unmounted = false;
    isCancellingRef.current = false;
    shouldSendOnStopRef.current = false;

    const startWaveformLoop = (analyser) => {
      const freqData = analyser
        ? new Uint8Array(analyser.frequencyBinCount)
        : null;
      const startTime = performance.now();

      const tick = (now) => {
        if (unmounted) return;
        const bars = barRefs.current;

        if (analyser && freqData) {
          analyser.getByteFrequencyData(freqData);
          const usableBins = Math.max(1, Math.floor(freqData.length * 0.75));
          for (let i = 0; i < BAR_COUNT; i += 1) {
            const el = bars[i];
            if (!el) continue;
            // Symmetrical-ish center emphasis with real mic energy
            const distFromCenter = Math.abs(i - (BAR_COUNT - 1) / 2);
            const binIdx = Math.min(
              usableBins - 1,
              Math.floor((distFromCenter / (BAR_COUNT / 2)) * usableBins)
            );
            const raw = freqData[binIdx] / 255;
            const shaped = Math.pow(raw, 0.75);
            const pct = Math.max(16, Math.min(100, Math.round(16 + shaped * 84)));
            el.style.height = `${pct}%`;
          }
        } else {
          // Fallback animated pulse when AudioContext is unavailable
          const t = (now - startTime) / 1000;
          for (let i = 0; i < BAR_COUNT; i += 1) {
            const el = bars[i];
            if (!el) continue;
            const wave =
              0.5 +
              0.3 * Math.sin(t * 5.2 + i * 0.55) +
              0.2 * Math.cos(t * 3.1 - i * 0.35);
            const pct = Math.max(18, Math.min(92, Math.round(wave * 88)));
            el.style.height = `${pct}%`;
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    const startRecording = async () => {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        if (!unmounted) {
          onErrorRef.current?.(
            'Voice recording is not supported in this browser.'
          );
          onCancelRef.current?.();
        }
        return;
      }

      const selected = pickSupportedMime();
      if (!selected) {
        if (!unmounted) {
          onErrorRef.current?.(
            'No supported audio recording format found.'
          );
          onCancelRef.current?.();
        }
        return;
      }
      mimeInfoRef.current = selected;

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        if (unmounted) return;
        let msg = 'Could not access microphone.';
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          msg = 'Microphone permission was denied. Allow mic access to record voice notes.';
        } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
          msg = 'No microphone was found on this device.';
        } else if (err?.name === 'NotReadableError') {
          msg = 'Microphone is currently in use by another app.';
        }
        onErrorRef.current?.(msg);
        onCancelRef.current?.();
        return;
      }

      if (unmounted) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // Ignore
          }
        });
        return;
      }

      streamRef.current = stream;

      // Best-effort Web Audio analyser for live bars
      let analyser = null;
      try {
        const AudioContextCtor =
          window.AudioContext || window.webkitAudioContext;
        if (AudioContextCtor) {
          const ctx = new AudioContextCtor();
          audioCtxRef.current = ctx;
          if (ctx.state === 'suspended') {
            ctx.resume?.().catch(() => {});
          }
          const source = ctx.createMediaStreamSource(stream);
          analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.72;
          source.connect(analyser);
          analyserRef.current = analyser;
        }
      } catch {
        analyser = null;
      }

      let recorder;
      try {
        const options = selected.mime ? { mimeType: selected.mime } : undefined;
        recorder = new MediaRecorder(stream, options);
      } catch {
        try {
          recorder = new MediaRecorder(stream);
        } catch {
          releaseHardware();
          if (!unmounted) {
            onErrorRef.current?.('Unable to start voice recording.');
            onCancelRef.current?.();
          }
          return;
        }
      }

      recorderRef.current = recorder;
      chunksRef.current = [];
      readyBlobRef.current = null;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const chunks = chunksRef.current;
        chunksRef.current = [];
        const rawMime = recorder.mimeType || selected.baseMime || 'audio/webm';
        const { baseMime } = getBaseMimeAndExt(rawMime, selected);
        const blob = chunks.length > 0 ? new Blob(chunks, { type: baseMime }) : null;
        recorderRef.current = null;
        releaseHardware();

        if (unmounted || isCancellingRef.current) return;

        if (shouldSendOnStopRef.current) {
          shouldSendOnStopRef.current = false;
          finalizeAndSend(blob);
          return;
        }

        // Held ready at 1:00 max limit
        if (!blob || blob.size === 0) {
          onErrorRef.current?.('Recording ended with no audio captured.');
          onCancelRef.current?.();
          return;
        }
        readyBlobRef.current = blob;
        setStatus('ready');
      };

      recorder.onerror = () => {
        releaseHardware();
        if (!unmounted && !isCancellingRef.current) {
          onErrorRef.current?.('An error occurred while recording audio.');
          onCancelRef.current?.();
        }
      };

      try {
        recorder.start(250);
      } catch {
        releaseHardware();
        if (!unmounted) {
          onErrorRef.current?.('Unable to start voice recording.');
          onCancelRef.current?.();
        }
        return;
      }

      startedAtRef.current = Date.now();
      setStatus('recording');
      startWaveformLoop(analyser);

      timerRef.current = setInterval(() => {
        const sec = (Date.now() - startedAtRef.current) / 1000;
        if (sec >= MAX_DURATION_SEC) {
          setElapsedSec(MAX_DURATION_SEC);
          stopTimer();
          stopWaveform();
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            try {
              recorderRef.current.stop();
            } catch {
              releaseHardware();
            }
          }
          return;
        }
        setElapsedSec(sec);
      }, 200);
    };

    startRecording();

    return () => {
      unmounted = true;
      isCancellingRef.current = true;
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
      }
      chunksRef.current = [];
      readyBlobRef.current = null;
      releaseHardware();
    };
  }, [finalizeAndSend, releaseHardware, stopTimer, stopWaveform]);

  const handleCancel = () => {
    isCancellingRef.current = true;
    readyBlobRef.current = null;
    chunksRef.current = [];
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore
      }
    }
    releaseHardware();
    onCancelRef.current?.();
  };

  const handleSend = () => {
    if (status === 'sending' || status === 'starting') return;

    if (status === 'ready' && readyBlobRef.current) {
      const blob = readyBlobRef.current;
      readyBlobRef.current = null;
      setStatus('sending');
      finalizeAndSend(blob);
      return;
    }

    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      shouldSendOnStopRef.current = true;
      setStatus('sending');
      stopTimer();
      stopWaveform();
      try {
        recorder.stop();
      } catch {
        releaseHardware();
        onErrorRef.current?.('Could not finish voice recording.');
        onCancelRef.current?.();
      }
    }
  };

  const isLimitReached = status === 'ready';

  return (
    <div
      role="region"
      aria-label="Voice note recorder"
      className="flex items-center gap-2 sm:gap-2.5 w-full min-w-0 rounded-2xl border border-[var(--color-accent-border)] bg-[var(--color-elevated)] px-2.5 sm:px-3 py-1.5 min-h-[48px]"
      style={{ boxShadow: 'var(--shadow-composer)' }}
    >
      {/* Recording status dot & monospace timer */}
      <div className="flex items-center gap-2 shrink-0">
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 rounded-full shrink-0 ${
            isLimitReached
              ? 'bg-[var(--color-accent)]'
              : 'bg-[#DF2616] dark:bg-[#F87171] animate-pulse'
          }`}
        />
        <span className="font-mono tabular-nums text-xs sm:text-[13px] font-medium text-[var(--color-text-primary)] whitespace-nowrap">
          {formatTimer(elapsedSec)}
          <span className="text-[var(--color-text-muted)] font-normal">
            {' '}
            / 1:00
          </span>
        </span>
      </div>

      {/* Live waveform bar strip */}
      <div
        aria-hidden="true"
        className="flex flex-1 min-w-0 h-7 items-center justify-center gap-[2px] sm:gap-[3px] overflow-hidden px-1"
      >
        {Array.from({ length: BAR_COUNT }).map((_, i) => (
          <span
            key={i}
            ref={(el) => {
              barRefs.current[i] = el;
            }}
            style={{
              height: isLimitReached ? '42%' : '18%',
            }}
            className={`w-[2.5px] sm:w-[3px] shrink-0 rounded-full transition-[height] duration-75 ${
              isLimitReached
                ? 'bg-[var(--color-accent)]/70'
                : 'bg-[var(--color-accent-solid)] dark:bg-[var(--color-accent)]'
            }`}
          />
        ))}
      </div>

      {/* Cancel button */}
      <button
        type="button"
        onClick={handleCancel}
        aria-label="Cancel voice recording"
        title="Discard"
        className="shrink-0 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[#DF2616] dark:hover:text-[#F87171] hover:border-[#FCA5A5] dark:hover:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1515] transition-colors cursor-pointer"
      >
        <Trash2 size={16} strokeWidth={1.85} />
      </button>

      {/* Send button */}
      <button
        type="button"
        onClick={handleSend}
        disabled={status === 'starting' || status === 'sending'}
        aria-label="Send voice note"
        title={isLimitReached ? 'Send voice note (1:00 max)' : 'Stop & send'}
        className="shrink-0 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] disabled:opacity-50 text-white transition-colors cursor-pointer"
      >
        <SendHorizontal size={16} strokeWidth={2} />
      </button>
    </div>
  );
}
