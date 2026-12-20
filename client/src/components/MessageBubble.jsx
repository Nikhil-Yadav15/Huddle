import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  Pencil,
  Reply,
  SmilePlus,
  Trash2,
} from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard.js';
import {
  QUICK_REACTIONS,
  formatTime,
  isEmojiOnlyMessage,
  parseMessageBlocks,
  tokenizeInline,
} from '../lib/formatters.js';
import { useChatStore } from '../store/useChatStore.js';
import FileMessageCard from './FileMessageCard.jsx';
import LinkPreviewCard from './LinkPreviewCard.jsx';

const SWIPE_REPLY_THRESHOLD = 56;
const SWIPE_MAX_OFFSET = 76;
const SWIPE_EDGE_GUARD = 24;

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

function renderHighlightedText(text, searchQuery, isActiveMatch) {
  if (!searchQuery || !text) return text;
  const lower = text.toLowerCase();
  const q = searchQuery.toLowerCase();
  if (!lower.includes(q)) return text;

  const nodes = [];
  let start = 0;
  let idx = lower.indexOf(q, start);
  let key = 0;

  while (idx !== -1) {
    if (idx > start) {
      nodes.push(text.slice(start, idx));
    }
    nodes.push(
      <mark
        key={`m-${key++}`}
        className={`chat-match ${isActiveMatch ? 'chat-match-active' : ''}`}
      >
        {text.slice(idx, idx + q.length)}
      </mark>
    );
    start = idx + q.length;
    idx = lower.indexOf(q, start);
  }
  if (start < text.length) {
    nodes.push(text.slice(start));
  }
  return nodes;
}

function CodeBlock({ lang, content }) {
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyCode = async () => {
    const ok = await copyTextToClipboard(content);
    if (!ok) return;
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1400);
  };

  return (
    <div className="my-1.5 overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] dark:bg-[#0D110F]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[10px] font-mono text-[var(--color-text-muted)]">
        <span className="uppercase tracking-wider">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopyCode}
          aria-label={copiedCode ? 'Code copied' : 'Copy code block'}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:text-[var(--color-text-primary)] hover:bg-[var(--color-elevated)] transition-colors cursor-pointer"
        >
          {copiedCode ? (
            <>
              <Check size={11} strokeWidth={2} className="text-[var(--color-accent)]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy size={11} strokeWidth={1.75} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-2 font-mono text-xs leading-relaxed text-[var(--color-text-primary)]">
        <code>{content}</code>
      </pre>
    </div>
  );
}

function RichMessageBody({ text, searchQuery, isActiveMatch }) {
  const blocks = parseMessageBlocks(text);

  return blocks.map((block, bIdx) => {
    if (block.type === 'codeblock') {
      return (
        <CodeBlock key={`cb-${bIdx}`} lang={block.lang} content={block.content} />
      );
    }

    const tokens = tokenizeInline(block.content);
    return (
      <span
        key={`tb-${bIdx}`}
        className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
      >
        {tokens.map((tok, tIdx) => {
          const content = renderHighlightedText(
            tok.value,
            searchQuery,
            isActiveMatch
          );
          switch (tok.type) {
            case 'link':
              return (
                <a
                  key={tIdx}
                  href={tok.value}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--color-accent-on-subtle)] dark:text-[var(--color-accent)] underline decoration-current/40 underline-offset-2 hover:decoration-current break-all"
                >
                  {content}
                </a>
              );
            case 'code':
              return (
                <code
                  key={tIdx}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] dark:bg-[#0D110F] px-1.5 py-0.5 font-mono text-[12.5px] text-[var(--color-text-primary)]"
                >
                  {content}
                </code>
              );
            case 'bold':
              return (
                <strong key={tIdx} className="font-semibold">
                  {content}
                </strong>
              );
            case 'italic':
              return (
                <em key={tIdx} className="italic">
                  {content}
                </em>
              );
            case 'strike':
              return (
                <del key={tIdx} className="line-through opacity-75">
                  {content}
                </del>
              );
            default:
              return <span key={tIdx}>{content}</span>;
          }
        })}
      </span>
    );
  });
}

