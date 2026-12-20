import { useEffect, useRef, useState } from 'react';

const DICEBEAR_BASE = 'https://api.dicebear.com/9.x/adventurer/svg';

const BG_PALETTE = [
  'b6e3f4', // sky
  'c0aede', // lavender
  'd1d4f9', // periwinkle
  'ffd5dc', // blush
  'ffdfbf', // peach
  'c1f0dc', // mint
];

const FALLBACK_TONES = [
  'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)] border-[var(--color-accent-border)]',
  'bg-[#F0F9FF] text-[#075985] border-[#BAE6FD] dark:bg-[#132330] dark:text-[#7DD3FC] dark:border-[#1E3B52]',
  'bg-[#FEF9EC] text-[#854D0E] border-[#FDE68A] dark:bg-[#2A2210] dark:text-[#FCD34D] dark:border-[#5C4716]',
  'bg-[#FDF2F8] text-[#9D174D] border-[#FBCFE8] dark:bg-[#2B1520] dark:text-[#F9A8D4] dark:border-[#5E2440]',
];

const SHORT_HAIR = Array.from(
  { length: 19 },
  (_, i) => `short${String(i + 1).padStart(2, '0')}`
);
const LONG_HAIR = Array.from(
  { length: 26 },
  (_, i) => `long${String(i + 1).padStart(2, '0')}`
);

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getAvatarUrl(seed) {
  const clean = typeof seed === 'string' ? seed.trim().toLowerCase() : '';
  if (!clean) return null;
  const h = hashString(clean);
  const bg = BG_PALETTE[h % BG_PALETTE.length];
  // DiceBear adventurer has more long-hair variants than short-hair ones;
  // pick 50/50 between short and long hair pools for a balanced mix.
  const useShort = ((h >>> 4) & 1) === 0;
  const pool = useShort ? SHORT_HAIR : LONG_HAIR;
  const hair = pool[(h >>> 8) % pool.length];
  return `${DICEBEAR_BASE}?seed=${encodeURIComponent(clean)}&backgroundColor=${bg}&hair=${hair}&radius=50&scale=95`;
}

/**
 * Deterministic illustrated face avatar powered by DiceBear, with seamless
 * fallback to the user's initial when offline or before loading finishes.
 */
export default function Avatar({
  name = '',
  seed = '',
  sizeClass = 'h-9 w-9',
  textClass = 'text-xs',
  status = null, // 'online' | 'away' | 'reconnecting' | 'offline' | null
  statusRingClass = 'ring-[var(--color-bg)]',
  statusSizeClass = 'h-2.5 w-2.5',
  muted = false,
  className = '',
  title,
}) {
  const displayName = typeof name === 'string' ? name.trim() : '';
  const seedCandidate = typeof seed === 'string' ? seed.trim() : '';
  const effectiveSeed = (seedCandidate || displayName).trim().toLowerCase();
  const initial = displayName ? Array.from(displayName)[0].toUpperCase() : '?';
  const url = effectiveSeed ? getAvatarUrl(effectiveSeed) : null;

  const imgRef = useRef(null);
  const [loadedUrl, setLoadedUrl] = useState(null);
  const [failedUrl, setFailedUrl] = useState(null);

  useEffect(() => {
    if (!url) return;
    setFailedUrl((prev) => (prev === url ? prev : null));
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoadedUrl(url);
    }
  }, [url]);

  const tone =
    FALLBACK_TONES[hashString(effectiveSeed || '?') % FALLBACK_TONES.length];
  const showImage = Boolean(url && failedUrl !== url);
  const imageReady = showImage && loadedUrl === url;

  const statusDotClass =
    status === 'online'
      ? 'bg-[var(--color-status-online)]'
      : status === 'away'
        ? 'bg-[var(--color-status-warn)]'
        : status === 'reconnecting'
          ? 'bg-[var(--color-status-warn)] animate-pulse'
          : status === 'offline'
            ? 'bg-[var(--color-status-error)]'
            : '';

  return (
    <span
      title={title}
      className={`relative shrink-0 inline-flex items-center justify-center rounded-full select-none ${sizeClass} ${className}`}
    >
      <span
        className={`relative inline-flex h-full w-full items-center justify-center overflow-hidden rounded-full border font-display font-semibold ${textClass} ${tone} ${
          muted ? 'grayscale opacity-70' : ''
        }`}
      >
        <span
          aria-hidden={imageReady ? 'true' : undefined}
          className={imageReady ? 'opacity-0' : 'opacity-100 transition-opacity duration-150'}
        >
          {initial}
        </span>

        {showImage && (
          <img
            ref={imgRef}
            src={url}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoadedUrl(url)}
            onError={() => setFailedUrl(url)}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
              imageReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </span>

      {status && statusDotClass && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ${statusSizeClass} ${statusRingClass} ${statusDotClass}`}
        />
      )}
    </span>
  );
}
