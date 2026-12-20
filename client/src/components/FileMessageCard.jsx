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
  Maximize2,
  Mic,
  X,
} from 'lucide-react';
import { formatEta } from '../lib/formatters.js';
import {
  SAFE_IMAGE_MIME_TYPES,
  formatBytes,
  formatSpeed,
  isSafeAudioMimeType,
} from '../lib/webrtcTransfer.js';
import VoiceMessagePlayer from './VoiceMessagePlayer.jsx';

function pickFileMeta(mimeType) {
  if (isSafeAudioMimeType(mimeType)) {
    return {
      Icon: Mic,
      tone: 'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)] border-[var(--color-accent-border)]',
    };
  }
  if (SAFE_IMAGE_MIME_TYPES.has(mimeType) || mimeType?.startsWith('image/')) {
    return {
      Icon: ImageIcon,
      tone: 'bg-[#E8FCF3] text-[#045C3E] border-[#8CE9C4] dark:bg-[#0D2D20] dark:text-[#6BFFBE] dark:border-[#1C704E]',
    };
  }
  if (
    mimeType?.includes('zip') ||
    mimeType?.includes('tar') ||
    mimeType?.includes('compressed') ||
    mimeType?.includes('archive')
  ) {
    return {
      Icon: FileArchive,
      tone: 'bg-[#FEF9EC] text-[#854D0E] border-[#FDE68A] dark:bg-[#2A2210] dark:text-[#FCD34D] dark:border-[#5C4716]',
    };
  }
  if (
    mimeType?.startsWith('text/') ||
    mimeType === 'application/pdf' ||
    mimeType === 'application/json'
  ) {
    return {
      Icon: FileText,
      tone: 'bg-[#F0F9FF] text-[#075985] border-[#BAE6FD] dark:bg-[#132330] dark:text-[#7DD3FC] dark:border-[#1E3B52]',
    };
  }
  return {
    Icon: File,
    tone: 'bg-[var(--color-surface)] text-[var(--color-accent)] border-[var(--color-border)]',
  };
}

