import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  canFlipCamera,
  canShareScreen,
  getLocalStream,
  getRemoteStream,
} from '../lib/webrtcCall.js';
import { useChatStore } from '../store/useChatStore.js';

function formatCallDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function CallOverlay() {
  const activeCall = useChatStore((s) => s.activeCall);
  const endCall = useChatStore((s) => s.endCall);
  const toggleCallMic = useChatStore((s) => s.toggleCallMic);
  const toggleCallCamera = useChatStore((s) => s.toggleCallCamera);
  const flipCallCamera = useChatStore((s) => s.flipCallCamera);
  const toggleCallScreenShare = useChatStore((s) => s.toggleCallScreenShare);
  const toggleCallMinimized = useChatStore((s) => s.toggleCallMinimized);

  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const [elapsedSec, setElapsedSec] = useState(0);
  const [swappedView, setSwappedView] = useState(false);

  const isVisible =
    Boolean(activeCall) &&
    !(activeCall.direction === 'incoming' && activeCall.status === 'ringing');

  // Reset view swap whenever a new call begins
  useEffect(() => {
    setSwappedView(false);
  }, [activeCall?.callId]);

  // Call duration timer
  useEffect(() => {
    if (!activeCall?.connectedAt) {
      setElapsedSec(0);
      return undefined;
    }
    const update = () => {
      setElapsedSec((Date.now() - activeCall.connectedAt) / 1000);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [activeCall?.connectedAt]);

  // Helper that binds a MediaStream and immediately triggers muted/inline play
  const bindVideoEl = (el, stream) => {
    if (!el) return;
    el.muted = true; // Audio is always played through dedicated <audio> below
    if (el.srcObject !== (stream || null)) {
      el.srcObject = stream || null;
    }
    if (stream) {
      const p = el.play?.();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    }
  };

  // Keep remote <audio> always bound so audio plays even when minimized or video hidden
  useEffect(() => {
    if (!isVisible) return;
    const remoteStream = getRemoteStream();
    const audioEl = remoteAudioRef.current;
    if (audioEl && remoteStream) {
      if (audioEl.srcObject !== remoteStream) {
        audioEl.srcObject = remoteStream;
      }
      audioEl.play?.().catch(() => {});
    }
  }, [isVisible, activeCall?.mediaVersion, activeCall?.status]);

  // Bind local & remote <video> elements cleanly (always muted to satisfy mobile autoplay)
  useEffect(() => {
    if (!isVisible || activeCall?.isMinimized) return;

    const localStream = getLocalStream();
    const remoteStream = getRemoteStream();
    const mainStream = swappedView ? localStream : remoteStream;
    const pipStream = swappedView ? remoteStream : localStream;

    bindVideoEl(remoteVideoRef.current, mainStream);
    bindVideoEl(localVideoRef.current, pipStream);
  }, [
    isVisible,
    activeCall?.isMinimized,
    activeCall?.status,
    activeCall?.mediaVersion,
    activeCall?.localCam,
    activeCall?.remoteCam,
    activeCall?.screenSharing,
    activeCall?.remoteScreenSharing,
    swappedView,
  ]);

  if (!isVisible) return null;

  const initial = activeCall.peerName?.charAt(0).toUpperCase() || '?';
  const showRemoteVideo =
    (activeCall.status === 'connected' || activeCall.status === 'reconnecting') &&
    (activeCall.remoteCam || activeCall.remoteScreenSharing);
  const showLocalVideo = activeCall.localCam || activeCall.screenSharing;
  const anyVideo = showRemoteVideo || showLocalVideo;

  const statusText =
    activeCall.status === 'calling'
      ? 'Calling…'
      : activeCall.status === 'connecting'
        ? 'Connecting…'
        : activeCall.status === 'reconnecting'
          ? 'Reconnecting…'
          : formatCallDuration(elapsedSec);

  const flipAvailable = canFlipCamera() && activeCall.localCam && !activeCall.screenSharing;
  const screenShareAvailable = canShareScreen() && activeCall.status === 'connected';
  const mirrorMain = swappedView && activeCall.facingMode === 'user' && !activeCall.screenSharing;
  const mirrorPip = !swappedView && activeCall.facingMode === 'user' && !activeCall.screenSharing;

  return (
    <>
      {/* Always-mounted remote audio track so calls never go silent when minimized */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {activeCall.isMinimized ? (
        <div
          role="region"
          aria-label={`Active call with ${activeCall.peerName}`}
          style={{ boxShadow: 'var(--shadow-float)' }}
          className="animate-toast-enter fixed bottom-[max(5.25rem,calc(env(safe-area-inset-bottom)+4.5rem))] right-3 md:bottom-5 md:right-5 z-[80] flex items-center gap-2.5 rounded-full border border-[var(--color-accent-border)] bg-[var(--color-elevated)]/95 pl-2 pr-2 py-1.5 backdrop-blur-md max-w-[calc(100vw-1.5rem)]"
        >
          <button
            type="button"
            onClick={toggleCallMinimized}
            aria-label="Expand call"
            className="flex items-center gap-2 min-w-0 cursor-pointer"
          >
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] font-display text-xs font-semibold text-[var(--color-accent-on-subtle)]">
              {initial}
              <span
                aria-hidden="true"
                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--color-elevated)] ${
                  activeCall.status === 'connected'
                    ? 'bg-[var(--color-status-online)]'
                    : 'bg-[var(--color-status-warn)] animate-pulse'
                }`}
              />
            </span>
            <div className="min-w-0 text-left pr-1">
              <p className="truncate text-xs font-semibold text-[var(--color-text-primary)] max-w-[110px]">
                {activeCall.peerName}
              </p>
              <p className="font-mono tabular-nums text-[10px] text-[var(--color-text-muted)]">
                {statusText}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={toggleCallMic}
            aria-label={activeCall.localMic ? 'Mute microphone' : 'Unmute microphone'}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
              activeCall.localMic
                ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg)]'
                : 'bg-[#DF2616]/15 text-[#DF2616] dark:text-[#F87171]'
            }`}
          >
            {activeCall.localMic ? (
              <Mic size={15} strokeWidth={1.9} />
            ) : (
              <MicOff size={15} strokeWidth={1.9} />
            )}
          </button>

          <button
            type="button"
            onClick={toggleCallMinimized}
            aria-label="Maximize call"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text-body)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
          >
            <Maximize2 size={14} strokeWidth={1.9} />
          </button>

          <button
            type="button"
            onClick={() => endCall('Ended')}
            aria-label="Hang up"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#DF2616] text-white hover:bg-[#B91C1C] transition-colors cursor-pointer"
          >
            <PhoneOff size={15} strokeWidth={2} />
          </button>
        </div>
      ) : (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeCall.mediaType === 'video' ? 'Video' : 'Audio'} call with ${activeCall.peerName}`}
          className="fixed inset-0 z-[80] flex flex-col bg-[#0C110E] text-white h-dvh w-screen overflow-hidden select-none"
        >
          {/* Subtle ambient accent glow for audio / idle video states */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'radial-gradient(ellipse 65% 50% at 50% 42%, color-mix(in oklab, var(--color-accent) 18%, transparent), transparent 72%)',
            }}
          />

          {/* Top bar */}
          <div className="relative z-20 shrink-0 flex items-center justify-between gap-3 pt-[max(0.875rem,env(safe-area-inset-top))] px-[max(1rem,env(safe-area-inset-left))] pb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-display text-base sm:text-lg font-semibold tracking-tight text-white">
                  {activeCall.peerName}
                </h2>
                {!activeCall.remoteMic && activeCall.status === 'connected' && (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-sm">
                    <MicOff size={10} strokeWidth={2.2} />
                    Muted
                  </span>
                )}
              </div>
              <p className="font-mono tabular-nums text-xs text-white/70">
                {statusText}
                {activeCall.remoteScreenSharing ? ' · Sharing screen' : ''}
              </p>
            </div>

            <button
              type="button"
              onClick={toggleCallMinimized}
              aria-label="Minimize call to continue chatting"
              title="Minimize"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 backdrop-blur-md transition-colors cursor-pointer"
            >
              <Minimize2 size={17} strokeWidth={1.85} />
            </button>
          </div>

          {/* Center stage */}
          <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center md:px-6 md:pb-4">
            {/* Remote / Main Video */}
            {anyVideo && (swappedView ? showLocalVideo : showRemoteVideo) ? (
              <video
                key={swappedView ? 'main-local' : 'main-remote'}
                ref={(el) => {
                  remoteVideoRef.current = el;
                  bindVideoEl(
                    el,
                    swappedView ? getLocalStream() : getRemoteStream()
                  );
                }}
                autoPlay
                playsInline
                muted
                className={`h-full w-full md:max-w-5xl md:rounded-2xl md:border md:border-white/10 bg-black/60 object-cover md:object-contain ${
                  mirrorMain ? 'scale-x-[-1]' : ''
                }`}
              />
            ) : (
              /* Audio call / Camera-off Avatar Stage */
              <div className="flex flex-col items-center justify-center gap-5 px-6 text-center">
                <div className="relative flex items-center justify-center">
                  {(activeCall.status === 'calling' ||
                    activeCall.status === 'connecting' ||
                    activeCall.status === 'connected') && (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute h-40 w-40 sm:h-48 sm:w-48 rounded-full border border-[var(--color-accent)]/25 animate-ping"
                        style={{ animationDuration: '2.6s' }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute h-32 w-32 sm:h-36 sm:w-36 rounded-full bg-[var(--color-accent)]/12"
                      />
                    </>
                  )}
                  <span className="relative flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-full border-2 border-[var(--color-accent)]/50 bg-[#14231B] font-display text-4xl sm:text-5xl font-semibold text-white shadow-2xl">
                    {initial}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="font-display text-xl sm:text-2xl font-semibold text-white">
                    {activeCall.peerName}
                  </p>
                  <p className="font-mono tabular-nums text-sm text-white/70">
                    {statusText}
                  </p>
                  {activeCall.status === 'connected' && !activeCall.remoteCam && (
                    <p className="text-xs text-white/50">
                      {activeCall.mediaType === 'video' ? 'Camera off' : 'Voice call · Direct P2P'}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Corner PiP self/swapped video preview */}
            {anyVideo && (swappedView ? showRemoteVideo : showLocalVideo) && (
              <button
                type="button"
                onClick={() => setSwappedView((prev) => !prev)}
                aria-label="Swap main and preview video"
                title="Tap to swap views"
                className="absolute top-3 right-3 md:bottom-6 md:top-auto md:right-8 z-20 overflow-hidden rounded-2xl border border-white/25 bg-black/70 shadow-2xl w-24 h-36 sm:w-32 sm:h-44 md:w-44 md:h-28 cursor-pointer active:scale-95 transition-transform"
              >
                <video
                  key={swappedView ? 'pip-remote' : 'pip-local'}
                  ref={(el) => {
                    localVideoRef.current = el;
                    bindVideoEl(
                      el,
                      swappedView ? getRemoteStream() : getLocalStream()
                    );
                  }}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${mirrorPip ? 'scale-x-[-1]' : ''}`}
                />
              </button>
            )}
          </div>

          {/* Bottom controls dock */}
          <div className="relative z-20 shrink-0 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex justify-center">
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 rounded-full border border-white/15 bg-[#151B17]/85 px-4 py-2.5 backdrop-blur-xl shadow-2xl">
              <button
                type="button"
                onClick={toggleCallMic}
                aria-label={activeCall.localMic ? 'Mute microphone' : 'Unmute microphone'}
                aria-pressed={!activeCall.localMic}
                title={activeCall.localMic ? 'Mute' : 'Unmute'}
                className={`inline-flex h-12 w-12 items-center justify-center rounded-full transition-all active:scale-95 cursor-pointer ${
                  activeCall.localMic
                    ? 'bg-white/12 text-white hover:bg-white/20'
                    : 'bg-white text-[#111513] hover:bg-white/90'
                }`}
              >
                {activeCall.localMic ? (
                  <Mic size={20} strokeWidth={1.85} />
                ) : (
                  <MicOff size={20} strokeWidth={1.9} />
                )}
              </button>

              <button
                type="button"
                onClick={toggleCallCamera}
                aria-label={activeCall.localCam ? 'Turn camera off' : 'Turn camera on'}
                aria-pressed={!activeCall.localCam}
                title={activeCall.localCam ? 'Turn camera off' : 'Turn camera on'}
                className={`inline-flex h-12 w-12 items-center justify-center rounded-full transition-all active:scale-95 cursor-pointer ${
                  activeCall.localCam
                    ? 'bg-white/12 text-white hover:bg-white/20'
                    : 'bg-white text-[#111513] hover:bg-white/90'
                }`}
              >
                {activeCall.localCam ? (
                  <Video size={20} strokeWidth={1.85} />
                ) : (
                  <VideoOff size={20} strokeWidth={1.9} />
                )}
              </button>

              {flipAvailable && (
                <button
                  type="button"
                  onClick={flipCallCamera}
                  aria-label="Flip camera"
                  title="Flip camera"
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20 transition-all active:scale-95 cursor-pointer"
                >
                  <RefreshCw size={19} strokeWidth={1.85} />
                </button>
              )}

              {screenShareAvailable && (
                <button
                  type="button"
                  disabled={activeCall.remoteScreenSharing && !activeCall.screenSharing}
                  onClick={toggleCallScreenShare}
                  aria-label={
                    activeCall.remoteScreenSharing && !activeCall.screenSharing
                      ? `${activeCall.peerName} is sharing screen`
                      : activeCall.screenSharing
                        ? 'Stop sharing screen'
                        : 'Share screen'
                  }
                  aria-pressed={activeCall.screenSharing}
                  title={
                    activeCall.remoteScreenSharing && !activeCall.screenSharing
                      ? `${activeCall.peerName} is currently sharing their screen`
                      : activeCall.screenSharing
                        ? 'Stop sharing'
                        : 'Share screen'
                  }
                  className={`inline-flex h-12 w-12 items-center justify-center rounded-full transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                    activeCall.screenSharing
                      ? 'bg-[var(--color-accent-solid)] text-white hover:bg-[var(--color-accent-solid-hover)]'
                      : 'bg-white/12 text-white hover:bg-white/20'
                  }`}
                >
                  {activeCall.screenSharing ? (
                    <MonitorOff size={19} strokeWidth={1.85} />
                  ) : (
                    <Monitor size={19} strokeWidth={1.85} />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => endCall('Ended')}
                aria-label="End call"
                title="End call"
                className="inline-flex h-12 w-14 items-center justify-center rounded-full bg-[#DF2616] text-white hover:bg-[#B91C1C] transition-all active:scale-95 cursor-pointer"
              >
                <PhoneOff size={21} strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

