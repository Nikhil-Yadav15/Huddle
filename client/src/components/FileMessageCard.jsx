import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  File,
  FileArchive,
  FileText,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import {
  SAFE_IMAGE_MIME_TYPES,
  formatBytes,
  formatSpeed,
} from '../lib/webrtcTransfer.js';

function pickFileIcon(mimeType) {
  if (SAFE_IMAGE_MIME_TYPES.has(mimeType) || mimeType?.startsWith('image/')) {
    return ImageIcon;
  }
  if (
    mimeType?.includes('zip') ||
    mimeType?.includes('tar') ||
    mimeType?.includes('compressed') ||
    mimeType?.includes('archive')
  ) {
    return FileArchive;
  }
  if (
    mimeType?.startsWith('text/') ||
    mimeType === 'application/pdf' ||
    mimeType === 'application/json'
  ) {
    return FileText;
  }
  return File;
}

export default function FileMessageCard({
  message,
  isOwn,
  formattedTime,
  peerName,
  onAccept,
  onDecline,
  onCancel,
}) {
  const [responding, setResponding] = useState(false);

  const Icon = pickFileIcon(message.mimeType);
  const totalSize = Number(message.size) || 0;
  const transferred = Number(message.bytesTransferred) || 0;
  const remaining =
    message.bytesRemaining !== undefined
      ? Number(message.bytesRemaining)
      : Math.max(0, totalSize - transferred);
  const progress = Math.max(0, Math.min(100, Number(message.progress) || 0));
  const speedText = formatSpeed(message.speedBps);
  const canPreviewImage =
    !isOwn &&
    message.status === 'completed' &&
    Boolean(message.blobUrl) &&
    SAFE_IMAGE_MIME_TYPES.has(message.mimeType);

  const handleAccept = () => {
    if (responding || message.status !== 'pending_acceptance') return;
    setResponding(true);
    onAccept();
  };

  const handleDecline = () => {
    if (responding || message.status !== 'pending_acceptance') return;
    setResponding(true);
    onDecline();
  };

  return (
    <div
      className={`min-w-0 w-full max-w-[min(82dvw,22rem)] sm:max-w-[24rem] rounded-xl px-3.5 py-3 border space-y-2.5 ${
        isOwn
          ? 'bg-[var(--color-accent-subtle)] border-[var(--color-accent-border)] text-[var(--color-text-primary)]'
          : 'bg-[var(--color-elevated)] border-[var(--color-border)] text-[var(--color-text-primary)]'
      }`}
    >
      {/* File metadata header */}
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="shrink-0 flex items-center justify-center h-9 w-9 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent)]">
          <Icon size={18} strokeWidth={1.75} />
        </span>

        <div className="min-w-0 flex-1">
          <p
            title={message.name}
            className="text-sm font-medium text-[var(--color-text-primary)] truncate"
          >
            {message.name}
          </p>
          <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
            <span className="font-mono tabular-nums">{formatBytes(totalSize)}</span>
            {formattedTime && (
              <time
                dateTime={new Date(message.timestamp).toISOString()}
                className="font-mono tabular-nums shrink-0"
              >
                {formattedTime}
              </time>
            )}
          </div>
        </div>
      </div>

      {/* Pending acceptance */}
      {message.status === 'pending_acceptance' && !isOwn && (
        <div className="space-y-2 pt-0.5">
          <p className="text-xs text-[var(--color-text-body)]">
            Direct file from {message.fromName || peerName} — accept to receive peer-to-peer.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={responding}
              onClick={handleAccept}
              aria-label={`Accept file ${message.name}`}
              className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] disabled:opacity-60 px-3 py-2 text-xs font-medium text-white transition-colors cursor-pointer"
            >
              <Check size={14} strokeWidth={2} />
              <span>Accept</span>
            </button>
            <button
              type="button"
              disabled={responding}
              onClick={handleDecline}
              aria-label={`Decline file ${message.name}`}
              className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-bg)] hover:border-[var(--color-border-strong)] disabled:opacity-60 px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] transition-colors cursor-pointer"
            >
              <X size={14} strokeWidth={1.75} />
              <span>Decline</span>
            </button>
          </div>
        </div>
      )}

      {message.status === 'pending_acceptance' && isOwn && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="text-xs text-[var(--color-text-muted)]">
            Waiting for {peerName || 'recipient'} to accept…
          </span>
          <button
            type="button"
            onClick={onCancel}
            aria-label={`Cancel sending ${message.name}`}
            className="min-h-9 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-body)] transition-colors cursor-pointer"
          >
            <X size={13} strokeWidth={1.75} />
            <span>Cancel</span>
          </button>
        </div>
      )}

      {/* Connecting */}
      {message.status === 'connecting' && (
        <div className="space-y-2 pt-0.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="h-full w-1/3 rounded-full bg-[var(--color-accent)] animate-pulse" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[var(--color-text-muted)]">
              Connecting peer-to-peer…
            </span>
            <button
              type="button"
              onClick={onCancel}
              aria-label={`Cancel transfer ${message.name}`}
              className="min-h-9 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-body)] transition-colors cursor-pointer"
            >
              <X size={13} strokeWidth={1.75} />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}

      {/* Active transfer progress */}
      {message.status === 'transferring' && (
        <div className="space-y-2 pt-0.5">
          <div
            role="progressbar"
            aria-label={`Transfer progress for ${message.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface)] border border-[var(--color-border)]"
          >
            <div
              className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 font-mono tabular-nums text-[11px] text-[var(--color-text-body)]">
              <span>
                {formatBytes(transferred)} {isOwn ? 'sent' : 'received'} ·{' '}
                {formatBytes(remaining)} left ({progress}%)
              </span>
              {speedText && (
                <span className="text-[var(--color-text-muted)]">
                  {' '}
                  · {speedText}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onCancel}
              aria-label={`Cancel transfer ${message.name}`}
              className="shrink-0 min-h-8 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-body)] transition-colors cursor-pointer"
            >
              <X size={13} strokeWidth={1.75} />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}

      {/* Completed */}
      {message.status === 'completed' && (
        <div className="space-y-2.5 pt-0.5">
          {canPreviewImage && (
            <img
              src={message.blobUrl}
              alt={message.name}
              className="max-h-56 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] object-contain"
            />
          )}

          {!isOwn && message.blobUrl ? (
            <a
              href={message.blobUrl}
              download={message.safeName || message.name}
              className="min-h-10 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] px-3.5 py-2 text-xs font-medium text-white transition-colors"
            >
              <Download size={14} strokeWidth={1.75} />
              <span>Download</span>
            </a>
          ) : (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-accent-on-subtle)]">
              <CheckCircle2 size={14} strokeWidth={1.75} />
              <span>
                Sent via P2P · {formatBytes(totalSize)}
                {message.verified ? ' · Verified' : ''}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Terminal non-completed states */}
      {(message.status === 'declined' ||
        message.status === 'cancelled' ||
        message.status === 'failed') && (
        <div className="flex items-start gap-1.5 text-xs text-[var(--color-text-muted)] pt-0.5">
          <AlertCircle
            size={14}
            strokeWidth={1.75}
            className={`shrink-0 mt-0.5 ${
              message.status === 'failed'
                ? 'text-[#DF2616] dark:text-[#F87171]'
                : 'text-[var(--color-text-muted)]'
            }`}
          />
          <span className="break-words">
            {message.status === 'declined'
              ? isOwn
                ? `${peerName || 'Recipient'} declined this file.`
                : 'You declined this file.'
              : message.status === 'cancelled'
                ? message.error || 'Transfer cancelled.'
                : message.error || 'File transfer failed.'}
          </span>
        </div>
      )}
    </div>
  );
}
