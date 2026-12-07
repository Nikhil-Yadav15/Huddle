import { useState } from 'react';
import { Check, Copy, LogOut, Trash2, Users } from 'lucide-react';
import { useChatStore } from '../store/useChatStore.js';
import ThemeToggle from './ThemeToggle.jsx';
import ZestingMark from './ZestingMark.jsx';

export default function ParticipantsPanel() {
  const [copiedId, setCopiedId] = useState(false);

  const me = useChatStore((s) => s.me);
  const participants = useChatStore((s) => s.participants);
  const departedPeers = useChatStore((s) => s.departedPeers);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const unreadCounts = useChatStore((s) => s.unreadCounts);
  const typingByChat = useChatStore((s) => s.typingByChat);
  const setActiveChat = useChatStore((s) => s.setActiveChat);
  const deleteChat = useChatStore((s) => s.deleteChat);
  const leaveWorkspace = useChatStore((s) => s.leaveWorkspace);

  const showEveryone = participants.length >= 3;
  const peers = participants.filter((p) => p.id !== me?.id);
  const onlineIds = new Set(participants.map((p) => p.id));
  const departedList = Object.values(departedPeers)
    .filter((dp) => !onlineIds.has(dp.id))
    .sort((a, b) => (b.leftAt || 0) - (a.leftAt || 0));

  const everyoneUnread = unreadCounts.everyone || 0;
  const everyoneTypingCount = Object.keys(typingByChat.everyone || {}).length;

  const handleCopyMyId = async () => {
    if (!me?.id) return;
    try {
      await navigator.clipboard?.writeText(me.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1400);
    } catch {
      // Ignore clipboard write errors in restricted contexts
    }
  };

  return (
    <aside
      aria-label="Participants"
      className="flex flex-col w-full h-full min-h-0 bg-[var(--color-surface)] border-r border-[var(--color-border)]"
    >
      {/* Top workspace header */}
      <div className="shrink-0 px-4 py-3.5 bg-[var(--color-bg)] border-b border-[var(--color-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <ZestingMark size={26} className="shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-base font-semibold tracking-tight text-[var(--color-text-primary)] leading-tight">
                Zesting
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)] min-w-0">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--color-status-online)] shrink-0"
                />
                <span className="truncate font-medium text-[var(--color-text-body)]">
                  {me?.name}
                </span>
                <span className="shrink-0">(You)</span>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-1">
            <ThemeToggle />
            <button
              type="button"
              onClick={leaveWorkspace}
              aria-label="Leave workspace"
              title="Leave workspace"
              className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
            >
              <LogOut size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {me?.id && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1">
            <span className="font-mono text-[11px] text-[var(--color-text-body)] truncate">
              ID: {me.id}
            </span>
            <button
              type="button"
              onClick={handleCopyMyId}
              aria-label="Copy your user ID"
              title={copiedId ? 'Copied' : 'Copy your user ID'}
              className="shrink-0 p-0.5 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
            >
              {copiedId ? (
                <Check
                  size={13}
                  strokeWidth={1.75}
                  className="text-[var(--color-accent)]"
                />
              ) : (
                <Copy size={13} strokeWidth={1.75} />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Scrollable rooms, online peers & departed chats */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-3 space-y-5">
        {showEveryone && (
          <section aria-label="Group rooms">
            <div className="px-2 mb-1.5 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Rooms
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setActiveChat('everyone')}
              aria-label={`Everyone group chat${
                everyoneUnread > 0 ? `, ${everyoneUnread} unread` : ''
              }`}
              aria-current={activeChatId === 'everyone' ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                activeChatId === 'everyone'
                  ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)] border border-[var(--color-accent-border)]'
                  : 'text-[var(--color-text-primary)] hover:bg-[var(--color-elevated)] border border-transparent'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`shrink-0 flex items-center justify-center h-8 w-8 rounded-lg ${
                    activeChatId === 'everyone'
                      ? 'bg-[#047857] text-white'
                      : 'bg-[var(--color-elevated)] border border-[var(--color-border)] text-[var(--color-text-body)]'
                  }`}
                >
                  <Users size={16} strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">Everyone</div>
                  <div className="text-xs text-[var(--color-text-muted)] truncate">
                    {everyoneTypingCount > 0 ? (
                      <span className="text-[var(--color-accent-on-subtle)] font-medium">
                        {everyoneTypingCount === 1
                          ? 'Someone is typing…'
                          : `${everyoneTypingCount} typing…`}
                      </span>
                    ) : (
                      <span className="font-mono tabular-nums">
                        {participants.length} online
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {everyoneUnread > 0 && (
                <div className="shrink-0 flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-[var(--color-status-online)]"
                  />
                  <span className="font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-[#047857] text-white">
                    {everyoneUnread > 99 ? '99+' : everyoneUnread}
                  </span>
                </div>
              )}
            </button>
          </section>
        )}

        <section aria-label="Direct messages">
          <div className="px-2 mb-1.5 flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              People
            </h2>
            <span className="font-mono tabular-nums text-[11px] text-[var(--color-text-muted)]">
              {peers.length}
            </span>
          </div>

          {peers.length === 0 ? (
            <div className="mx-2 rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-elevated)]/60 px-3 py-4 text-center">
              <p className="text-xs text-[var(--color-text-muted)]">
                No one else is online yet.
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {peers.map((peer) => {
                const isActive = activeChatId === peer.id;
                const unread = unreadCounts[peer.id] || 0;
                const isTyping = Boolean(
                  typingByChat[peer.id] &&
                    Object.keys(typingByChat[peer.id]).length > 0
                );
                const initial = peer.name.charAt(0).toUpperCase() || '?';

                return (
                  <li key={peer.id}>
                    <button
                      type="button"
                      onClick={() => setActiveChat(peer.id)}
                      aria-label={`Chat with ${peer.name}, ID ${peer.id}${
                        unread > 0 ? `, ${unread} unread` : ''
                      }`}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)] border border-[var(--color-accent-border)]'
                          : 'text-[var(--color-text-primary)] hover:bg-[var(--color-elevated)] border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="relative shrink-0 flex items-center justify-center h-8 w-8 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border)] font-display text-xs font-semibold text-[var(--color-text-body)]">
                          {initial}
                          <span
                            aria-hidden="true"
                            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[var(--color-status-online)] ring-2 ring-[var(--color-surface)]"
                          />
                        </span>

                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">
                            {peer.name}
                          </div>
                          <div className="text-[11px] truncate">
                            {isTyping ? (
                              <span className="font-medium text-[var(--color-accent-on-subtle)]">
                                typing… ·{' '}
                                <span className="font-mono">{peer.id}</span>
                              </span>
                            ) : (
                              <span className="font-mono text-[var(--color-text-muted)]">
                                ID: {peer.id}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {unread > 0 && (
                        <div className="shrink-0 flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full bg-[var(--color-status-online)]"
                          />
                          <span className="font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-[#047857] text-white">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {departedList.length > 0 && (
          <section aria-label="Left workspace">
            <div className="px-2 mb-1.5 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Left Workspace
              </h2>
              <span className="font-mono tabular-nums text-[11px] text-[var(--color-text-muted)]">
                {departedList.length}
              </span>
            </div>

            <ul className="space-y-1">
              {departedList.map((peer) => {
                const isActive = activeChatId === peer.id;
                const unread = unreadCounts[peer.id] || 0;
                const initial = peer.name.charAt(0).toUpperCase() || '?';

                return (
                  <li
                    key={peer.id}
                    className={`flex items-center gap-1 rounded-lg border transition-colors ${
                      isActive
                        ? 'bg-[var(--color-accent-subtle)] border-[var(--color-accent-border)]'
                        : 'border-transparent hover:bg-[var(--color-elevated)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveChat(peer.id)}
                      aria-label={`View archived chat with ${peer.name}, ID ${peer.id}${
                        unread > 0 ? `, ${unread} unread` : ''
                      }`}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-l-lg text-left cursor-pointer ${
                        isActive
                          ? 'text-[var(--color-accent-on-subtle)]'
                          : 'text-[var(--color-text-body)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="shrink-0 flex items-center justify-center h-8 w-8 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border)] font-display text-xs font-semibold text-[var(--color-text-muted)]">
                          {initial}
                        </span>

                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">
                            {peer.name}
                          </div>
                          <div className="text-[11px] text-[var(--color-text-muted)] truncate">
                            Left · <span className="font-mono">ID: {peer.id}</span>
                          </div>
                        </div>
                      </div>

                      {unread > 0 && (
                        <span className="shrink-0 font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-[#047857] text-white">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteChat(peer.id)}
                      aria-label={`Delete chat with ${peer.name}`}
                      title={`Delete chat with ${peer.name}`}
                      className="shrink-0 mr-1.5 p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[#DF2616] dark:hover:text-[#F87171] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                    >
                      <Trash2 size={15} strokeWidth={1.75} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}