export default function FileMessageCard({
  message,
  isOwn,
  formattedTime,
  peerName,
  onAccept,
  onDecline,
  onCancel,
  onOpenImage,
}) {
  const [responding, setResponding] = useState(false);

  const { Icon, tone } = pickFileMeta(message.mimeType);
  const totalSize = Number(message.size) || 0;
  const transferred = Number(message.bytesTransferred) || 0;
  const remaining =
    message.bytesRemaining !== undefined
      ? Number(message.bytesRemaining)
      : Math.max(0, totalSize - transferred);
  const progress = Math.max(0, Math.min(100, Number(message.progress) || 0));
  const speedText = formatSpeed(message.speedBps);
  const etaText = formatEta(remaining, message.speedBps);

  const previewSrc = !isOwn
    ? message.status === 'completed' && SAFE_IMAGE_MIME_TYPES.has(message.mimeType)
      ? message.blobUrl
      : null
    : SAFE_IMAGE_MIME_TYPES.has(message.mimeType)
      ? message.previewUrl
      : null;

  const isAudio = isSafeAudioMimeType(message.mimeType);
  const audioSrc = isAudio
    ? !isOwn
      ? message.status === 'completed'
        ? message.blobUrl
        : null
      : message.previewUrl
    : null;

  const canPreviewImage = Boolean(previewSrc);

  // Completed / own voice note renders the sleek inline audio player
  if (isAudio && audioSrc && (isOwn || message.status === 'completed')) {
    return (
      <div
        style={{ boxShadow: 'var(--shadow-card)' }}
        className={`min-w-0 w-full max-w-[min(82dvw,22rem)] sm:max-w-[24rem] rounded-2xl px-3 py-2.5 border space-y-2 ${
          isOwn
            ? 'bg-[var(--color-accent-subtle)] border-[var(--color-accent-border)] text-[var(--color-text-primary)]'
            : 'bg-[var(--color-elevated)] border-[var(--color-border)] text-[var(--color-text-primary)]'
        }`}
      >
        <VoiceMessagePlayer
          src={audioSrc}
          name={message.safeName || message.name}
          size={totalSize}
          timestamp={message.timestamp}
          isOwn={isOwn}
          verified={Boolean(message.verified)}
          downloadable={!isOwn && Boolean(message.blobUrl)}
        />
        {isOwn && message.status !== 'completed' && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)] pt-0.5">
            <span>
              {message.status === 'pending_acceptance'
                ? `Waiting for ${peerName || 'recipient'} to accept…`
                : message.status === 'connecting'
                  ? 'Connecting peer-to-peer…'
                  : message.status === 'transferring'
                    ? `Sending voice note… ${progress}%`
                    : message.status === 'declined'
                      ? `${peerName || 'Recipient'} declined this voice note.`
                      : message.status === 'cancelled'
                        ? message.error || 'Cancelled'
                        : message.error || 'Transfer failed.'}
            </span>
            {(message.status === 'pending_acceptance' ||
              message.status === 'connecting' ||
              message.status === 'transferring') && (
              <button
                type="button"
                onClick={onCancel}
                className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-text-body)] cursor-pointer"
              >
                <X size={11} strokeWidth={1.75} />
                Cancel
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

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
      style={{ boxShadow: 'var(--shadow-card)' }}
      className={`min-w-0 w-full max-w-[min(82dvw,22rem)] sm:max-w-[24rem] rounded-2xl px-3.5 py-3 border space-y-2.5 ${
        isOwn
          ? 'bg-[var(--color-accent-subtle)] border-[var(--color-accent-border)] text-[var(--color-text-primary)]'
          : 'bg-[var(--color-elevated)] border-[var(--color-border)] text-[var(--color-text-primary)]'
      }`}
    >
      {/* Inline image preview (both sender & completed receiver) */}
      {canPreviewImage && (
        <button
          type="button"
          onClick={() =>
            onOpenImage?.({
              src: previewSrc,
              name: message.safeName || message.name,
              downloadable: !isOwn && Boolean(message.blobUrl),
            })
          }
          aria-label={`Open full preview of ${message.name}`}
          className="group/img relative block w-full overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] cursor-zoom-in"
        >
          <img
            src={previewSrc}
            alt={message.name}
            className="max-h-56 w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.02]"
          />
          <span
            aria-hidden="true"
            className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-black/55 text-white opacity-0 group-hover/img:opacity-100 transition-opacity backdrop-blur-sm"
          >
            <Maximize2 size={13} strokeWidth={2} />
          </span>
        </button>
      )}

      {/* File metadata header */}
      <div className="flex items-start gap-2.5 min-w-0">
        <span
          className={`shrink-0 flex items-center justify-center h-9 w-9 rounded-lg border ${tone}`}
        >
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
            {isAudio
              ? `Voice note from ${message.fromName || peerName} — accept to receive peer-to-peer.`
              : `Direct P2P file from ${message.fromName || peerName} — accept to receive straight to your device.`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={responding}
              onClick={handleAccept}
              aria-label={`Accept file ${message.name}`}
              className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] disabled:opacity-60 px-3 py-2 text-xs font-medium text-white transition-colors cursor-pointer"
            >
              <Check size={14} strokeWidth={2} />
              <span>Accept</span>
            </button>
            <button
              type="button"
              disabled={responding}
              onClick={handleDecline}
              aria-label={`Decline file ${message.name}`}
              className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-bg)] hover:border-[var(--color-border-strong)] disabled:opacity-60 px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] transition-colors cursor-pointer"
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
            className="min-h-8 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-body)] transition-colors cursor-pointer"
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
            <div className="h-full w-2/5 rounded-full bg-[var(--color-accent)] animate-pulse" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[var(--color-text-muted)]">
              Connecting peer-to-peer…
            </span>
            <button
              type="button"
              onClick={onCancel}
              aria-label={`Cancel transfer ${message.name}`}
              className="min-h-8 inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-body)] transition-colors cursor-pointer"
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
              className="h-full rounded-full bg-[var(--color-accent-solid)] dark:bg-[var(--color-accent)] transition-[width] duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 font-mono tabular-nums text-[11px] text-[var(--color-text-body)]">
              <span>
                {formatBytes(transferred)} {isOwn ? 'sent' : 'received'} ({progress}%)
              </span>
              {speedText && (
                <span className="text-[var(--color-text-muted)]">
                  {' '}
                  · {speedText}
                </span>
              )}
              {etaText && (
                <span className="text-[var(--color-text-muted)]">
                  {' '}
                  · {etaText}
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
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          {!isOwn && message.blobUrl ? (
            <a
              href={message.blobUrl}
              download={message.safeName || message.name}
              className="min-h-9 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] px-3.5 py-2 text-xs font-medium text-white transition-colors"
            >
              <Download size={14} strokeWidth={1.75} />
              <span>Download</span>
            </a>
          ) : (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-accent-on-subtle)]">
              <CheckCircle2 size={14} strokeWidth={1.75} />
              <span>
                Sent via P2P · {formatBytes(totalSize)}
                {message.verified ? ' · SHA-256 verified' : ''}
              </span>
            </div>
          )}

          {!isOwn && message.verified && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--color-accent-on-subtle)]">
              <CheckCircle2 size={11} strokeWidth={2} />
              Verified
            </span>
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
