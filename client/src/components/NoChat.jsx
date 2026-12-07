import { MessageSquare, Users } from 'lucide-react';
import { useChatStore } from '../store/useChatStore.js';
import HuddleMark from './HuddleMark.jsx';

export default function NoChat() {
  const me = useChatStore((s) => s.me);
  const participants = useChatStore((s) => s.participants);
  const setActiveChat = useChatStore((s) => s.setActiveChat);

  const count = participants.length;
  const peers = participants.filter((p) => p.id !== me?.id);
  const showEveryone = count >= 3;

  let description =
    'Choose a participant from the sidebar to start a direct conversation.';
  if (count <= 1) {
    description =
      'Waiting for others to join. Open another tab or share the workspace URL to begin chatting.';
  } else if (showEveryone) {
    description =
      'Jump into Everyone for group chat or pick a participant for a direct message or 10 MB P2P file share.';
  }

  return (
    <div className="relative flex-1 min-w-0 min-h-0 flex items-center justify-center p-6 bg-[var(--color-bg)] overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 dot-grid-bg"
        style={{
          maskImage:
            'radial-gradient(ellipse 55% 50% at 50% 50%, #000 20%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 55% 50% at 50% 50%, #000 20%, transparent 100%)',
        }}
      />

      <div
        style={{ boxShadow: 'var(--shadow-card)' }}
        className="relative w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-elevated)]/95 p-6 sm:p-7 text-center"
      >
        <div className="inline-flex items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 mb-4">
          <HuddleMark size={32} />
        </div>

        <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--color-text-primary)]">
          No conversation selected
        </h2>
        <p className="mt-1.5 text-sm text-[var(--color-text-muted)] leading-relaxed">
          {description}
        </p>

        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1 text-xs text-[var(--color-text-body)]">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-[var(--color-status-online)]"
          />
          <span className="font-mono tabular-nums">{count}</span>
          <span>{count === 1 ? 'person online' : 'people online'}</span>
        </div>

        {(showEveryone || peers.length > 0) && (
          <div className="mt-5 pt-4 border-t border-[var(--color-border)] flex flex-wrap items-center justify-center gap-2">
            {showEveryone && (
              <button
                type="button"
                onClick={() => setActiveChat('everyone')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                <Users size={13} strokeWidth={1.75} />
                <span>Open Everyone</span>
              </button>
            )}

            {peers.slice(0, 3).map((peer) => (
              <button
                key={peer.id}
                type="button"
                onClick={() => setActiveChat(peer.id)}
                aria-label={`Chat with ${peer.name}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-bg)] hover:border-[var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors cursor-pointer"
              >
                <MessageSquare
                  size={13}
                  strokeWidth={1.75}
                  className="text-[var(--color-accent)]"
                />
                <span className="truncate max-w-[120px]">{peer.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
