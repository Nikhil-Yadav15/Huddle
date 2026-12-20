import { CheckCircle2, Info, Sparkles, X } from 'lucide-react';
import { useChatStore } from '../store/useChatStore.js';

export default function ToastBanner() {
  const toast = useChatStore((s) => s.toast);
  const clearToast = useChatStore((s) => s.clearToast);

  if (!toast) return null;

  const isAccent = toast.tone === 'accent';
  const Icon = isAccent ? Sparkles : toast.tone === 'success' ? CheckCircle2 : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ boxShadow: 'var(--shadow-float)' }}
      className={`animate-toast-enter fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-[100] inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium max-w-[calc(100vw-2rem)] ${
        isAccent
          ? 'bg-[var(--color-accent-solid)] border-[var(--color-accent-border)] text-white'
          : 'bg-[var(--color-elevated)] border-[var(--color-border-strong)] text-[var(--color-text-primary)]'
      }`}
    >
      <Icon
        size={13}
        strokeWidth={2}
        className={`shrink-0 ${isAccent ? 'text-white' : 'text-[var(--color-accent)]'}`}
      />
      <span className="truncate">{toast.text}</span>
      <button
        type="button"
        onClick={clearToast}
        aria-label="Dismiss notification"
        className={`shrink-0 ml-0.5 rounded-full p-0.5 transition-colors cursor-pointer ${
          isAccent
            ? 'hover:bg-white/20 text-white/90'
            : 'hover:bg-[var(--color-surface)] text-[var(--color-text-muted)]'
        }`}
      >
        <X size={12} strokeWidth={2} />
      </button>
    </div>
  );
}

