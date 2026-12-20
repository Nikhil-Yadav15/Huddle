import { Phone, PhoneOff, Video } from 'lucide-react';
import { useChatStore } from '../store/useChatStore.js';
import Avatar from './Avatar.jsx';

export default function IncomingCallBanner() {
  const activeCall = useChatStore((s) => s.activeCall);
  const peerAvatarSeed = useChatStore(
    (s) =>
      s.activeCall
        ? s.participants.find((p) => p.id === s.activeCall.peerId)?.avatarSeed || ''
        : ''
  );
  const acceptCall = useChatStore((s) => s.acceptCall);
  const rejectCall = useChatStore((s) => s.rejectCall);

  if (
    !activeCall ||
    activeCall.direction !== 'incoming' ||
    activeCall.status !== 'ringing'
  ) {
    return null;
  }

  const isVideo = activeCall.mediaType === 'video';

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-label={`Incoming ${isVideo ? 'video' : 'audio'} call from ${activeCall.peerName}`}
      style={{ boxShadow: 'var(--shadow-float)' }}
      className="animate-toast-enter fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-[90] w-[calc(100vw-1.5rem)] max-w-md rounded-2xl border border-[var(--color-accent-border)] bg-[var(--color-elevated)]/95 p-3.5 backdrop-blur-md"
    >
      <div className="flex items-center gap-3">
        {/* Pulsing avatar */}
        <div className="relative shrink-0">
          <span
            aria-hidden="true"
            className="absolute -inset-1 rounded-full bg-[var(--color-accent)]/25 animate-ping"
          />
          <Avatar
            name={activeCall.peerName || ''}
            seed={peerAvatarSeed || activeCall.peerName || ''}
            sizeClass="h-11 w-11"
            textClass="text-base"
          />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-semibold text-[var(--color-text-primary)]">
            {activeCall.peerName}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
            {isVideo ? (
              <Video size={12} strokeWidth={2} className="text-[var(--color-accent)]" />
            ) : (
              <Phone size={12} strokeWidth={2} className="text-[var(--color-accent)]" />
            )}
            <span>Incoming {isVideo ? 'video' : 'audio'} call…</span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => rejectCall('Declined')}
            aria-label="Decline call"
            title="Decline"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#DF2616] text-white hover:bg-[#B91C1C] active:scale-95 transition-all cursor-pointer"
          >
            <PhoneOff size={18} strokeWidth={2} />
          </button>

          {isVideo && (
            <button
              type="button"
              onClick={() => acceptCall(false)}
              aria-label="Accept as audio only"
              title="Answer with audio only"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg)] active:scale-95 transition-all cursor-pointer"
            >
              <Phone size={17} strokeWidth={2} />
            </button>
          )}

          <button
            type="button"
            onClick={() => acceptCall(isVideo)}
            aria-label={isVideo ? 'Accept video call' : 'Accept audio call'}
            title="Accept"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#007D50] text-white hover:bg-[#006641] active:scale-95 transition-all cursor-pointer"
          >
            {isVideo ? (
              <Video size={18} strokeWidth={2} />
            ) : (
              <Phone size={18} strokeWidth={2} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

