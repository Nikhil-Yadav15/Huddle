import { useState } from 'react';
import { Check, Link2, Trash2, Users } from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard.js';
import { useChatStore } from '../store/useChatStore.js';

const AVATAR_TONES = [
  'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)] border-[var(--color-accent-border)]',
  'bg-[#F0F9FF] text-[#075985] border-[#BAE6FD] dark:bg-[#132330] dark:text-[#7DD3FC] dark:border-[#1E3B52]',
  'bg-[#FEF9EC] text-[#854D0E] border-[#FDE68A] dark:bg-[#2A2210] dark:text-[#FCD34D] dark:border-[#5C4716]',
  'bg-[var(--color-surface)] text-[var(--color-text-body)] border-[var(--color-border)] dark:bg-[var(--color-elevated)]',
];

function getAvatarTone(id) {
  if (!id) return AVATAR_TONES[3];
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) {
    sum = (sum + id.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[sum];
}

function getLastMessagePreview(messages, myId) {
  if (!messages || messages.length === 0) return null;
  const last = messages[messages.length - 1];
  const prefix = last.fromId === myId ? 'You: ' : '';
  const body =
    last.kind === 'file'
      ? `File: ${last.name}`
      : last.text.replace(/\s+/g, ' ');
  return {
    text: `${prefix}${body}`,
    time: last.timestamp
      ? new Date(last.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '',
  };
}

export default function ParticipantsPanel({ searchQuery = '' }) {
  const me = useChatStore((s) => s.me);
  const participants = useChatStore((s) => s.participants);
  const departedPeers = useChatStore((s) => s.departedPeers);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const messagesByChat = useChatStore((s) => s.messagesByChat);
  const unreadCounts = useChatStore((s) => s.unreadCounts);
  const typingByChat = useChatStore((s) => s.typingByChat);
  const setActiveChat = useChatStore((s) => s.setActiveChat);
  const deleteChat = useChatStore((s) => s.deleteChat);

  const [copiedInvite, setCopiedInvite] = useState(false);

  const handleCopyInvite = async () => {
    if (typeof window === 'undefined') return;
    const ok = await copyTextToClipboard(window.location.href);
    if (!ok) return;
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 1600);
  };

  const showEveryone = participants.length >= 3;
  const peers = participants.filter((p) => p.id !== me?.id);
  const onlineIds = new Set(participants.map((p) => p.id));
  const departedList = Object.values(departedPeers)
    .filter((dp) => !onlineIds.has(dp.id))
    .sort((a, b) => (b.leftAt || 0) - (a.leftAt || 0));

  const query = searchQuery.trim().toLowerCase();
  const filteredPeers = query
    ? peers.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.id.toLowerCase().includes(query)
      )
    : peers;
  const filteredDeparted = query
    ? departedList.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.id.toLowerCase().includes(query)
      )
    : departedList;

  const everyoneUnread = unreadCounts.everyone || 0;
  const everyoneTypingCount = Object.keys(typingByChat.everyone || {}).length;
  const everyonePreview = getLastMessagePreview(messagesByChat.everyone, me?.id);

  return (
    <aside
      aria-label="Participants"
      className="relative flex flex-col w-full h-full min-h-0 bg-[var(--color-bg)] md:border-r border-[var(--color-border)] overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 dot-grid-bg opacity-35"
        style={{
          maskImage:
            'radial-gradient(ellipse 90% 85% at 50% 45%, #000 30%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 90% 85% at 50% 45%, #000 30%, transparent 100%)',
        }}
      />

      {/* Scrollable rooms, online peers & departed chats */}
      <div className="relative flex-1 min-h-0 overflow-y-auto px-2.5 py-3 space-y-5">
        {showEveryone && (!query || 'everyone'.includes(query)) && (
          <section aria-label="Group rooms">
            <div className="px-2.5 mb-1.5 flex items-center justify-between">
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
              className={`relative w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl text-left transition-colors active:scale-[0.99] cursor-pointer ${
                activeChatId === 'everyone'
                  ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)] border border-[var(--color-accent-border)]'
                  : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] border border-transparent'
              }`}
            >
              {activeChatId === 'everyone' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[var(--color-accent)]"
                />
              )}

              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span
                  className={`shrink-0 flex items-center justify-center h-9 w-9 rounded-full ${
                    activeChatId === 'everyone'
                      ? 'bg-[var(--color-accent-solid)] text-white'
                      : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-body)]'
                  }`}
                >
                  <Users size={16} strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">Everyone</span>
                    {everyonePreview?.time && (
                      <span className="shrink-0 font-mono tabular-nums text-[10px] text-[var(--color-text-muted)]">
                        {everyonePreview.time}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--color-text-muted)] truncate">
                    {everyoneTypingCount > 0 ? (
                      <span className="text-[var(--color-accent-on-subtle)] font-medium">
                        {everyoneTypingCount === 1
                          ? 'Someone is typing…'
                          : `${everyoneTypingCount} typing…`}
                      </span>
                    ) : everyonePreview ? (
                      <span>{everyonePreview.text}</span>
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
                  <span className="font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--color-accent-solid)] text-white">
                    {everyoneUnread > 99 ? '99+' : everyoneUnread}
                  </span>
                </div>
              )}
            </button>
          </section>
        )}

        <section aria-label="Direct messages">
          <div className="px-2.5 mb-1.5 flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              People
            </h2>
            <span className="font-mono tabular-nums text-[11px] text-[var(--color-text-muted)]">
              {filteredPeers.length}
            </span>
          </div>

          {filteredPeers.length === 0 ? (
            <div className="mx-1 rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/70 px-3.5 py-5 text-center space-y-3">
              <p className="text-xs text-[var(--color-text-muted)]">
                {query
                  ? 'No matching participants.'
                  : 'No one else is online yet.'}
              </p>
              {!query && (
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  aria-label="Copy invite link"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-elevated)] hover:border-[var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors cursor-pointer"
                >
                  {copiedInvite ? (
                    <>
                      <Check
                        size={13}
                        strokeWidth={2}
                        className="text-[var(--color-accent)]"
                      />
                      <span>Invite link copied</span>
                    </>
                  ) : (
                    <>
                      <Link2 size={13} strokeWidth={1.75} />
                      <span>Copy invite link</span>
                    </>
                  )}
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-1">
              {filteredPeers.map((peer) => {
                const isActive = activeChatId === peer.id;
                const unread = unreadCounts[peer.id] || 0;
                const isTyping = Boolean(
                  typingByChat[peer.id] &&
                    Object.keys(typingByChat[peer.id]).length > 0
                );
                const initial = peer.name.charAt(0).toUpperCase() || '?';
                const preview = getLastMessagePreview(
                  messagesByChat[peer.id],
                  me?.id
                );

                return (
                  <li key={peer.id}>
                    <button
                      type="button"
                      onClick={() => setActiveChat(peer.id)}
                      aria-label={`Chat with ${peer.name}, ID ${peer.id}${
                        unread > 0 ? `, ${unread} unread` : ''
                      }`}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl text-left transition-colors active:scale-[0.99] cursor-pointer ${
                        isActive
                          ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)] border border-[var(--color-accent-border)]'
                          : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] border border-transparent'
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[var(--color-accent)]"
                        />
                      )}

                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`relative shrink-0 flex items-center justify-center h-9 w-9 rounded-full border font-display text-xs font-semibold ${getAvatarTone(
                            peer.id
                          )}`}
                        >
                          {initial}
                          <span
                            aria-hidden="true"
                            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[var(--color-status-online)] ring-2 ring-[var(--color-bg)]"
                          />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium truncate">
                              {peer.name}
                            </span>
                            {preview?.time && (
                              <span className="shrink-0 font-mono tabular-nums text-[10px] text-[var(--color-text-muted)]">
                                {preview.time}
                              </span>
                            )}
                          </div>
                          {isTyping ? (
                            <div className="text-xs font-medium text-[var(--color-accent-on-subtle)] truncate">
                              typing… ·{' '}
                              <span className="font-mono">{peer.id}</span>
                            </div>
                          ) : preview ? (
                            <div className="text-xs text-[var(--color-text-muted)] truncate">
                              {preview.text}
                            </div>
                          ) : (
                            <div className="font-mono text-[11px] text-[var(--color-text-muted)] truncate">
                              ID: {peer.id}
                            </div>
                          )}
                        </div>
                      </div>

                      {unread > 0 && (
                        <div className="shrink-0 flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full bg-[var(--color-status-online)]"
                          />
                          <span className="font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--color-accent-solid)] text-white">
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

        {filteredDeparted.length > 0 && (
          <section aria-label="Left workspace">
            <div className="px-2.5 mb-1.5 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Left Workspace
              </h2>
              <span className="font-mono tabular-nums text-[11px] text-[var(--color-text-muted)]">
                {filteredDeparted.length}
              </span>
            </div>

            <ul className="space-y-1">
              {filteredDeparted.map((peer) => {
                const isActive = activeChatId === peer.id;
                const unread = unreadCounts[peer.id] || 0;
                const initial = peer.name.charAt(0).toUpperCase() || '?';
                const preview = getLastMessagePreview(
                  messagesByChat[peer.id],
                  me?.id
                );

                return (
                  <li
                    key={peer.id}
                    className={`flex items-center gap-1 rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-[var(--color-accent-subtle)] border-[var(--color-accent-border)]'
                        : 'border-transparent hover:bg-[var(--color-surface)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveChat(peer.id)}
                      aria-label={`View archived chat with ${peer.name}, ID ${peer.id}${
                        unread > 0 ? `, ${unread} unread` : ''
                      }`}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-l-xl text-left cursor-pointer ${
                        isActive
                          ? 'text-[var(--color-accent-on-subtle)]'
                          : 'text-[var(--color-text-body)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="shrink-0 flex items-center justify-center h-9 w-9 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] font-display text-xs font-semibold text-[var(--color-text-muted)]">
                          {initial}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium truncate">
                            {peer.name}
                          </div>
                          <div className="text-[11px] text-[var(--color-text-muted)] truncate">
                            Left · <span className="font-mono">{peer.id}</span>
                            {preview ? ` · ${preview.text}` : ''}
                          </div>
                        </div>
                      </div>

                      {unread > 0 && (
                        <span className="shrink-0 font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--color-accent-solid)] text-white">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteChat(peer.id)}
                      aria-label={`Delete chat with ${peer.name}`}
                      title={`Delete chat with ${peer.name}`}
                      className="shrink-0 mr-1.5 p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[#DF2616] dark:hover:text-[#F87171] hover:bg-[var(--color-elevated)] transition-colors cursor-pointer"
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
