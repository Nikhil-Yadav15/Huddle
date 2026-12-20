import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { SERVER_URL } from '../lib/socket.js';

/**
 * Session-scoped cache so each URL is fetched at most once per session
 * (including failures so dead/blocked links are not retried repeatedly).
 * @type {Map<string, { status: 'ok', data: object } | { status: 'error' }>}
 */
const previewCache = new Map();

function normalizeHttpUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function getHostnameFallback(href) {
  try {
    return new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function sanitizePreview(payload, fallbackUrl) {
  const source = payload?.preview ?? payload;
  if (!source || typeof source !== 'object') return null;

  const title = typeof source.title === 'string' ? source.title.trim() : '';
  const description =
    typeof source.description === 'string' ? source.description.trim() : '';
  const siteName =
    typeof source.siteName === 'string' ? source.siteName.trim() : '';
  const hostname =
    typeof source.hostname === 'string' && source.hostname.trim()
      ? source.hostname.trim()
      : getHostnameFallback(fallbackUrl);
  const image = normalizeHttpUrl(source.image);

  if (!title && !description) return null;

  return {
    title,
    description,
    siteName,
    hostname,
    image,
  };
}

export default function LinkPreviewCard({ url }) {
  const normalizedUrl = normalizeHttpUrl(url);
  const [state, setState] = useState(() => {
    if (!normalizedUrl) return { status: 'error', data: null };
    const cached = previewCache.get(normalizedUrl);
    if (cached) return cached;
    return { status: 'loading', data: null };
  });
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);

    if (!normalizedUrl) {
      setState({ status: 'error', data: null });
      return undefined;
    }

    const cached = previewCache.get(normalizedUrl);
    if (cached) {
      setState(cached);
      return undefined;
    }

    const controller = new AbortController();
    setState({ status: 'loading', data: null });

    const endpoint = `${SERVER_URL}/api/link-preview?url=${encodeURIComponent(
      normalizedUrl
    )}`;

    fetch(endpoint, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Preview HTTP ${res.status}`);
        }
        return res.json();
      })
      .then((payload) => {
        if (controller.signal.aborted) return;
        const data = sanitizePreview(payload, normalizedUrl);
        if (!data) {
          const entry = { status: 'error', data: null };
          previewCache.set(normalizedUrl, entry);
          setState(entry);
          return;
        }
        const entry = { status: 'ok', data };
        previewCache.set(normalizedUrl, entry);
        setState(entry);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        const entry = { status: 'error', data: null };
        previewCache.set(normalizedUrl, entry);
        setState(entry);
      });

    return () => {
      controller.abort();
    };
  }, [normalizedUrl]);

  if (!normalizedUrl || state.status === 'error') {
    return null;
  }

  if (state.status === 'loading') {
    return (
      <div
        aria-hidden="true"
        className="mt-2 w-full max-w-sm rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]/60 px-3 py-2.5 animate-pulse"
      >
        <div className="h-2.5 w-24 rounded bg-[var(--color-border)]/70" />
        <div className="mt-2 h-3 w-3/4 rounded bg-[var(--color-border)]/70" />
        <div className="mt-1.5 h-2.5 w-1/2 rounded bg-[var(--color-border)]/50" />
      </div>
    );
  }

  const preview = state.data;
  const displaySource = preview.siteName || preview.hostname;
  const showImage = Boolean(preview.image && !imageFailed);

  return (
    <a
      href={normalizedUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group/preview mt-2 block w-full max-w-sm overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]/90 hover:border-[var(--color-accent-border)] transition-colors no-underline text-left"
    >
      {showImage && (
        <div className="w-full overflow-hidden border-b border-[var(--color-border)] bg-[var(--color-surface)]">
          <img
            src={preview.image}
            alt={preview.title || displaySource || 'Link preview image'}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="block h-32 sm:h-36 w-full object-cover transition-transform duration-200 group-hover/preview:scale-[1.02]"
          />
        </div>
      )}

      <div className="min-w-0 px-3 py-2 space-y-1">
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--color-text-muted)] min-w-0">
          <span className="truncate uppercase tracking-wider">
            {displaySource}
          </span>
          <ExternalLink
            size={11}
            strokeWidth={1.75}
            aria-hidden="true"
            className="shrink-0 opacity-70 transition-opacity group-hover/preview:opacity-100 group-hover/preview:text-[var(--color-accent)]"
          />
        </div>

        {preview.title && (
          <p className="line-clamp-2 text-xs sm:text-[13px] font-medium leading-snug text-[var(--color-text-primary)] break-words">
            {preview.title}
          </p>
        )}

        {preview.description && (
          <p className="line-clamp-2 text-[11px] sm:text-xs leading-relaxed text-[var(--color-text-muted)] break-words">
            {preview.description}
          </p>
        )}
      </div>
    </a>
  );
}
