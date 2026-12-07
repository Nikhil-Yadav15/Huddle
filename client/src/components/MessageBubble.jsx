import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyTextToClipboard } from '../lib/clipboard.js';
import { useChatStore } from '../store/useChatStore.js';
import FileMessageCard from './FileMessageCard.jsx';

function formatTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function MessageBubble({
  message,
  chatId,
  peerName,
  isOwn,
  showSenderName,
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
        className={`animate-message-enter flex flex-col ${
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

  return (
    <div
      className={`group animate-message-enter flex flex-col ${
        isOwn ? 'items-end' : 'items-start'
      }`}
    >
      {showSenderName && !isOwn && (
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
          className={`min-w-0 max-w-[min(78dvw,calc(100%-2.75rem))] sm:max-w-[34rem] rounded-xl px-3.5 py-2.5 border ${
            isOwn
              ? 'bg-[var(--color-accent-subtle)] border-[var(--color-accent-border)] text-[var(--color-text-primary)]'
              : 'bg-[var(--color-elevated)] border-[var(--color-border)] text-[var(--color-text-primary)]'
          }`}
        >
          <p className="text-sm leading-relaxed text-[var(--color-text-primary)] break-words [overflow-wrap:anywhere] whitespace-pre-wrap">
            {message.text}
          </p>

          {formattedTime && (
            <div className="mt-1 flex justify-end">
              <time
                dateTime={new Date(message.timestamp).toISOString()}
                className="font-mono tabular-nums text-[11px] text-[var(--color-text-muted)]"
              >
                {formattedTime}
              </time>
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
