import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  LogOut,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard.js';
import { playSubtlePop } from '../lib/sound.js';
import { useChatStore } from '../store/useChatStore.js';
import ThemeToggle from './ThemeToggle.jsx';
import HuddleMark from './HuddleMark.jsx';

export default function WorkspaceHeader({
  searchQuery,
  onSearchChange,
  searchInputRef,
}) {
  const me = useChatStore((s) => s.me);
  const unreadCounts = useChatStore((s) => s.unreadCounts);
  const soundEnabled = useChatStore((s) => s.soundEnabled);
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  const toggleSound = useChatStore((s) => s.toggleSound);
  const leaveWorkspace = useChatStore((s) => s.leaveWorkspace);
  const showToast = useChatStore((s) => s.showToast);

  const [copiedId, setCopiedId] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const totalUnreadChats = Object.values(unreadCounts).filter(
    (count) => count > 0
  ).length;

  const handleCopyMyId = async () => {
    if (!me?.id) return;
    const ok = await copyTextToClipboard(me.id);
    if (!ok) return;
    setCopiedId(true);
    showToast('Copied your session ID', 'success');
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedId(false);
      copyTimerRef.current = null;
    }, 1400);
  };

  const handleToggleSound = () => {
    const nextEnabled = !soundEnabled;
    toggleSound();
    if (nextEnabled) {
      playSubtlePop();
    }
    showToast(nextEnabled ? 'Sound alerts on' : 'Sound alerts muted', 'info');
  };

  const initial = me?.name?.charAt(0).toUpperCase() || '?';
  const statusDotClass =
    connectionStatus === 'connected'
      ? 'bg-[var(--color-status-online)]'
      : connectionStatus === 'reconnecting'
        ? 'bg-[var(--color-status-warn)] animate-pulse'
        : 'bg-[var(--color-status-error)]';

  return (
    <header className="shrink-0 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.625rem,env(safe-area-inset-top))] md:pt-2.5 sm:px-5 pb-2.5 flex flex-wrap items-center justify-between gap-2.5">
      {/* Left: Avatar + Hi, <Name> + copyable ID */}
      <div className="flex items-center gap-3 min-w-0">
        <div
          title={
            connectionStatus === 'connected'
              ? 'Connected'
              : connectionStatus === 'reconnecting'
                ? 'Reconnecting…'
                : 'Offline'
          }
          className="relative shrink-0 flex items-center justify-center h-9 w-9 rounded-full bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] font-display text-sm font-semibold text-[var(--color-accent-on-subtle)]"
        >
          {initial}
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--color-surface)] ${statusDotClass}`}
          />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="font-display text-sm sm:text-base font-semibold tracking-tight text-[var(--color-text-primary)] truncate">
              Hi, {me?.name}
            </h1>
            {totalUnreadChats > 0 && (
              <span className="shrink-0 font-mono tabular-nums text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--color-accent-solid)] text-white">
                {totalUnreadChats} unread
              </span>
            )}
          </div>

          {me?.id && (
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
              <span className="font-mono truncate">ID: {me.id}</span>
              <button
                type="button"
                onClick={handleCopyMyId}
                aria-label="Copy your user ID"
                title={copiedId ? 'Copied' : 'Copy your user ID'}
                className="shrink-0 p-0.5 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
              >
                {copiedId ? (
                  <Check
                    size={12}
                    strokeWidth={2}
                    className="text-[var(--color-accent)]"
                  />
                ) : (
                  <Copy size={12} strokeWidth={1.75} />
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Center: Pill search */}
      <div className="flex items-center gap-2 w-full md:w-auto justify-end order-3 md:order-none">
        <div className="relative flex-1 md:w-64 lg:w-72">
          <label htmlFor="participant-search" className="sr-only">
            Search people or ID
          </label>
          <input
            ref={searchInputRef}
            id="participant-search"
            type="text"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search people or ID… (/)"
            className="clean-input w-full rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] pl-4 pr-9 py-2 md:py-1.5 text-base md:text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-focus-ring)]/20 transition-colors"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          ) : (
            <Search
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
            />
          )}
        </div>
      </div>

      {/* Right: Huddle badge + Sound + Theme + Leave */}
      <div className="shrink-0 flex items-center gap-1.5">
        <div
          title="Huddle"
          className="hidden sm:flex items-center justify-center h-8 w-8 rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)]"
        >
          <HuddleMark size={18} />
        </div>
        <button
          type="button"
          onClick={handleToggleSound}
          aria-label={soundEnabled ? 'Mute sound alerts' : 'Unmute sound alerts'}
          title={soundEnabled ? 'Mute sound alerts' : 'Unmute sound alerts'}
          aria-pressed={!soundEnabled}
          className="h-9 w-9 md:h-8 md:w-8 inline-flex items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] transition-colors cursor-pointer"
        >
          {soundEnabled ? (
            <Volume2 size={15} strokeWidth={1.75} />
          ) : (
            <VolumeX size={15} strokeWidth={1.75} />
          )}
        </button>
        <ThemeToggle className="h-9 w-9 md:h-8 md:w-8 rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] hover:border-[var(--color-border-strong)]" />
        <button
          type="button"
          onClick={leaveWorkspace}
          aria-label="Leave workspace"
          title="Leave workspace"
          className="h-9 w-9 md:h-8 md:w-8 inline-flex items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] text-[var(--color-text-muted)] hover:text-[#DF2616] dark:hover:text-[#F87171] hover:border-[var(--color-border-strong)] transition-colors cursor-pointer"
        >
          <LogOut size={15} strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
}
