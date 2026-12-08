import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  Copy,
  Paperclip,
  SendHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard.js';
import { formatBytes } from '../lib/webrtcTransfer.js';
import { useChatStore } from '../store/useChatStore.js';
import MessageBubble from './MessageBubble.jsx';
import ThemeToggle from './ThemeToggle.jsx';

const EMPTY_MESSAGES = [];
const EMPTY_TYPING = {};
const MAX_COMPOSER_HEIGHT = 120;

function syncTextareaHeight(el) {
  if (!el) return;
  el.style.height = 'auto';
  const borderHeight = el.offsetHeight - el.clientHeight;
  const fullHeight = el.scrollHeight + borderHeight;
  el.style.height = `${Math.min(fullHeight, MAX_COMPOSER_HEIGHT)}px`;
  el.style.overflowY = fullHeight > MAX_COMPOSER_HEIGHT ? 'auto' : 'hidden';
}

export default function ChatWindow() {
  const me = useChatStore((s) => s.me);
  const participants = useChatStore((s) => s.participants);
  const departedPeers = useChatStore((s) => s.departedPeers);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const messages = useChatStore(
    (s) => s.messagesByChat[s.activeChatId] || EMPTY_MESSAGES
  );
  const typingMap = useChatStore(
    (s) => s.typingByChat[s.activeChatId] || EMPTY_TYPING
  );
  const draft = useChatStore(
    (s) => s.draftsByChat[s.activeChatId] ?? ''
  );
  const sendError = useChatStore((s) => s.sendError);

  const setActiveChat = useChatStore((s) => s.setActiveChat);
  const deleteChat = useChatStore((s) => s.deleteChat);
  const setDraft = useChatStore((s) => s.setDraft);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const sendFileOffer = useChatStore((s) => s.sendFileOffer);
  const clearSendError = useChatStore((s) => s.clearSendError);
  const emitTypingStart = useChatStore((s) => s.emitTypingStart);
  const emitTypingStop = useChatStore((s) => s.emitTypingStop);

  const [isSending, setIsSending] = useState(false);
  const [copiedChat, setCopiedChat] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [newMessagesCount, setNewMessagesCount] = useState(0);

  const scrollRef = useRef(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const prevChatIdRef = useRef(null);
  const prevMessageCountRef = useRef(0);

  const isTypingRef = useRef(false);
  const lastTypingEmitRef = useRef(0);
  const typingIdleTimerRef = useRef(null);
  const copyChatTimerRef = useRef(null);

  const isGroup = activeChatId === 'everyone';
  const activePeer = !isGroup
    ? participants.find((p) => p.id === activeChatId)
    : null;
  const departedPeer =
    !isGroup && !activePeer ? departedPeers[activeChatId] : null;
  const isDeparted = Boolean(departedPeer);

  const chatTitle = isGroup
    ? 'Everyone'
    : activePeer?.name || departedPeer?.name || 'Conversation';
  const typingNames = Object.values(typingMap);

  const scrollToBottom = (behavior = 'auto') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setNewMessagesCount(0);
  };

  const stopTypingNow = (targetId) => {
    if (typingIdleTimerRef.current) {
      clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    if (isTypingRef.current && targetId) {
      isTypingRef.current = false;
      emitTypingStop(targetId);
    }
  };

  // Reset scroll, typing, and textarea height when switching chats
  useEffect(() => {
    const prevTarget = prevChatIdRef.current;
    if (prevTarget && prevTarget !== activeChatId) {
      stopTypingNow(prevTarget);
    }
    prevChatIdRef.current = activeChatId;
    prevMessageCountRef.current = messages.length;
    isNearBottomRef.current = true;
    setNewMessagesCount(0);
    setCopiedChat(false);
    setIsDragOver(false);
    if (copyChatTimerRef.current) {
      clearTimeout(copyChatTimerRef.current);
      copyChatTimerRef.current = null;
    }

    requestAnimationFrame(() => {
      scrollToBottom('auto');
      syncTextareaHeight(textareaRef.current);
    });
  }, [activeChatId]);

  // Clean up typing and copy timers on unmount
  useEffect(() => {
    return () => {
      if (typingIdleTimerRef.current) {
        clearTimeout(typingIdleTimerRef.current);
      }
      if (copyChatTimerRef.current) {
        clearTimeout(copyChatTimerRef.current);
      }
      if (isTypingRef.current && prevChatIdRef.current) {
        emitTypingStop(prevChatIdRef.current);
      }
    };
  }, []);

  const handleCopyChat = async () => {
    if (messages.length === 0) return;
    const transcript = messages
      .map((msg) => {
        const time = msg.timestamp
          ? new Date(msg.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })
          : '';
        const sender =
          msg.fromId === me?.id ? `${me?.name || 'You'} (You)` : msg.fromName;
        const body =
          msg.kind === 'file'
            ? `[File: ${msg.name} (${formatBytes(msg.size)})]`
            : msg.text;
        return `${time ? `[${time}] ` : ''}${sender}: ${body}`;
      })
      .join('\n');

    const ok = await copyTextToClipboard(transcript);
    if (!ok) return;

    setCopiedChat(true);
    if (copyChatTimerRef.current) {
      clearTimeout(copyChatTimerRef.current);
    }
    copyChatTimerRef.current = setTimeout(() => {
      setCopiedChat(false);
      copyChatTimerRef.current = null;
    }, 1500);
  };

  // Smart auto-scroll when new messages arrive
  useEffect(() => {
    const prevCount = prevMessageCountRef.current;
    prevMessageCountRef.current = messages.length;

    if (messages.length <= prevCount) return;

    const addedCount = messages.length - prevCount;
    const latest = messages[messages.length - 1];
    const isOwnLatest = latest?.fromId === me?.id;

    if (isOwnLatest || isNearBottomRef.current) {
      requestAnimationFrame(() => scrollToBottom('smooth'));
    } else {
      setNewMessagesCount((curr) => curr + addedCount);
    }
  }, [messages, me?.id]);

  // Keep textarea height synced with draft
  useEffect(() => {
    syncTextareaHeight(textareaRef.current);
  }, [draft]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= 80;
    isNearBottomRef.current = nearBottom;
    if (nearBottom && newMessagesCount > 0) {
      setNewMessagesCount(0);
    }
  };

  const handleInputChange = (e) => {
    const nextValue = e.target.value;
    setDraft(activeChatId, nextValue);
    if (sendError) clearSendError();

    if (!nextValue.trim()) {
      stopTypingNow(activeChatId);
      return;
    }

    const now = Date.now();
    if (!isTypingRef.current || now - lastTypingEmitRef.current >= 2000) {
      isTypingRef.current = true;
      lastTypingEmitRef.current = now;
      emitTypingStart(activeChatId);
    }

    if (typingIdleTimerRef.current) {
      clearTimeout(typingIdleTimerRef.current);
    }
    typingIdleTimerRef.current = setTimeout(() => {
      stopTypingNow(activeChatId);
    }, 2500);
  };

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed || isSending || !activeChatId || isDeparted) return;

    stopTypingNow(activeChatId);
    setIsSending(true);
    await sendMessage(activeChatId, trimmed);
    setIsSending(false);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleKeyDown = (e) => {
    if (
      e.key === 'Enter' &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing &&
      e.keyCode !== 229
    ) {
      e.preventDefault();
      handleSend();
    }
  };

  const formatTypingLabel = () => {
    if (typingNames.length === 1) {
      return `${typingNames[0]} is typing`;
    }
    if (typingNames.length === 2) {
      return `${typingNames[0]} and ${typingNames[1]} are typing`;
    }
    return `${typingNames.length} people are typing`;
  };

  const canSendFile = !isGroup && !isDeparted;

  const handleFilesSelected = async (fileList) => {
    if (!canSendFile || !fileList || fileList.length === 0) return;
    const file = fileList[0];
    if (file) {
      await sendFileOffer(activeChatId, file);
    }
  };

  const handleFileInputChange = async (e) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await handleFilesSelected(files);
    }
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    if (!canSendFile) return;
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      if (!isDragOver) setIsDragOver(true);
    }
  };

  const handleDragLeave = (e) => {
    if (!canSendFile) return;
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDragOver(false);
  };

  const handleDrop = async (e) => {
    if (!canSendFile) return;
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer?.files?.length > 0) {
      await handleFilesSelected(e.dataTransfer.files);
    }
  };

  return (
    <section
      aria-label={`Chat with ${chatTitle}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex flex-col flex-1 min-w-0 min-h-0 bg-[var(--color-bg)]"
    >
      {isDragOver && canSendFile && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-[var(--color-accent)] bg-[var(--color-accent-subtle)]/90"
        >
          <div className="text-center px-4">
            <Paperclip
              size={24}
              strokeWidth={1.75}
              className="mx-auto mb-2 text-[var(--color-accent)]"
            />
            <p className="font-display text-sm font-semibold text-[var(--color-text-primary)]">
              Drop file to send peer-to-peer
            </p>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Direct 1-on-1 transfer · Max 10 MB
            </p>
          </div>
        </div>
      )}
      {/* Chat header */}
      <header className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-bg)]/85 backdrop-blur-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveChat(null)}
            aria-label="Back to participants"
            title="Back"
            className="md:hidden shrink-0 p-1.5 -ml-1.5 rounded-lg text-[var(--color-text-body)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
          </button>

          {isGroup ? (
            <span className="shrink-0 flex items-center justify-center h-9 w-9 rounded-full bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] text-[var(--color-accent)]">
              <Users size={16} strokeWidth={1.75} />
            </span>
          ) : (
            <span className="relative shrink-0 flex items-center justify-center h-9 w-9 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] font-display text-xs font-semibold text-[var(--color-text-body)]">
              {chatTitle.charAt(0).toUpperCase()}
              {!isDeparted && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[var(--color-status-online)] ring-2 ring-[var(--color-bg)]"
                />
              )}
            </span>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold tracking-tight text-[var(--color-text-primary)] truncate">
                {chatTitle}
              </h2>
              {isGroup && !isDeparted && (
                <span className="hidden sm:inline-flex shrink-0 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-text-muted)]">
                  3+ Room
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--color-text-muted)] truncate">
              {isGroup ? (
                <span className="font-mono tabular-nums">
                  {participants.length} participants
                  {me?.id ? ` · You: ${me.id}` : ''}
                </span>
              ) : isDeparted ? (
                <span>
                  Left workspace ·{' '}
                  <span className="font-mono">ID: {departedPeer.id}</span>
                </span>
              ) : (
                <span>
                  Online ·{' '}
                  <span className="font-mono">
                    ID: {activePeer?.id || activeChatId}
                  </span>
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-1.5">
          <div className="md:hidden">
            <ThemeToggle />
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleCopyChat}
              aria-label={copiedChat ? 'Chat copied' : 'Copy chat'}
              title={copiedChat ? 'Copied chat' : 'Copy chat'}
              className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                copiedChat
                  ? 'border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)]'
                  : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)]'
              }`}
            >
              {copiedChat ? (
                <>
                  <Check size={14} strokeWidth={2} />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy size={14} strokeWidth={1.75} />
                  <span className="hidden sm:inline">Copy chat</span>
                </>
              )}
            </button>
          )}

          {isDeparted && (
            <button
              type="button"
              onClick={() => deleteChat(activeChatId)}
              aria-label="Delete chat"
              title="Delete chat"
              className="shrink-0 p-2 rounded-lg border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[#DF2616] dark:hover:text-[#F87171] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
            >
              <Trash2 size={16} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </header>

      {/* Messages area */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 dot-grid-bg opacity-45"
          style={{
            maskImage:
              'radial-gradient(ellipse 85% 80% at 50% 50%, #000 35%, transparent 100%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 85% 80% at 50% 50%, #000 35%, transparent 100%)',
          }}
        />

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="relative flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4"
        >
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-center px-4">
              <div className="max-w-xs rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 px-5 py-4">
                <p className="text-sm font-medium text-[var(--color-text-primary)]">
                  No messages yet
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)] leading-relaxed">
                  {isDeparted
                    ? `${chatTitle} left the workspace before any messages were sent.`
                    : isGroup
                      ? 'Send a message to everyone currently online.'
                      : `Start a direct conversation or share a 10 MB file with ${chatTitle}.`}
                </p>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, idx) => {
                const prev = messages[idx - 1];
                const next = messages[idx + 1];
                const isGroupedStart =
                  !prev ||
                  prev.kind === 'file' ||
                  msg.kind === 'file' ||
                  prev.fromId !== msg.fromId ||
                  Math.abs(
                    new Date(msg.timestamp).getTime() -
                      new Date(prev.timestamp).getTime()
                  ) >
                    2 * 60 * 1000;
                const isGroupedEnd =
                  !next ||
                  next.kind === 'file' ||
                  msg.kind === 'file' ||
                  next.fromId !== msg.fromId ||
                  Math.abs(
                    new Date(next.timestamp).getTime() -
                      new Date(msg.timestamp).getTime()
                  ) >
                    2 * 60 * 1000;

                return (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    chatId={activeChatId}
                    peerName={chatTitle}
                    isOwn={msg.fromId === me?.id}
                    showSenderName={isGroup}
                    isGroupedStart={isGroupedStart}
                    isGroupedEnd={isGroupedEnd}
                  />
                );
              })}

              {isDeparted && (
                <div
                  role="status"
                  className="my-4 flex items-center justify-center gap-3"
                >
                  <span className="h-px flex-1 max-w-16 bg-[var(--color-border)]" />
                  <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1 text-[11px] font-medium text-[var(--color-text-muted)]">
                    {chatTitle} left the workspace
                    {departedPeer?.leftAt
                      ? ` · ${new Date(departedPeer.leftAt).toLocaleTimeString(
                          [],
                          {
                            hour: '2-digit',
                            minute: '2-digit',
                          }
                        )}`
                      : ''}
                  </span>
                  <span className="h-px flex-1 max-w-16 bg-[var(--color-border)]" />
                </div>
              )}
            </>
          )}
        </div>

        {newMessagesCount > 0 && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label={`Jump to ${newMessagesCount} new ${
              newMessagesCount === 1 ? 'message' : 'messages'
            }`}
            style={{ boxShadow: 'var(--shadow-pill)' }}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] px-3.5 py-1.5 text-xs font-medium text-white border border-[var(--color-accent-border)] transition-colors cursor-pointer"
          >
            <span>
              {newMessagesCount} new{' '}
              {newMessagesCount === 1 ? 'message' : 'messages'}
            </span>
            <ArrowDown size={14} strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Footer: departed banner OR active composer */}
      {isDeparted ? (
        <footer className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 sm:px-6 py-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                {chatTitle} left the workspace
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">
                History remains readable until you delete this conversation.
              </p>
            </div>

            <button
              type="button"
              onClick={() => deleteChat(activeChatId)}
              aria-label={`Delete chat with ${chatTitle}`}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-elevated)] px-3 py-2 text-xs font-medium text-[#DF2616] dark:text-[#F87171] hover:border-[#F5C2BE] dark:hover:border-[#5E2323] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1515] transition-colors cursor-pointer"
            >
              <Trash2 size={14} strokeWidth={1.75} />
              <span>Delete chat</span>
            </button>
          </div>
        </footer>
      ) : (
        <footer className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-bg)] px-4 sm:px-6 py-3 space-y-2">
          {typingNames.length > 0 && (
            <div
              aria-live="polite"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] px-3 py-1 text-xs text-[var(--color-text-body)]"
            >
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] typing-dot-1" />
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] typing-dot-2" />
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] typing-dot-3" />
              </span>
              <span className="truncate max-w-[240px] sm:max-w-sm">
                {formatTypingLabel()}
              </span>
            </div>
          )}

          {sendError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-lg border border-[#F5C2BE] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B] dark:border-[#5E2323] dark:bg-[#2C1515] dark:text-[#FCA5A5]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle
                  size={14}
                  strokeWidth={1.75}
                  className="shrink-0 text-[#DF2616] dark:text-[#F87171]"
                />
                <span className="truncate">{sendError}</span>
              </div>
              <button
                type="button"
                onClick={clearSendError}
                aria-label="Dismiss error"
                className="shrink-0 p-0.5 rounded hover:bg-[#FEE2E2] dark:hover:bg-[#3F1D1D] text-[#991B1B] dark:text-[#FCA5A5] cursor-pointer"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            </div>
          )}

          <div
            style={{ boxShadow: 'var(--shadow-composer)' }}
            className="composer-dock flex items-end gap-1.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-elevated)] p-1.5 focus-within:border-[var(--color-accent)] focus-within:ring-2 focus-within:ring-[var(--color-focus-ring)]/25 transition-colors"
          >
            {canSendFile && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileInputChange}
                  aria-label="Choose file to send (max 10 MB)"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Send file (max 10 MB)"
                  title="Send file (max 10 MB)"
                  className="shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                >
                  <Paperclip size={17} strokeWidth={1.75} />
                </button>
              </>
            )}

            <div className="flex-1 min-w-0">
              <label htmlFor="message-composer" className="sr-only">
                Message {chatTitle}
              </label>
              <textarea
                ref={textareaRef}
                id="message-composer"
                rows={1}
                maxLength={4000}
                value={draft}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                onBlur={() => stopTypingNow(activeChatId)}
                placeholder={`Message ${chatTitle}…`}
                className="block w-full resize-none border-0 bg-transparent px-2.5 py-1.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] leading-5 max-h-[120px] overflow-hidden"
              />
            </div>

            <button
              type="button"
              onClick={handleSend}
              disabled={!draft.trim() || isSending}
              aria-label="Send message"
              className="shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-xl bg-[var(--color-accent-solid)] text-white hover:bg-[var(--color-accent-solid-hover)] disabled:bg-[var(--color-surface)] disabled:text-[var(--color-border-strong)] disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <SendHorizontal size={16} strokeWidth={1.75} />
            </button>
          </div>

          <div className="hidden sm:flex items-center justify-between gap-2 px-1 text-[11px] text-[var(--color-text-muted)]">
            <span>Enter to send · Shift+Enter for new line</span>
          </div>

          {draft.length > 3500 && (
            <div className="flex justify-end">
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  draft.length >= 4000
                    ? 'text-[#DF2616] dark:text-[#F87171]'
                    : 'text-[var(--color-text-muted)]'
                }`}
              >
                {draft.length}/4000
              </span>
            </div>
          )}
        </footer>
      )}
    </section>
  );
}
