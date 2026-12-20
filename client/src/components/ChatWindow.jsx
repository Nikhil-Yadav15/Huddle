import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Mic,
  Paperclip,
  Pencil,
  Phone,
  Reply,
  Search,
  SendHorizontal,
  Trash2,
  Type,
  Users,
  Video,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard.js';
import { formatDateSeparator, getDateKey } from '../lib/formatters.js';
import { formatBytes } from '../lib/webrtcTransfer.js';
import { useChatStore } from '../store/useChatStore.js';
import AppearanceMenu from './AppearanceMenu.jsx';
import FormattingToolbar from './FormattingToolbar.jsx';
import ImageLightbox from './ImageLightbox.jsx';
import MessageBubble from './MessageBubble.jsx';
import VoiceRecorderBar from './VoiceRecorderBar.jsx';

const EMPTY_MESSAGES = [];
const EMPTY_TYPING = {};
const MAX_COMPOSER_HEIGHT = 136;
const MAX_BATCH_FILES = 5;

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
  const wallpaper = useChatStore((s) => s.wallpaper);
  const unreadDividerMsgId = useChatStore(
    (s) => s.unreadDividerByChat[s.activeChatId] || null
  );
  const messages = useChatStore(
    (s) => s.messagesByChat[s.activeChatId] || EMPTY_MESSAGES
  );
  const typingMap = useChatStore(
    (s) => s.typingByChat[s.activeChatId] || EMPTY_TYPING
  );
  const draft = useChatStore((s) => s.draftsByChat[s.activeChatId] ?? '');
  const replyingTo = useChatStore(
    (s) => s.replyingToByChat[s.activeChatId] || null
  );
  const editingMsg = useChatStore(
    (s) => s.editingByChat[s.activeChatId] || null
  );
  const sendError = useChatStore((s) => s.sendError);

  const setActiveChat = useChatStore((s) => s.setActiveChat);
  const deleteChat = useChatStore((s) => s.deleteChat);
  const setDraft = useChatStore((s) => s.setDraft);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const editMessage = useChatStore((s) => s.editMessage);
  const setEditingMessage = useChatStore((s) => s.setEditingMessage);
  const clearEditingMessage = useChatStore((s) => s.clearEditingMessage);
  const clearReplyingTo = useChatStore((s) => s.clearReplyingTo);
  const sendFileOffer = useChatStore((s) => s.sendFileOffer);
  const clearSendError = useChatStore((s) => s.clearSendError);
  const setSendError = useChatStore((s) => s.setSendError);
  const emitTypingStart = useChatStore((s) => s.emitTypingStart);
  const emitTypingStop = useChatStore((s) => s.emitTypingStop);
  const startCall = useChatStore((s) => s.startCall);
  const activeCall = useChatStore((s) => s.activeCall);
  const showToast = useChatStore((s) => s.showToast);

  const [isSending, setIsSending] = useState(false);
  const [copiedChat, setCopiedChat] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [newMessagesCount, setNewMessagesCount] = useState(0);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [confirmDeleteChat, setConfirmDeleteChat] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [formatBarOpen, setFormatBarOpen] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);

  // In-chat search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [msgSearchQuery, setMsgSearchQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const scrollRef = useRef(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const msgSearchInputRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const prevChatIdRef = useRef(null);
  const prevMessageCountRef = useRef(0);

  const isTypingRef = useRef(false);
  const lastTypingEmitRef = useRef(0);
  const typingIdleTimerRef = useRef(null);
  const copyChatTimerRef = useRef(null);
  const highlightTimerRef = useRef(null);
  const confirmDeleteTimerRef = useRef(null);

  const isGroup = activeChatId === 'everyone';
  const activePeer = !isGroup
    ? participants.find((p) => p.id === activeChatId)
    : null;
  const departedPeer =
    !isGroup && !activePeer ? departedPeers[activeChatId] : null;
  const isDeparted = Boolean(departedPeer);
  const canSendFile = !isGroup && !isDeparted;

  const chatTitle = isGroup
    ? 'Everyone'
    : activePeer?.name || departedPeer?.name || 'Conversation';
  const typingNames = Object.values(typingMap);

  const searchMatches = useMemo(() => {
    const q = msgSearchQuery.trim().toLowerCase();
    if (!searchOpen || !q) return [];
    const ids = [];
    for (const m of messages) {
      if (
        m &&
        !m.deleted &&
        m.kind !== 'file' &&
        m.kind !== 'system' &&
        typeof m.text === 'string' &&
        m.text.toLowerCase().includes(q)
      ) {
        ids.push(m.id);
      }
    }
    return ids;
  }, [messages, msgSearchQuery, searchOpen]);

  const activeMatchMsgId =
    searchMatches.length > 0
      ? searchMatches[activeMatchIdx % searchMatches.length]
      : null;

  const scrollToBottom = (behavior = 'auto') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
    setNewMessagesCount(0);
  };

  const jumpToMessage = (messageId) => {
    const container = scrollRef.current;
    if (!container || !messageId) return;
    const target = container.querySelector(
      `[data-msg-id="${CSS.escape(messageId)}"]`
    );
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedMsgId(null);
      highlightTimerRef.current = null;
    }, 1400);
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

  // Focus composer when entering reply or edit mode
  useEffect(() => {
    if (replyingTo || editingMsg) {
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }, [replyingTo, editingMsg]);

  // Reset state when switching chats
  useEffect(() => {
    const prevTarget = prevChatIdRef.current;
    if (prevTarget && prevTarget !== activeChatId) {
      stopTypingNow(prevTarget);
    }
    prevChatIdRef.current = activeChatId;
    prevMessageCountRef.current = messages.length;
    isNearBottomRef.current = true;
    setNewMessagesCount(0);
    setShowScrollBottom(false);
    setCopiedChat(false);
    setIsDragOver(false);
    setConfirmDeleteChat(false);
    setSearchOpen(false);
    setMsgSearchQuery('');
    setActiveMatchIdx(0);
    setHighlightedMsgId(null);
    setLightboxImage(null);
    setFormatBarOpen(false);
    setIsRecordingVoice(false);
    if (copyChatTimerRef.current) {
      clearTimeout(copyChatTimerRef.current);
      copyChatTimerRef.current = null;
    }
    if (confirmDeleteTimerRef.current) {
      clearTimeout(confirmDeleteTimerRef.current);
      confirmDeleteTimerRef.current = null;
    }

    requestAnimationFrame(() => {
      scrollToBottom('auto');
      syncTextareaHeight(textareaRef.current);
    });
  }, [activeChatId]);

  // Keep active match scrolled into view
  useEffect(() => {
    if (searchOpen && activeMatchMsgId) {
      const container = scrollRef.current;
      const target = container?.querySelector(
        `[data-msg-id="${CSS.escape(activeMatchMsgId)}"]`
      );
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeMatchMsgId, searchOpen]);

  // Reset match index when query changes
  useEffect(() => {
    setActiveMatchIdx(searchMatches.length > 0 ? searchMatches.length - 1 : 0);
  }, [msgSearchQuery, searchMatches.length]);

  // Ctrl+F inside active chat opens in-chat search
  useEffect(() => {
    const handleFindShortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        requestAnimationFrame(() => msgSearchInputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', handleFindShortcut);
    return () => window.removeEventListener('keydown', handleFindShortcut);
  }, []);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (typingIdleTimerRef.current) clearTimeout(typingIdleTimerRef.current);
      if (copyChatTimerRef.current) clearTimeout(copyChatTimerRef.current);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
      if (isTypingRef.current && prevChatIdRef.current) {
        emitTypingStop(prevChatIdRef.current);
      }
    };
  }, []);

  const handleCopyChat = async () => {
    const exportable = messages.filter((m) => m.kind !== 'system');
    if (exportable.length === 0) return;
    const transcript = exportable
      .map((msg) => {
        const time = msg.timestamp
          ? new Date(msg.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })
          : '';
        const sender =
          msg.fromId === me?.id ? `${me?.name || 'You'} (You)` : msg.fromName;
        const body = msg.deleted
          ? '[Message deleted]'
          : msg.kind === 'file'
            ? `[File: ${msg.name} (${formatBytes(msg.size)})]`
            : `${msg.text}${msg.editedAt ? ' (edited)' : ''}`;
        return `${time ? `[${time}] ` : ''}${sender}: ${body}`;
      })
      .join('\n');

    const ok = await copyTextToClipboard(transcript);
    if (!ok) return;

    setCopiedChat(true);
    showToast('Conversation copied to clipboard', 'success');
    if (copyChatTimerRef.current) clearTimeout(copyChatTimerRef.current);
    copyChatTimerRef.current = setTimeout(() => {
      setCopiedChat(false);
      copyChatTimerRef.current = null;
    }, 1500);
  };

  const handleDeleteChatClick = () => {
    if (!confirmDeleteChat) {
      setConfirmDeleteChat(true);
      if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
      confirmDeleteTimerRef.current = setTimeout(() => {
        setConfirmDeleteChat(false);
        confirmDeleteTimerRef.current = null;
      }, 3500);
      return;
    }
    deleteChat(activeChatId);
    showToast(`Deleted chat with ${chatTitle}`, 'info');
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
    } else if (latest?.kind !== 'system') {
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
    setShowScrollBottom(distanceFromBottom > 220);
    if (nearBottom && newMessagesCount > 0) {
      setNewMessagesCount(0);
    }
  };

  const handleInputChange = (e) => {
    const nextValue = e.target.value;
    setDraft(activeChatId, nextValue);
    if (sendError) clearSendError();

    if (editingMsg || !nextValue.trim()) {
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

    if (editingMsg) {
      if (trimmed === editingMsg.text.trim()) {
        clearEditingMessage(activeChatId);
        setIsSending(false);
        return;
      }
      await editMessage(activeChatId, editingMsg.id, trimmed);
    } else {
      await sendMessage(activeChatId, trimmed);
    }

    setIsSending(false);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleKeyDown = (e) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;

    if (e.key === 'Escape') {
      if (editingMsg) {
        e.preventDefault();
        e.stopPropagation();
        clearEditingMessage(activeChatId);
        return;
      }
      if (replyingTo) {
        e.preventDefault();
        e.stopPropagation();
        clearReplyingTo(activeChatId);
        return;
      }
    }

    // Classic chat power-user shortcut: Up arrow in empty composer edits last own text message
    if (e.key === 'ArrowUp' && !draft && !editingMsg && !isDeparted) {
      const lastOwnText = [...messages]
        .reverse()
        .find(
          (m) =>
            m.fromId === me?.id &&
            !m.deleted &&
            m.kind !== 'file' &&
            m.kind !== 'system'
        );
      if (lastOwnText) {
        e.preventDefault();
        setEditingMessage(activeChatId, lastOwnText);
      }
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFilesSelected = async (fileList) => {
    if (!canSendFile || !fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (files.length > MAX_BATCH_FILES) {
      setSendError(`You can send up to ${MAX_BATCH_FILES} files at a time.`);
    }
    for (const file of files.slice(0, MAX_BATCH_FILES)) {
      await sendFileOffer(activeChatId, file);
    }
  };

  const handlePaste = async (e) => {
    if (!canSendFile) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imageItems = items.filter((item) => item.kind === 'file' && item.type.startsWith('image/'));
    if (imageItems.length === 0) return;

    const files = imageItems
      .map((item, idx) => {
        const file = item.getAsFile();
        if (!file) return null;
        if (file.name && file.name !== 'image.png') return file;
        const ext = file.type.split('/')[1] || 'png';
        return new File([file], `pasted-image-${Date.now()}-${idx + 1}.${ext}`, {
          type: file.type,
        });
      })
      .filter(Boolean);

    if (files.length > 0) {
      e.preventDefault();
      await handleFilesSelected(files);
      showToast(
        files.length === 1
          ? 'Sending pasted image peer-to-peer…'
          : `Sending ${files.length} pasted images…`,
        'info'
      );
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

  const formatTypingLabel = () => {
    if (typingNames.length === 1) {
      return `${typingNames[0]} is typing`;
    }
    if (typingNames.length === 2) {
      return `${typingNames[0]} and ${typingNames[1]} are typing`;
    }
    return `${typingNames.length} people are typing`;
  };

  const cycleSearchMatch = (dir) => {
    if (searchMatches.length === 0) return;
    setActiveMatchIdx((prev) => {
      const len = searchMatches.length;
      return (prev + dir + len) % len;
    });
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
          className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-[var(--color-accent)] bg-[var(--color-accent-subtle)]/90 backdrop-blur-sm"
        >
          <div className="text-center px-4">
            <Paperclip
              size={24}
              strokeWidth={1.75}
              className="mx-auto mb-2 text-[var(--color-accent)]"
            />
            <p className="font-display text-sm font-semibold text-[var(--color-text-primary)]">
              Drop files to send peer-to-peer
            </p>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Direct 1-on-1 transfer · Up to 5 files · Max 10 MB each
            </p>
          </div>
        </div>
      )}

      {/* Chat header */}
      <header className="relative z-20 shrink-0 pt-[max(0.625rem,env(safe-area-inset-top))] md:pt-3 pb-3 pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] sm:px-5 border-b border-[var(--color-border)] bg-[var(--color-bg)]/90 backdrop-blur-md flex items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveChat(null)}
            aria-label="Back to participants"
            title="Back"
            className="md:hidden shrink-0 inline-flex h-9 w-9 items-center justify-center -ml-1.5 rounded-xl text-[var(--color-text-body)] hover:bg-[var(--color-surface)] active:bg-[var(--color-surface)] transition-colors cursor-pointer"
          >
            <ArrowLeft size={19} strokeWidth={1.75} />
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
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--color-bg)] ${
                    activePeer?.status === 'away'
                      ? 'bg-[var(--color-status-warn)]'
                      : 'bg-[var(--color-status-online)]'
                  }`}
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
                <span className="hidden sm:inline-flex shrink-0 rounded-full border border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-accent-on-subtle)]">
                  3+ Room
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--color-text-muted)] truncate">
              {typingNames.length > 0 ? (
                <span className="text-[var(--color-accent-on-subtle)] font-medium">
                  {formatTypingLabel()}…
                </span>
              ) : isGroup ? (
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
                  {activePeer?.status === 'away' ? (
                    <span className="font-medium text-[#9A6E0B] dark:text-[#FCD34D]">
                      Away
                    </span>
                  ) : (
                    'Online'
                  )}{' '}
                  ·{' '}
                  <span className="font-mono">
                    ID: {activePeer?.id || activeChatId}
                  </span>
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-1 sm:gap-1.5">
          {canSendFile && (
            <>
              <button
                type="button"
                disabled={Boolean(activeCall)}
                onClick={() => startCall(activeChatId, 'audio')}
                aria-label={`Start audio call with ${chatTitle}`}
                title={activeCall ? 'Already in a call' : 'Voice call'}
                className="shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-accent-on-subtle)] hover:border-[var(--color-accent-border)] hover:bg-[var(--color-accent-subtle)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Phone size={14} strokeWidth={1.85} />
              </button>
              <button
                type="button"
                disabled={Boolean(activeCall)}
                onClick={() => startCall(activeChatId, 'video')}
                aria-label={`Start video call with ${chatTitle}`}
                title={activeCall ? 'Already in a call' : 'Video call'}
                className="shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-accent-on-subtle)] hover:border-[var(--color-accent-border)] hover:bg-[var(--color-accent-subtle)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Video size={15} strokeWidth={1.85} />
              </button>
            </>
          )}

          <div className="md:hidden">
            <AppearanceMenu buttonClassName="h-8 w-8 rounded-lg border border-[var(--color-border)]" />
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    requestAnimationFrame(() => msgSearchInputRef.current?.focus());
                  } else {
                    setMsgSearchQuery('');
                  }
                  return next;
                });
              }}
              aria-label={searchOpen ? 'Close message search' : 'Search in chat'}
              title="Find in chat (Ctrl+F)"
              aria-pressed={searchOpen}
              className={`shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                searchOpen
                  ? 'border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)]'
                  : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)]'
              }`}
            >
              <Search size={14} strokeWidth={1.75} />
            </button>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleCopyChat}
              aria-label={copiedChat ? 'Chat copied' : 'Copy chat'}
              title={copiedChat ? 'Copied chat' : 'Copy chat'}
              className={`hidden sm:inline-flex shrink-0 h-8 items-center justify-center gap-1.5 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                copiedChat
                  ? 'border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)]'
                  : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)]'
              }`}
            >
              {copiedChat ? (
                <>
                  <Check size={14} strokeWidth={2} />
                  <span className="hidden sm:inline">Copied</span>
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
              onClick={handleDeleteChatClick}
              aria-label={confirmDeleteChat ? 'Confirm delete chat' : 'Delete chat'}
              title={confirmDeleteChat ? 'Click again to delete permanently' : 'Delete chat'}
              className={`shrink-0 inline-flex h-9 md:h-8 min-w-9 md:min-w-0 items-center justify-center gap-1 px-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                confirmDeleteChat
                  ? 'border-[#DF2616] bg-[#DF2616] text-white'
                  : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[#DF2616] dark:hover:text-[#F87171] hover:bg-[var(--color-surface)]'
              }`}
            >
              <Trash2 size={14} strokeWidth={1.75} />
              {confirmDeleteChat && <span className="hidden sm:inline">Confirm</span>}
            </button>
          )}
        </div>
      </header>

      {/* In-chat search bar */}
      {searchOpen && (
        <div className="shrink-0 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 sm:px-5 py-2 flex items-center gap-2">
          <Search
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="shrink-0 text-[var(--color-text-muted)]"
          />
          <input
            ref={msgSearchInputRef}
            type="text"
            enterKeyHint="search"
            value={msgSearchQuery}
            onChange={(e) => setMsgSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setSearchOpen(false);
                setMsgSearchQuery('');
              } else if (e.key === 'Enter') {
                e.preventDefault();
                cycleSearchMatch(e.shiftKey ? -1 : 1);
              }
            }}
            placeholder="Find in conversation…"
            aria-label="Find text in conversation"
            className="clean-input flex-1 min-w-0 bg-transparent text-base sm:text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
          />
          {msgSearchQuery.trim() && (
            <span className="shrink-0 font-mono tabular-nums text-[11px] text-[var(--color-text-muted)]">
              {searchMatches.length === 0
                ? '0 matches'
                : `${(activeMatchIdx % searchMatches.length) + 1}/${searchMatches.length}`}
            </span>
          )}
          <button
            type="button"
            disabled={searchMatches.length === 0}
            onClick={() => cycleSearchMatch(-1)}
            aria-label="Previous match"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-muted)] hover:bg-[var(--color-elevated)] hover:text-[var(--color-text-primary)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronUp size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            disabled={searchMatches.length === 0}
            onClick={() => cycleSearchMatch(1)}
            aria-label="Next match"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-muted)] hover:bg-[var(--color-elevated)] hover:text-[var(--color-text-primary)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronDown size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setMsgSearchQuery('');
            }}
            aria-label="Close search"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-muted)] hover:bg-[var(--color-elevated)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X size={14} strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* Messages area */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 wallpaper-${wallpaper || 'dots'} ${
            wallpaper === 'aurora' || wallpaper === 'clean'
              ? 'opacity-100'
              : 'opacity-50'
          }`}
          style={
            wallpaper === 'aurora' || wallpaper === 'clean'
              ? undefined
              : {
                  maskImage:
                    'radial-gradient(ellipse 90% 85% at 50% 50%, #000 40%, transparent 100%)',
                  WebkitMaskImage:
                    'radial-gradient(ellipse 90% 85% at 50% 50%, #000 40%, transparent 100%)',
                }
          }
        />

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          className="scroll-shadow relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4"
        >
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-center px-4">
              <div className="max-w-xs rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 px-5 py-4 space-y-1">
                <p className="font-display text-sm font-semibold text-[var(--color-text-primary)]">
                  No messages yet
                </p>
                <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                  {isDeparted
                    ? `${chatTitle} left the workspace before any messages were sent.`
                    : isGroup
                      ? 'Send a message to everyone currently online. Try reactions, replies, or **bold** text.'
                      : `Say hi to ${chatTitle}, paste a screenshot (Ctrl+V), or drop a 10 MB file directly.`}
                </p>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, idx) => {
                const prev = messages[idx - 1];
                const next = messages[idx + 1];
                const msgDateKey = getDateKey(msg.timestamp);
                const prevDateKey = prev ? getDateKey(prev.timestamp) : '';
                const showDateDivider = msgDateKey && msgDateKey !== prevDateKey;

                const isGroupedStart =
                  !prev ||
                  showDateDivider ||
                  prev.kind === 'file' ||
                  prev.kind === 'system' ||
                  msg.kind === 'file' ||
                  msg.kind === 'system' ||
                  prev.deleted ||
                  msg.deleted ||
                  prev.fromId !== msg.fromId ||
                  Math.abs(
                    new Date(msg.timestamp).getTime() -
                      new Date(prev.timestamp).getTime()
                  ) >
                    2 * 60 * 1000;

                const nextDateKey = next ? getDateKey(next.timestamp) : '';
                const isGroupedEnd =
                  !next ||
                  (nextDateKey && nextDateKey !== msgDateKey) ||
                  next.kind === 'file' ||
                  next.kind === 'system' ||
                  msg.kind === 'file' ||
                  msg.kind === 'system' ||
                  next.deleted ||
                  msg.deleted ||
                  next.fromId !== msg.fromId ||
                  Math.abs(
                    new Date(next.timestamp).getTime() -
                      new Date(msg.timestamp).getTime()
                  ) >
                    2 * 60 * 1000;

                return (
                  <div key={msg.id}>
                    {showDateDivider && (
                      <div className="my-4 first:mt-0 flex items-center justify-center">
                        <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)]/90 px-3 py-0.5 text-[11px] font-medium text-[var(--color-text-muted)] shadow-xs">
                          {formatDateSeparator(msg.timestamp)}
                        </span>
                      </div>
                    )}
                    {unreadDividerMsgId && msg.id === unreadDividerMsgId && (
                      <div
                        role="separator"
                        aria-label="New messages"
                        className="my-4 flex items-center gap-3"
                      >
                        <span className="h-px flex-1 bg-[var(--color-accent)]/60" />
                        <span className="shrink-0 rounded-full border border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-accent-on-subtle)]">
                          New messages
                        </span>
                        <span className="h-px flex-1 bg-[var(--color-accent)]/60" />
                      </div>
                    )}
                    <MessageBubble
                      message={msg}
                      chatId={activeChatId}
                      peerName={chatTitle}
                      isOwn={msg.fromId === me?.id}
                      showSenderName={isGroup}
                      isGroupedStart={isGroupedStart}
                      isGroupedEnd={isGroupedEnd}
                      isDeparted={isDeparted}
                      searchQuery={searchOpen ? msgSearchQuery.trim() : ''}
                      isActiveSearchMatch={searchOpen && msg.id === activeMatchMsgId}
                      isHighlighted={highlightedMsgId === msg.id}
                      onJumpToMessage={jumpToMessage}
                      onOpenImage={setLightboxImage}
                    />
                  </div>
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
                          { hour: '2-digit', minute: '2-digit' }
                        )}`
                      : ''}
                  </span>
                  <span className="h-px flex-1 max-w-16 bg-[var(--color-border)]" />
                </div>
              )}
            </>
          )}
        </div>

        {(newMessagesCount > 0 || showScrollBottom) && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            aria-label={
              newMessagesCount > 0
                ? `Jump to ${newMessagesCount} new ${
                    newMessagesCount === 1 ? 'message' : 'messages'
                  }`
                : 'Scroll to latest messages'
            }
            style={{ boxShadow: 'var(--shadow-pill)' }}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] px-3.5 py-1.5 text-xs font-medium text-white border border-[var(--color-accent-border)] transition-colors cursor-pointer"
          >
            {newMessagesCount > 0 ? (
              <span>
                {newMessagesCount} new{' '}
                {newMessagesCount === 1 ? 'message' : 'messages'}
              </span>
            ) : (
              <span>Latest</span>
            )}
            <ArrowDown size={14} strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Footer: departed banner OR active composer */}
      {isDeparted ? (
        <footer className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-surface)] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6 md:pb-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                {chatTitle} left the workspace
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">
                History and received files stay available until you delete this chat.
              </p>
            </div>

            <button
              type="button"
              onClick={handleDeleteChatClick}
              aria-label={
                confirmDeleteChat
                  ? `Confirm delete chat with ${chatTitle}`
                  : `Delete chat with ${chatTitle}`
              }
              className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                confirmDeleteChat
                  ? 'border-[#DF2616] bg-[#DF2616] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-elevated)] text-[#DF2616] dark:text-[#F87171] hover:border-[#F5C2BE] dark:hover:border-[#5E2323] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1515]'
              }`}
            >
              <Trash2 size={14} strokeWidth={1.75} />
              <span>{confirmDeleteChat ? 'Click again to delete' : 'Delete chat'}</span>
            </button>
          </div>
        </footer>
      ) : (
        <footer className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-bg)] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 md:py-3 space-y-2">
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

          {/* Reply / Edit banner */}
          {replyingTo && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)]/70 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <Reply
                  size={14}
                  strokeWidth={1.75}
                  className="shrink-0 text-[var(--color-accent)]"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[var(--color-accent-on-subtle)] truncate">
                    Replying to {replyingTo.fromId === me?.id ? 'yourself' : replyingTo.fromName}
                  </div>
                  <div className="text-xs text-[var(--color-text-muted)] truncate">
                    {replyingTo.kind === 'file' ? `📎 ${replyingTo.text}` : replyingTo.text}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => clearReplyingTo(activeChatId)}
                aria-label="Cancel reply"
                className="shrink-0 rounded-md p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-elevated)] cursor-pointer"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            </div>
          )}

          {editingMsg && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EED691] bg-[#FEF9EC] dark:border-[#5C4716] dark:bg-[#2A2210] px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <Pencil
                  size={13}
                  strokeWidth={1.75}
                  className="shrink-0 text-[#B98713] dark:text-[#FCD34D]"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#7A5608] dark:text-[#FCD34D]">
                    Editing message
                  </div>
                  <div className="text-xs text-[#7A5608]/80 dark:text-[#FCD34D]/75 truncate">
                    {editingMsg.text}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => clearEditingMessage(activeChatId)}
                aria-label="Cancel editing"
                className="shrink-0 rounded-md p-1 text-[#7A5608] dark:text-[#FCD34D] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            </div>
          )}

          {formatBarOpen && !isRecordingVoice && (
            <FormattingToolbar
              textareaRef={textareaRef}
              value={draft}
              onChange={(nextText) => setDraft(activeChatId, nextText)}
              onClose={() => setFormatBarOpen(false)}
            />
          )}

          {isRecordingVoice ? (
            <VoiceRecorderBar
              onSendVoiceNote={async (file) => {
                setIsRecordingVoice(false);
                await sendFileOffer(activeChatId, file);
              }}
              onCancel={() => setIsRecordingVoice(false)}
              onError={(msg) => setSendError(msg)}
            />
          ) : (
            <div
              style={{ boxShadow: 'var(--shadow-composer)' }}
              className="composer-dock flex items-end gap-1 rounded-2xl border border-[var(--color-border)] bg-[var(--color-elevated)] p-1.5 focus-within:border-[var(--color-accent)] focus-within:ring-2 focus-within:ring-[var(--color-focus-ring)]/25 transition-colors"
            >
              {canSendFile && !editingMsg && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFileInputChange}
                    aria-label="Choose files to send (max 10 MB each)"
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

              <button
                type="button"
                onClick={() => setFormatBarOpen((open) => !open)}
                aria-label={
                  formatBarOpen ? 'Hide formatting toolbar' : 'Show formatting toolbar'
                }
                aria-pressed={formatBarOpen}
                title="Formatting"
                className={`shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  formatBarOpen
                    ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)]'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)]'
                }`}
              >
                <Type size={16} strokeWidth={1.85} />
              </button>

              <div className="flex-1 min-w-0">
                <label htmlFor="message-composer" className="sr-only">
                  {editingMsg ? 'Edit message' : `Message ${chatTitle}`}
                </label>
                <textarea
                  ref={textareaRef}
                  id="message-composer"
                  rows={1}
                  maxLength={4000}
                  enterKeyHint={editingMsg ? 'done' : 'send'}
                  value={draft}
                  onChange={handleInputChange}
                  onKeyDown={handleKeyDown}
                  onPaste={handlePaste}
                  onBlur={() => stopTypingNow(activeChatId)}
                  placeholder={
                    editingMsg ? 'Update your message…' : `Message ${chatTitle}…`
                  }
                  className="block w-full resize-none border-0 bg-transparent px-2 py-2 sm:py-1.5 text-base sm:text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] leading-5 max-h-[136px] overflow-hidden"
                />
              </div>

              {!draft.trim() && canSendFile && !editingMsg ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormatBarOpen(false);
                    setIsRecordingVoice(true);
                  }}
                  aria-label="Record voice note"
                  title="Record voice note (P2P, up to 60s)"
                  className="shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-accent-on-subtle)] hover:bg-[var(--color-accent-subtle)] transition-colors cursor-pointer"
                >
                  <Mic size={17} strokeWidth={1.85} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!draft.trim() || isSending}
                  aria-label={editingMsg ? 'Save edit' : 'Send message'}
                  className="shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-xl bg-[var(--color-accent-solid)] text-white hover:bg-[var(--color-accent-solid-hover)] disabled:bg-[var(--color-surface)] disabled:text-[var(--color-border-strong)] disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {editingMsg ? (
                    <Check size={16} strokeWidth={2} />
                  ) : (
                    <SendHorizontal size={16} strokeWidth={1.75} />
                  )}
                </button>
              )}
            </div>
          )}

          <div className="hidden sm:flex items-center justify-between gap-2 px-1 text-[11px] text-[var(--color-text-muted)]">
            <span>
              {editingMsg
                ? 'Enter to save · Esc to cancel'
                : canSendFile
                  ? 'Enter to send · Shift+Enter newline · ↑ edit · Ctrl+V image'
                  : 'Enter to send · Shift+Enter newline · ↑ edit last'}
            </span>
            {draft.length > 3500 ? (
              <span
                className={`font-mono tabular-nums ${
                  draft.length >= 4000
                    ? 'text-[#DF2616] dark:text-[#F87171]'
                    : 'text-[var(--color-text-muted)]'
                }`}
              >
                {draft.length}/4000
              </span>
            ) : (
              <span className="font-mono text-[10px] opacity-75">
                **bold** *italic* `code`
              </span>
            )}
          </div>
        </footer>
      )}

      <ImageLightbox
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
      />
    </section>
  );
}
