import { useEffect, useRef, useState } from 'react';
import { Check, Link2, Lock, Trash2, Users } from 'lucide-react';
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
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const last = messages[i];
    if (last.kind === 'system') continue;
    const prefix = last.fromId === myId ? 'You: ' : '';
    const body = last.deleted
      ? 'Message deleted'
      : last.kind === 'file'
        ? `📎 ${last.name}`
        : last.text.replace(/\s+/g, ' ');
    return {
      text: `${prefix}${body}`,
      deleted: Boolean(last.deleted),
      time: last.timestamp
        ? new Date(last.timestamp).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '',
    };
  }
  return null;
}

export default function ParticipantsPanel({ searchQuery = '' }) {
  const me = useChatStore((s) => s.me);
  const participants = useChatStore((s) => s.participants);
  const departedPeers = useChatStore((s) => s.departedPeers);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const messagesByChat = useChatStore((s) => s.messagesByChat);
  const lastActivityByChat = useChatStore((s) => s.lastActivityByChat);
  const unreadCounts = useChatStore((s) => s.unreadCounts);
  const typingByChat = useChatStore((s) => s.typingByChat);
  const draftsByChat = useChatStore((s) => s.draftsByChat);
  const setActiveChat = useChatStore((s) => s.setActiveChat);
  const deleteChat = useChatStore((s) => s.deleteChat);
  const showToast = useChatStore((s) => s.showToast);

  const [copiedInvite, setCopiedInvite] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const inviteTimerRef = useRef(null);
  const confirmTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (inviteTimerRef.current) clearTimeout(inviteTimerRef.current);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const handleCopyInvite = async () => {
    if (typeof window === 'undefined') return;
    const ok = await copyTextToClipboard(window.location.href);
    if (!ok) return;
    setCopiedInvite(true);
    showToast('Invite link copied!', 'success');
    if (inviteTimerRef.current) clearTimeout(inviteTimerRef.current);
    inviteTimerRef.current = setTimeout(() => {
      setCopiedInvite(false);
      inviteTimerRef.current = null;
    }, 1600);
  };

  const handleDeleteDeparted = (peer) => {
    if (confirmDeleteId !== peer.id) {
      setConfirmDeleteId(peer.id);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => {
        setConfirmDeleteId(null);
        confirmTimerRef.current = null;
      }, 3000);
      return;
    }
    setConfirmDeleteId(null);
    deleteChat(peer.id);
    showToast(`Deleted chat with ${peer.name}`, 'info');
  };

  const showEveryone = participants.length >= 3;
  const peers = participants
    .filter((p) => p.id !== me?.id)
    .sort((a, b) => {
      const aActivity = lastActivityByChat[a.id] || 0;
      const bActivity = lastActivityByChat[b.id] || 0;
      if (aActivity !== bActivity) return bActivity - aActivity;
      return a.name.localeCompare(b.name);
    });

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
  const everyoneDraft =
    activeChatId !== 'everyone' ? (draftsByChat.everyone || '').trim() : '';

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
      <div className="scroll-shadow relative flex-1 min-h-0 overflow-y-auto px-2.5 py-3 space-y-5">
        {!query && (
          <section aria-label="Group rooms">
            <div className="px-2.5 mb-1.5 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Rooms
              </h2>
            </div>

            {showEveryone ? (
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
                        <span className="inline-flex items-center gap-1 text-[var(--color-accent-on-subtle)] font-medium">
                          <span>
                            {everyoneTypingCount === 1
                              ? 'Someone typing'
                              : `${everyoneTypingCount} typing`}
                          </span>
                          <span className="inline-flex gap-0.5" aria-hidden="true">
                            <span className="h-1 w-1 rounded-full bg-[var(--color-accent)] typing-dot-1" />
                            <span className="h-1 w-1 rounded-full bg-[var(--color-accent)] typing-dot-2" />
                            <span className="h-1 w-1 rounded-full bg-[var(--color-accent)] typing-dot-3" />
                          </span>
                        </span>
                      ) : everyoneDraft ? (
                        <span>
                          <span className="font-medium text-[#B98713] dark:text-[#FCD34D]">
                            Draft:{' '}
                          </span>
                          <span className="italic">{everyoneDraft}</span>
                        </span>
                      ) : everyonePreview ? (
                        <span className={everyonePreview.deleted ? 'italic' : ''}>
                          {everyonePreview.text}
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
                    <span className="font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--color-accent-solid)] text-white">
                      {everyoneUnread > 99 ? '99+' : everyoneUnread}
                    </span>
                  </div>
                )}
              </button>
            ) : (
              <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/60 text-xs text-[var(--color-text-muted)]">
                <span className="shrink-0 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-elevated)] border border-[var(--color-border)]">
                  <Lock size={13} strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <div className="font-medium text-[var(--color-text-body)]">
                    Everyone room
                  </div>
                  <div className="font-mono text-[10px]">
                    Unlocks at 3+ online ({participants.length}/3)
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {showEveryone && query && 'everyone'.includes(query) && (
          <section aria-label="Group rooms">
            <div className="px-2.5 mb-1.5">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Rooms
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveChat('everyone')}
              aria-current={activeChatId === 'everyone' ? 'page' : undefined}
              className={`relative w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                activeChatId === 'everyone'
                  ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)] border border-[var(--color-accent-border)]'
                  : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] border border-transparent'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex items-center justify-center h-9 w-9 rounded-full ${
                    activeChatId === 'everyone'
                      ? 'bg-[var(--color-accent-solid)] text-white'
                      : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-body)]'
                  }`}
                >
                  <Users size={16} strokeWidth={1.75} />
                </span>
                <span className="text-sm font-medium truncate">Everyone</span>
              </div>
              {everyoneUnread > 0 && (
                <span className="shrink-0 font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--color-accent-solid)] text-white">
                  {everyoneUnread > 99 ? '99+' : everyoneUnread}
                </span>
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
                const peerDraft = !isActive
                  ? (draftsByChat[peer.id] || '').trim()
                  : '';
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
                      aria-label={`Chat with ${peer.name}, ${
                        peer.status === 'away' ? 'away' : 'online'
                      }, ID ${peer.id}${unread > 0 ? `, ${unread} unread` : ''}`}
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
                            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--color-bg)] ${
                              peer.status === 'away'
                                ? 'bg-[var(--color-status-warn)]'
                                : 'bg-[var(--color-status-online)]'
                            }`}
                          />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-sm truncate ${
                                unread > 0 ? 'font-semibold' : 'font-medium'
                              }`}
                            >
                              {peer.name}
                            </span>
                            {preview?.time ? (
                              <span className="shrink-0 font-mono tabular-nums text-[10px] text-[var(--color-text-muted)]">
                                {preview.time}
                              </span>
                            ) : peer.status === 'away' ? (
                              <span className="shrink-0 text-[10px] font-medium text-[#9A6E0B] dark:text-[#FCD34D]">
                                Away
                              </span>
                            ) : null}
                          </div>
                          {isTyping ? (
                            <div className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-accent-on-subtle)]">
                              <span>typing</span>
                              <span className="inline-flex gap-0.5" aria-hidden="true">
                                <span className="h-1 w-1 rounded-full bg-[var(--color-accent)] typing-dot-1" />
                                <span className="h-1 w-1 rounded-full bg-[var(--color-accent)] typing-dot-2" />
                                <span className="h-1 w-1 rounded-full bg-[var(--color-accent)] typing-dot-3" />
                              </span>
                            </div>
                          ) : peerDraft ? (
                            <div className="text-xs text-[var(--color-text-muted)] truncate">
                              <span className="font-medium text-[#B98713] dark:text-[#FCD34D]">
                                Draft:{' '}
                              </span>
                              <span className="italic">{peerDraft}</span>
                            </div>
                          ) : preview ? (
                            <div
                              className={`text-xs truncate ${
                                unread > 0
                                  ? 'text-[var(--color-text-primary)] font-medium'
                                  : 'text-[var(--color-text-muted)]'
                              } ${preview.deleted ? 'italic' : ''}`}
                            >
                              {preview.text}
                            </div>
                          ) : (
                            <div className="font-mono text-[11px] text-[var(--color-text-muted)] truncate">
                              {peer.status === 'away' ? 'Away · ' : ''}ID: {peer.id}
                            </div>
                          )}
                        </div>
                      </div>

                      {unread > 0 && (
                        <span className="shrink-0 font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--color-accent-solid)] text-white">
                          {unread > 99 ? '99+' : unread}
                        </span>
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
                const confirming = confirmDeleteId === peer.id;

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
                      onClick={() => handleDeleteDeparted(peer)}
                      aria-label={
                        confirming
                          ? `Confirm delete chat with ${peer.name}`
                          : `Delete chat with ${peer.name}`
                      }
                      title={
                        confirming
                          ? 'Click again to delete'
                          : `Delete chat with ${peer.name}`
                      }
                      className={`shrink-0 mr-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                        confirming
                          ? 'bg-[#DF2616] text-white'
                          : 'text-[var(--color-text-muted)] hover:text-[#DF2616] dark:hover:text-[#F87171] hover:bg-[var(--color-elevated)]'
                      }`}
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                      {confirming && <span>Sure?</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {/* Sidebar invite footer when peers are present */}
      {peers.length > 0 && (
        <div className="relative shrink-0 border-t border-[var(--color-border)] bg-[var(--color-bg)]/90 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] md:pb-2.5">
          <button
            type="button"
            onClick={handleCopyInvite}
            aria-label="Copy invite link"
            className="w-full min-h-10 md:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-elevated)] hover:border-[var(--color-border-strong)] px-3 py-2 text-xs font-medium text-[var(--color-text-body)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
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
                <span>Invite someone</span>
              </>
            )}
          </button>
        </div>
      )}
    </aside>
  );
}