export default function MessageBubble({
  message,
  chatId,
  peerName,
  isOwn,
  showSenderName,
  isGroupedStart = true,
  isGroupedEnd = true,
  isDeparted = false,
  searchQuery = '',
  isActiveSearchMatch = false,
  isHighlighted = false,
  onJumpToMessage,
  onOpenImage,
}) {
  const [copied, setCopied] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [touchActionsOpen, setTouchActionsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const copyTimerRef = useRef(null);
  const confirmDeleteTimerRef = useRef(null);
  const rowRef = useRef(null);
  const pickerRef = useRef(null);
  const swipeTrackRef = useRef(null);
  const swipeIconRef = useRef(null);
  const swipeStateRef = useRef({
    active: false,
    locked: null, // 'x' | 'y' | null
    startX: 0,
    startY: 0,
    offset: 0,
    triggered: false,
  });
  const justSwipedRef = useRef(false);
  const swipeClickGuardTimerRef = useRef(null);

  const meId = useChatStore((s) => s.me?.id);
  const respondToFileOffer = useChatStore((s) => s.respondToFileOffer);
  const cancelFileTransfer = useChatStore((s) => s.cancelFileTransfer);
  const setReplyingTo = useChatStore((s) => s.setReplyingTo);
  const setEditingMessage = useChatStore((s) => s.setEditingMessage);
  const deleteMessage = useChatStore((s) => s.deleteMessage);
  const toggleReaction = useChatStore((s) => s.toggleReaction);

  const formattedTime = formatTime(message.timestamp);

  const firstLinkUrl = useMemo(() => {
    if (message.deleted || message.kind === 'file' || message.kind === 'system') {
      return null;
    }
    if (typeof message.text !== 'string' || !message.text.includes('http')) {
      return null;
    }
    const blocks = parseMessageBlocks(message.text);
    for (const block of blocks) {
      if (block.type !== 'text') continue;
      const tokens = tokenizeInline(block.content);
      const linkToken = tokens.find((t) => t.type === 'link');
      if (linkToken?.value) return linkToken.value;
    }
    return null;
  }, [message.deleted, message.kind, message.text]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      if (confirmDeleteTimerRef.current) {
        clearTimeout(confirmDeleteTimerRef.current);
      }
      if (swipeClickGuardTimerRef.current) {
        clearTimeout(swipeClickGuardTimerRef.current);
      }
    };
  }, []);

  const resetConfirmDelete = () => {
    setConfirmDelete(false);
    if (confirmDeleteTimerRef.current) {
      clearTimeout(confirmDeleteTimerRef.current);
      confirmDeleteTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!pickerOpen && !touchActionsOpen && !confirmDelete) return;
    const handleOutside = (e) => {
      if (rowRef.current && !rowRef.current.contains(e.target)) {
        setPickerOpen(false);
        setTouchActionsOpen(false);
        resetConfirmDelete();
      } else if (
        pickerOpen &&
        pickerRef.current &&
        !pickerRef.current.contains(e.target)
      ) {
        setPickerOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setPickerOpen(false);
        setTouchActionsOpen(false);
        resetConfirmDelete();
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [pickerOpen, touchActionsOpen, confirmDelete]);

  // Ephemeral system event pill (e.g., "Sam joined")
  if (message.kind === 'system') {
    return (
      <div className="my-3 flex items-center justify-center">
        <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)]/90 px-3 py-0.5 text-[11px] font-medium text-[var(--color-text-muted)]">
          {message.text}
          {formattedTime ? (
            <span className="font-mono opacity-75"> · {formattedTime}</span>
          ) : null}
        </span>
      </div>
    );
  }

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(
      message.kind === 'file' ? message.name : message.text
    );
    if (!ok) return;

    setCopied(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1500);
  };

  const reactionEntries = message.reactions
    ? Object.entries(message.reactions).filter(
        ([, list]) => Array.isArray(list) && list.length > 0
      )
    : [];

  const canInteract = !isDeparted && !message.deleted;

  const resetSwipeVisuals = (animate = true) => {
    const track = swipeTrackRef.current;
    const icon = swipeIconRef.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (track) {
      track.style.transition = animate && !reduced
        ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
        : 'none';
      track.style.transform = 'translateX(0px)';
    }
    if (icon) {
      icon.style.transition = animate && !reduced
        ? 'opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1), background-color 140ms ease, color 140ms ease'
        : 'none';
      icon.style.opacity = '0';
      icon.style.transform = 'translateY(-50%) scale(0.6)';
      icon.dataset.ready = 'false';
    }
  };

  const handleTouchStart = (e) => {
    if (!canInteract || e.touches.length !== 1) return;
    if (e.target.closest('a, button, pre, code')) return;
    const touch = e.touches[0];
    // Preserve iOS/browser left-edge swipe-back gesture
    if (touch.clientX < SWIPE_EDGE_GUARD) return;

    swipeStateRef.current = {
      active: true,
      locked: null,
      startX: touch.clientX,
      startY: touch.clientY,
      offset: 0,
      triggered: false,
    };

    if (swipeTrackRef.current) {
      swipeTrackRef.current.style.transition = 'none';
    }
    if (swipeIconRef.current) {
      swipeIconRef.current.style.transition = 'background-color 120ms ease, color 120ms ease';
    }
  };

  const handleTouchMove = (e) => {
    const st = swipeStateRef.current;
    if (!st.active || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - st.startX;
    const dy = touch.clientY - st.startY;

    if (!st.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx) || dx <= 0) {
        st.locked = 'y';
        st.active = false;
        return;
      }
      st.locked = 'x';
    }

    if (st.locked !== 'x') return;

    // Soft rubber-band resistance after 48px
    const raw = Math.max(0, dx);
    const offset =
      raw <= 48
        ? raw
        : Math.min(SWIPE_MAX_OFFSET, 48 + (raw - 48) * 0.35);
    st.offset = offset;

    const progress = Math.min(1, offset / SWIPE_REPLY_THRESHOLD);
    const ready = offset >= SWIPE_REPLY_THRESHOLD;

    if (ready && !st.triggered) {
      st.triggered = true;
      navigator.vibrate?.(12);
    } else if (!ready && st.triggered) {
      st.triggered = false;
    }

    const track = swipeTrackRef.current;
    if (track) {
      track.style.transform = `translateX(${offset}px)`;
    }
    const icon = swipeIconRef.current;
    if (icon) {
      icon.style.opacity = String(Math.min(1, progress * 1.1));
      icon.style.transform = `translateY(-50%) scale(${0.6 + progress * (ready ? 0.5 : 0.4)})`;
      icon.dataset.ready = ready ? 'true' : 'false';
    }
  };

  const handleTouchEnd = () => {
    const st = swipeStateRef.current;
    if (!st.active) return;

    const wasHorizontal = st.locked === 'x' && st.offset > 6;
    const shouldReply = st.triggered;
    st.active = false;
    st.locked = null;
    st.offset = 0;
    st.triggered = false;

    resetSwipeVisuals(true);

    if (wasHorizontal) {
      justSwipedRef.current = true;
      if (swipeClickGuardTimerRef.current) {
        clearTimeout(swipeClickGuardTimerRef.current);
      }
      swipeClickGuardTimerRef.current = setTimeout(() => {
        justSwipedRef.current = false;
        swipeClickGuardTimerRef.current = null;
      }, 280);
    }

    if (shouldReply) {
      resetConfirmDelete();
      setTouchActionsOpen(false);
      setPickerOpen(false);
      setReplyingTo(chatId, message);
    }
  };

  const swipeReplyIndicator = canInteract && (
    <span
      ref={swipeIconRef}
      aria-hidden="true"
      data-ready="false"
      style={{
        opacity: 0,
        transform: 'translateY(-50%) scale(0.6)',
      }}
      className="pointer-events-none [@media(hover:hover)]:hidden absolute left-0 top-1/2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-elevated)] text-[var(--color-text-muted)] shadow-sm data-[ready=true]:border-[var(--color-accent-solid)] data-[ready=true]:bg-[var(--color-accent-solid)] data-[ready=true]:text-white"
    >
      <Reply size={15} strokeWidth={2} />
    </span>
  );

  const handleBubbleTap = (e) => {
    if (!canInteract) return;
    if (justSwipedRef.current) return;
    // Don't hijack clicks on links, buttons, images, or text selection
    if (e.target.closest('a, button, pre, code')) return;
    if (window.getSelection?.()?.toString()) return;
    // Only toggle tap toolbar on touch/no-hover devices
    if (window.matchMedia?.('(hover: hover)').matches) return;
    setTouchActionsOpen((prev) => {
      const next = !prev;
      if (!next) {
        setPickerOpen(false);
        resetConfirmDelete();
      }
      return next;
    });
  };

  const renderActionButtons = (isMobileBar) => (
    <>
      {!isMobileBar && (
        <button
          type="button"
          onClick={() => setPickerOpen((o) => !o)}
          aria-label="Add reaction"
          title="React"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
        >
          <SmilePlus size={13} strokeWidth={1.75} />
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          setReplyingTo(chatId, message);
          setTouchActionsOpen(false);
          setPickerOpen(false);
        }}
        aria-label="Reply to message"
        title="Reply"
        className={`inline-flex items-center justify-center rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer ${
          isMobileBar ? 'h-9 w-9' : 'h-6 w-6'
        }`}
      >
        <Reply size={isMobileBar ? 16 : 13} strokeWidth={1.75} />
      </button>

      {message.kind !== 'file' && (
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Message copied' : 'Copy message'}
          title={copied ? 'Copied' : 'Copy'}
          className={`inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${
            isMobileBar ? 'h-9 w-9' : 'h-6 w-6'
          } ${
            copied
              ? 'text-[var(--color-accent)] bg-[var(--color-accent-subtle)]'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)]'
          }`}
        >
          {copied ? (
            <Check size={isMobileBar ? 15 : 12} strokeWidth={2.2} />
          ) : (
            <Copy size={isMobileBar ? 15 : 12} strokeWidth={1.75} />
          )}
        </button>
      )}

      {isOwn && message.kind !== 'file' && (
        <button
          type="button"
          onClick={() => {
            setEditingMessage(chatId, message);
            setTouchActionsOpen(false);
            setPickerOpen(false);
          }}
          aria-label="Edit message"
          title="Edit"
          className={`inline-flex items-center justify-center rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer ${
            isMobileBar ? 'h-9 w-9' : 'h-6 w-6'
          }`}
        >
          <Pencil size={isMobileBar ? 15 : 12} strokeWidth={1.75} />
        </button>
      )}

      {isOwn && message.kind !== 'file' && (
        <button
          type="button"
          onClick={() => {
            if (!confirmDelete) {
              setConfirmDelete(true);
              if (confirmDeleteTimerRef.current) {
                clearTimeout(confirmDeleteTimerRef.current);
              }
              confirmDeleteTimerRef.current = setTimeout(() => {
                setConfirmDelete(false);
                confirmDeleteTimerRef.current = null;
              }, 3500);
              return;
            }
            resetConfirmDelete();
            setTouchActionsOpen(false);
            setPickerOpen(false);
            deleteMessage(chatId, message.id);
          }}
          aria-label={confirmDelete ? 'Confirm delete message' : 'Delete message'}
          title={confirmDelete ? 'Click again to delete' : 'Delete'}
          className={`inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 rounded-full transition-colors cursor-pointer ${
            confirmDelete
              ? isMobileBar
                ? 'h-9 px-3 bg-[#DF2616] text-white text-xs font-medium'
                : 'h-6 px-2 bg-[#DF2616] text-white text-[11px] font-medium'
              : isMobileBar
                ? 'h-9 w-9 text-[var(--color-text-muted)] hover:text-[#DF2616] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1515]'
                : 'h-6 w-6 text-[var(--color-text-muted)] hover:text-[#DF2616] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1515]'
          }`}
        >
          <Trash2 size={isMobileBar ? 15 : 12} strokeWidth={1.75} />
          {confirmDelete && <span>Delete?</span>}
        </button>
      )}
    </>
  );

  const actionToolbar = canInteract && (
    <div
      ref={pickerRef}
      className={`hidden [@media(hover:hover)]:flex relative shrink-0 items-center gap-0.5 rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)]/95 p-0.5 backdrop-blur-sm transition-opacity ${
        pickerOpen || copied || confirmDelete
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto'
      }`}
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      {renderActionButtons(false)}

      {pickerOpen && (
        <div
          role="group"
          aria-label="Quick reactions"
          style={{ boxShadow: 'var(--shadow-float)' }}
          className={`absolute bottom-full mb-1.5 z-30 flex items-center gap-0.5 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-elevated)] px-1.5 py-1 max-w-[calc(100vw-2rem)] ${
            isOwn ? 'right-0' : 'left-0'
          }`}
        >
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                toggleReaction(chatId, message.id, emoji);
                setPickerOpen(false);
              }}
              aria-label={`React with ${emoji}`}
              className="flex h-7 w-7 items-center justify-center rounded-full text-base transition-transform hover:scale-125 hover:bg-[var(--color-surface)] cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const mobileActionDrawer = canInteract && touchActionsOpen && (
    <div
      className={`mt-1.5 flex [@media(hover:hover)]:hidden flex-col gap-1.5 max-w-full ${
        isOwn ? 'items-end' : 'items-start'
      } ${showSenderName && !isOwn ? 'pl-9' : ''}`}
    >
      {/* Quick emoji reaction row right on tap */}
      <div
        role="group"
        aria-label="Quick reactions"
        style={{ boxShadow: 'var(--shadow-float)' }}
        className="flex flex-wrap items-center gap-0.5 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-elevated)] px-1.5 py-1 max-w-[calc(100vw-2rem)]"
      >
        {QUICK_REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              toggleReaction(chatId, message.id, emoji);
              setTouchActionsOpen(false);
              setPickerOpen(false);
            }}
            aria-label={`React with ${emoji}`}
            className="flex h-9 w-9 items-center justify-center rounded-full text-lg active:scale-110 active:bg-[var(--color-surface)] transition-transform cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Action buttons row (reply, copy, edit, delete) */}
      <div
        style={{ boxShadow: 'var(--shadow-card)' }}
        className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] px-1.5 py-0.5 max-w-[calc(100vw-2rem)]"
      >
        {renderActionButtons(true)}
      </div>
    </div>
  );

  const reactionsRow = reactionEntries.length > 0 && (
    <div
      className={`mt-1 flex flex-wrap items-center gap-1 ${
        isOwn ? 'justify-end' : 'justify-start'
      }`}
    >
      {reactionEntries.map(([emoji, users]) => {
        const iReacted = users.some((u) => u.userId === meId);
        const tooltip = users.map((u) => (u.userId === meId ? 'You' : u.userName)).join(', ');
        return (
          <button
            key={emoji}
            type="button"
            disabled={isDeparted}
            onClick={() => toggleReaction(chatId, message.id, emoji)}
            title={tooltip}
            aria-label={`${emoji} ${users.length} (${tooltip})`}
            aria-pressed={iReacted}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer disabled:cursor-default ${
              iReacted
                ? 'border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)]'
                : 'border-[var(--color-border)] bg-[var(--color-elevated)] text-[var(--color-text-body)] hover:border-[var(--color-border-strong)]'
            }`}
          >
            <span className="text-xs leading-none">{emoji}</span>
            <span className="font-mono tabular-nums text-[10px] leading-none">
              {users.length}
            </span>
          </button>
        );
      })}
    </div>
  );

  if (message.kind === 'file') {
    return (
      <div
        ref={rowRef}
        data-msg-id={message.id}
        className={`relative group animate-message-enter mt-3 first:mt-0 flex flex-col touch-pan-y ${
          isOwn ? 'items-end' : 'items-start'
        }`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {swipeReplyIndicator}
        <div
          ref={swipeTrackRef}
          className={`flex items-center gap-1.5 max-w-full will-change-transform ${
            isOwn ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          <div
            onClick={handleBubbleTap}
            className={`min-w-0 max-w-full ${
              isHighlighted ? 'rounded-2xl animate-reply-highlight' : ''
            } ${touchActionsOpen ? 'ring-2 ring-[var(--color-accent)]/60 rounded-2xl' : ''}`}
          >
            <FileMessageCard
              message={message}
              isOwn={isOwn}
              formattedTime={formattedTime}
              peerName={peerName}
              onAccept={() => respondToFileOffer(chatId, message.transferId, true)}
              onDecline={() => respondToFileOffer(chatId, message.transferId, false)}
              onCancel={() => cancelFileTransfer(chatId, message.transferId)}
              onOpenImage={onOpenImage}
            />
          </div>
          {actionToolbar}
        </div>
        {reactionsRow}
        {mobileActionDrawer}
      </div>
    );
  }

  // Deleted / unsent message
  if (message.deleted) {
    return (
      <div
        data-msg-id={message.id}
        className={`animate-message-enter flex flex-col ${
          isGroupedStart ? 'mt-3 first:mt-0' : 'mt-1'
        } ${isOwn ? 'items-end' : 'items-start'}`}
      >
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/70 px-3.5 py-2 text-xs italic text-[var(--color-text-muted)]">
          {isOwn ? 'You deleted this message' : `${message.fromName} deleted this message`}
          {formattedTime && (
            <span className="ml-2 not-italic font-mono text-[10px] opacity-75">
              {formattedTime}
            </span>
          )}
        </div>
      </div>
    );
  }

  const emojiOnly = !message.replyTo && isEmojiOnlyMessage(message.text);

  const ownCorners = `${isGroupedStart ? 'rounded-tr-2xl' : 'rounded-tr-md'} ${
    isGroupedEnd ? 'rounded-br-2xl' : 'rounded-br-md'
  } rounded-l-2xl`;
  const peerCorners = `${isGroupedStart ? 'rounded-tl-2xl' : 'rounded-tl-md'} ${
    isGroupedEnd ? 'rounded-bl-2xl' : 'rounded-bl-md'
  } rounded-r-2xl`;

  const receiptIcon =
    isOwn &&
    (chatId === 'everyone' ? (
      <Check
        size={12}
        strokeWidth={1.75}
        aria-label="Sent"
        className="text-[var(--color-text-muted)]"
      />
    ) : message.status === 'read' ? (
      <CheckCheck
        size={12}
        strokeWidth={1.9}
        aria-label="Read"
        className="text-[var(--color-accent)]"
      />
    ) : message.status === 'delivered' ? (
      <CheckCheck
        size={12}
        strokeWidth={1.75}
        aria-label="Delivered"
        className="text-[var(--color-text-muted)]"
      />
    ) : (
      <Check
        size={12}
        strokeWidth={1.75}
        aria-label="Sent"
        className="text-[var(--color-text-muted)]"
      />
    ));

  return (
    <div
      ref={rowRef}
      data-msg-id={message.id}
      className={`relative group animate-message-enter flex flex-col touch-pan-y ${
        isGroupedStart ? 'mt-3 first:mt-0' : 'mt-1'
      } ${isOwn ? 'items-end' : 'items-start'}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {swipeReplyIndicator}
      {showSenderName && !isOwn && isGroupedStart && (
        <div className="mb-1 pl-9 flex items-center gap-1.5 max-w-[82%]">
          <span className="text-xs font-medium text-[var(--color-accent-on-subtle)] truncate">
            {message.fromName}
          </span>
          {message.fromId && (
            <span className="shrink-0 font-mono text-[10px] text-[var(--color-text-muted)]">
              {message.fromId}
            </span>
          )}
        </div>
      )}

      <div
        ref={swipeTrackRef}
        className={`flex items-end gap-2 max-w-full will-change-transform ${
          isOwn ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {/* Group chat sender avatar */}
        {showSenderName && !isOwn && (
          <div className="w-7 shrink-0">
            {isGroupedEnd && (
              <span
                title={message.fromName}
                className={`flex h-7 w-7 items-center justify-center rounded-full border font-display text-[11px] font-semibold ${getAvatarTone(
                  message.fromId
                )}`}
              >
                {message.fromName?.charAt(0).toUpperCase() || '?'}
              </span>
            )}
          </div>
        )}

        <div
          className={`flex items-center gap-1.5 min-w-0 max-w-full ${
            isOwn ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          {emojiOnly ? (
            <div
              onClick={handleBubbleTap}
              className={`px-1 py-0.5 cursor-pointer [@media(hover:hover)]:cursor-default ${
                isHighlighted ? 'rounded-xl animate-reply-highlight' : ''
              } ${touchActionsOpen ? 'rounded-xl ring-2 ring-[var(--color-accent)]/60' : ''}`}
            >
              <div className="text-4xl leading-tight select-text">{message.text}</div>
              {formattedTime && (
                <div
                  className={`mt-0.5 flex items-center gap-1 ${
                    isOwn ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <time
                    dateTime={new Date(message.timestamp).toISOString()}
                    className="font-mono tabular-nums text-[10px] text-[var(--color-text-muted)]"
                  >
                    {formattedTime}
                  </time>
                  {receiptIcon}
                </div>
              )}
            </div>
          ) : (
            <div
              onClick={handleBubbleTap}
              style={{ boxShadow: 'var(--shadow-card)' }}
              className={`min-w-0 max-w-[min(82dvw,34rem)] sm:max-w-[36rem] px-3.5 py-2 border transition-shadow cursor-pointer [@media(hover:hover)]:cursor-default ${
                isHighlighted ? 'animate-reply-highlight' : ''
              } ${touchActionsOpen ? 'ring-2 ring-[var(--color-accent)]/60' : ''} ${
                isOwn
                  ? `${ownCorners} bg-[var(--color-accent-subtle)] border-[var(--color-accent-border)] text-[var(--color-text-primary)]`
                  : `${peerCorners} bg-[var(--color-elevated)] border-[var(--color-border)] text-[var(--color-text-primary)]`
              }`}
            >
              {/* Quoted reply snippet */}
              {message.replyTo && (
                <button
                  type="button"
                  onClick={() => onJumpToMessage?.(message.replyTo.id)}
                  className="mb-1.5 w-full flex flex-col items-start rounded-lg border-l-2 border-[var(--color-accent)] bg-[var(--color-bg)]/70 dark:bg-black/25 px-2.5 py-1.5 text-left hover:bg-[var(--color-bg)] transition-colors cursor-pointer"
                >
                  <span className="text-[11px] font-semibold text-[var(--color-accent-on-subtle)] truncate max-w-full">
                    {message.replyTo.fromId === meId
                      ? 'You'
                      : message.replyTo.fromName}
                  </span>
                  <span className="text-xs text-[var(--color-text-muted)] truncate max-w-full">
                    {message.replyTo.kind === 'file'
                      ? `📎 ${message.replyTo.text}`
                      : message.replyTo.text}
                  </span>
                </button>
              )}

              <div className="text-sm leading-relaxed text-[var(--color-text-primary)]">
                <RichMessageBody
                  text={message.text}
                  searchQuery={searchQuery}
                  isActiveMatch={isActiveSearchMatch}
                />
              </div>

              {formattedTime && (
                <div className="mt-1 flex items-center justify-end gap-1.5">
                  {message.editedAt && (
                    <span className="text-[10px] text-[var(--color-text-muted)]">
                      edited
                    </span>
                  )}
                  <time
                    dateTime={new Date(message.timestamp).toISOString()}
                    className="font-mono tabular-nums text-[10px] text-[var(--color-text-muted)]"
                  >
                    {formattedTime}
                  </time>
                  {receiptIcon}
                </div>
              )}
            </div>
          )}

          {actionToolbar}
        </div>
      </div>

      {firstLinkUrl && (
        <div
          className={`mt-1.5 max-w-[min(82dvw,22rem)] sm:max-w-sm w-full ${
            showSenderName && !isOwn ? 'pl-9' : ''
          }`}
        >
          <LinkPreviewCard url={firstLinkUrl} />
        </div>
      )}

      {reactionsRow && (
        <div className={showSenderName && !isOwn ? 'pl-9' : ''}>{reactionsRow}</div>
      )}

      {mobileActionDrawer}
    </div>
  );
}
