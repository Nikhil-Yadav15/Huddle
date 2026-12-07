import { useChatStore } from '../store/useChatStore.js';
import ZestingMark from './ZestingMark.jsx';

export default function NoChat() {
  const participants = useChatStore((s) => s.participants);
  const count = participants.length;

  let description =
    'Choose a participant from the sidebar to start a direct conversation.';
  if (count <= 1) {
    description =
      'Waiting for others to join. Open another tab or share the workspace URL to begin chatting.';
  } else if (count >= 3) {
    description =
      'Select Everyone for group chat or pick a participant for a direct message.';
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

      <div className="relative max-w-sm text-center">
        <div className="inline-flex items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-elevated)] p-3 mb-4">
          <ZestingMark size={32} />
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
      </div>
    </div>
  );
}
