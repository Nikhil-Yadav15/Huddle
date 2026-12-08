import { useState } from 'react';
import { Check, Copy, LogOut, Search, X } from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard.js';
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
  const leaveWorkspace = useChatStore((s) => s.leaveWorkspace);

  const [copiedId, setCopiedId] = useState(false);

  const totalUnreadChats = Object.values(unreadCounts).filter(
    (count) => count > 0
  ).length;

  const handleCopyMyId = async () => {
    if (!me?.id) return;
    const ok = await copyTextToClipboard(me.id);
    if (!ok) return;
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1400);
  };

  const initial = me?.name?.charAt(0).toUpperCase() || '?';

  return (
    <header className="shrink-0 px-3 sm:px-5 pt-2.5 pb-2.5 flex flex-wrap items-center justify-between gap-2.5">
      {/* Left: Avatar + Hi, <Name> + copyable ID */}
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="relative shrink-0 flex items-center justify-center h-9 w-9 rounded-full bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] font-display text-sm font-semibold text-[var(--color-accent-on-subtle)]">
          {initial}
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[var(--color-status-online)] ring-2 ring-[var(--color-surface)]"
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

      {/* Right: Pill search + Theme + Leave + subtle Huddle badge */}
      <div className="flex items-center gap-2 w-full md:w-auto justify-end order-3 md:order-none">
        <div className="relative flex-1 md:w-64 lg:w-72">
          <label htmlFor="participant-search" className="sr-only">
            Search people or ID
          </label>
          <input
            ref={searchInputRef}
            id="participant-search"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search people or ID… (/)"
            className="w-full rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] pl-4 pr-9 py-1.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent)] transition-colors"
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

      <div className="shrink-0 flex items-center gap-1.5">
        <div
          title="Huddle"
          className="hidden sm:flex items-center justify-center h-8 w-8 rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)]"
        >
          <HuddleMark size={18} />
        </div>
        <ThemeToggle />
        <button
          type="button"
          onClick={leaveWorkspace}
          aria-label="Leave workspace"
          title="Leave workspace"
          className="h-8 w-8 inline-flex items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] transition-colors cursor-pointer"
        >
          <LogOut size={15} strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
}
