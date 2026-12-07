import { useEffect, useRef, useState } from 'react';
import { Check, CheckCheck, Copy } from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard.js';
import { useChatStore } from '../store/useChatStore.js';
import FileMessageCard from './FileMessageCard.jsx';

const URL_REGEX = /(https?:\/\/[^\s<>"']+)/g;

function formatTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderMessageText(text) {
  if (typeof text !== 'string' || !text.includes('http')) {
    return text;
  }
  const parts = text.split(URL_REGEX);
  return parts.map((part, idx) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-current/45 underline-offset-2 hover:decoration-current break-all"
        >
          {part}
        </a>
      );
    }
    return part;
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
}) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);
  const formattedTime = formatTime(message.timestamp);

  const respondToFileOffer = useChatStore((s) => s.respondToFileOffer);
  const cancelFileTransfer = useChatStore((s) => s.cancelFileTransfer);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(message.text);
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

  if (message.kind === 'file') {
    return (
      <div
        className={`animate-message-enter mt-3 first:mt-0 flex flex-col ${
          isOwn ? 'items-end' : 'items-start'
        }`}
      >
        <FileMessageCard
          message={message}
          isOwn={isOwn}
          formattedTime={formattedTime}
          peerName={peerName}
          onAccept={() => respondToFileOffer(chatId, message.transferId, true)}
          onDecline={() => respondToFileOffer(chatId, message.transferId, false)}
          onCancel={() => cancelFileTransfer(chatId, message.transferId)}
        />
      </div>
    );
  }

  const ownCorners = `${isGroupedStart ? 'rounded-tr-2xl' : 'rounded-tr-md'} ${
    isGroupedEnd ? 'rounded-br-2xl' : 'rounded-br-md'
  } rounded-l-2xl`;
  const peerCorners = `${isGroupedStart ? 'rounded-tl-2xl' : 'rounded-tl-md'} ${
    isGroupedEnd ? 'rounded-bl-2xl' : 'rounded-bl-md'
  } rounded-r-2xl`;

  return (
    <div
      className={`group animate-message-enter flex flex-col ${
        isGroupedStart ? 'mt-3 first:mt-0' : 'mt-1'
      } ${isOwn ? 'items-end' : 'items-start'}`}
    >
      {showSenderName && !isOwn && isGroupedStart && (
        <div className="mb-1 px-1 flex items-center gap-1.5 max-w-[82%]">
          <span className="text-xs font-medium text-[var(--color-accent-on-subtle)] truncate">
            {message.fromName}
          </span>
          {message.fromId && (
            <span className="shrink-0 font-mono text-[11px] text-[var(--color-text-muted)]">
              {message.fromId}
            </span>
          )}
        </div>
      )}

      <div
        className={`flex items-center gap-1.5 max-w-full ${
          isOwn ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        <div
          style={{ boxShadow: 'var(--shadow-card)' }}
          className={`min-w-0 max-w-[min(78dvw,calc(100%-2.75rem))] sm:max-w-[34rem] px-3.5 py-2 border ${
            isOwn
              ? `${ownCorners} bg-[var(--color-accent-subtle)] border-[var(--color-accent-border)] text-[var(--color-text-primary)]`
              : `${peerCorners} bg-[var(--color-elevated)] border-[var(--color-border)] text-[var(--color-text-primary)]`
          }`}
        >
          <p className="text-sm leading-relaxed text-[var(--color-text-primary)] break-words [overflow-wrap:anywhere] whitespace-pre-wrap">
            {renderMessageText(message.text)}
          </p>

          {formattedTime && (
            <div className="mt-1 flex items-center justify-end gap-1">
              <time
                dateTime={new Date(message.timestamp).toISOString()}
                className="font-mono tabular-nums text-[10px] text-[var(--color-text-muted)]"
              >
                {formattedTime}
              </time>
              {isOwn &&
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
                ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Message copied' : 'Copy message'}
          title={copied ? 'Copied' : 'Copy message'}
          className={`shrink-0 inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[11px] font-medium transition-opacity cursor-pointer ${
            copied
              ? 'opacity-100 border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)]'
              : 'opacity-80 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-elevated)]'
          }`}
        >
          {copied ? (
            <>
              <Check size={12} strokeWidth={2} />
              <span>Copied</span>
            </>
          ) : (
            <Copy size={13} strokeWidth={1.75} />
          )}
        </button>
      </div>
    </div>
  );
}
