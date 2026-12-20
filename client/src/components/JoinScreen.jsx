import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Dices,
  MessageSquare,
  Radio,
  RefreshCw,
  Users,
} from 'lucide-react';
import { generateRandomNickname } from '../lib/formatters.js';
import { getSavedNickname, useChatStore } from '../store/useChatStore.js';
import { SERVER_URL } from '../lib/socket.js';
import InteractivePreviewCard from './InteractivePreviewCard.jsx';
import AppearanceMenu from './AppearanceMenu.jsx';
import Avatar from './Avatar.jsx';
import HuddleMark from './HuddleMark.jsx';

export default function JoinScreen() {
  const savedAvatarSeed = useChatStore((s) => s.avatarSeed);
  const shuffleAvatar = useChatStore((s) => s.shuffleAvatar);
  const [name, setName] = useState(() => getSavedNickname());
  const [previewSeed, setPreviewSeed] = useState(
    () => savedAvatarSeed || getSavedNickname().trim()
  );
  const [spotlight, setSpotlight] = useState({ x: 50, y: 50, active: false });
  const [serverHealth, setServerHealth] = useState('checking');
  const [onlineCount, setOnlineCount] = useState(null);
  const cardRef = useRef(null);

  // Keep preview synced if user hasn't picked a custom shuffled seed yet
  useEffect(() => {
    if (savedAvatarSeed) {
      setPreviewSeed(savedAvatarSeed);
      return undefined;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      setPreviewSeed('');
      return undefined;
    }
    const timer = setTimeout(() => {
      setPreviewSeed(trimmed);
    }, 260);
    return () => clearTimeout(timer);
  }, [name, savedAvatarSeed]);

  const isJoining = useChatStore((s) => s.isJoining);
  const joinError = useChatStore((s) => s.joinError);
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  const joinWorkspace = useChatStore((s) => s.joinWorkspace);
  const clearJoinError = useChatStore((s) => s.clearJoinError);

  const checkHealth = useCallback(async (signal) => {
    setServerHealth('checking');
    try {
      const res = await fetch(`${SERVER_URL}/health`, {
        method: 'GET',
        signal,
      });
      if (!res.ok) {
        setServerHealth('offline');
        setOnlineCount(null);
        return;
      }
      const data = await res.json().catch(() => null);
      setServerHealth('online');
      setOnlineCount(
        typeof data?.onlineCount === 'number' ? data.onlineCount : null
      );
    } catch {
      if (!signal?.aborted) {
        setServerHealth('offline');
        setOnlineCount(null);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal);
    return () => controller.abort();
  }, [checkHealth]);

  const handlePointerMove = (e) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setSpotlight({ x, y, active: true });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isJoining) return;
    joinWorkspace(name);
  };

  let statusLabel = 'Offline';
  let statusClasses =
    'bg-[#FEF2F2] text-[#991B1B] border-[#F5C2BE] dark:bg-[#2C1515] dark:text-[#FCA5A5] dark:border-[#5E2323]';
  let dotClass = 'bg-[#DF2616] dark:bg-[#F87171]';

  if (
    isJoining ||
    connectionStatus === 'connecting' ||
    serverHealth === 'checking'
  ) {
    statusLabel = 'Connecting…';
    statusClasses =
      'bg-[#FEF9EC] text-[#7A5608] border-[#EED691] dark:bg-[#2A2210] dark:text-[#FCD34D] dark:border-[#5C4716]';
    dotClass = 'bg-[#B98713] dark:bg-[#EAB308]';
  } else if (connectionStatus === 'connected' || serverHealth === 'online') {
    statusLabel =
      onlineCount !== null && onlineCount > 0
        ? `${onlineCount} online`
        : 'Connected';
    statusClasses =
      'bg-[#F2FDF9] text-[#074B36] border-[#B7E4D3] dark:bg-[var(--color-accent-subtle)] dark:text-[var(--color-accent-on-subtle)] dark:border-[var(--color-accent-border)]';
    dotClass = 'bg-[#11924E] dark:bg-[var(--color-status-online)]';
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col bg-[var(--color-bg)] text-[var(--color-text-primary)] overflow-y-auto">
      {/* Subtle Aceternity-inspired dot-grid with radial mask + soft emerald hero aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 dot-grid-bg"
        style={{
          maskImage:
            'radial-gradient(ellipse 75% 65% at 50% 45%, #000 25%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 65% at 50% 45%, #000 25%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 65% 45% at 32% 22%, rgba(16, 185, 129, 0.08), transparent 72%)',
        }}
      />

      {/* Top header */}
      <header className="relative z-30 shrink-0 pt-[env(safe-area-inset-top)] border-b border-[var(--color-border)] bg-[var(--color-bg)]/90">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <HuddleMark size={28} />
            <span className="font-display text-lg font-semibold tracking-tight text-[var(--color-text-primary)]">
              Huddle
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${statusClasses}`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${dotClass}`}
              />
              <span>{statusLabel}</span>
              {serverHealth === 'offline' && !isJoining && (
                <button
                  type="button"
                  onClick={() => checkHealth()}
                  aria-label="Retry server connection"
                  title="Retry connection"
                  className="ml-0.5 inline-flex items-center hover:opacity-75 cursor-pointer"
                >
                  <RefreshCw size={11} strokeWidth={2.2} />
                </button>
              )}
            </div>

            <AppearanceMenu />
          </div>
        </div>
      </header>

      {/* Main 2-column landing + join view */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8 lg:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 lg:gap-10 items-center">
          {/* Hero + Feature overview + Desktop interactive preview */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-6 contents lg:block">
            <div className="space-y-2.5 sm:space-y-3 order-1 lg:order-none">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--color-text-primary)] text-balance leading-[1.15]">
                Jump in, say hi, and hang out.
              </h1>
              <p className="text-sm sm:text-base text-[var(--color-text-muted)] max-w-[38ch] sm:max-w-xl leading-relaxed text-pretty">
                Grab a nickname to chat privately with a friend, share files, or
                hang out in the Everyone room once three of you are here.
              </p>
            </div>

            {/* Compact feature pills on narrow mobile */}
            <ul className="flex flex-wrap items-center justify-center gap-2 sm:hidden order-3 lg:order-none">
              <li className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-text-primary)]">
                <MessageSquare size={12} strokeWidth={1.75} className="text-[var(--color-accent)]" />
                <span>Private 1-on-1s</span>
              </li>
              <li className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-text-primary)]">
                <Users size={12} strokeWidth={1.75} className="text-[var(--color-accent)]" />
                <span>Everyone at 3+</span>
              </li>
              <li className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-text-primary)]">
                <Radio size={12} strokeWidth={1.75} className="text-[var(--color-accent)]" />
                <span>Live &amp; 10 MB files</span>
              </li>
            </ul>

            <ul className="hidden sm:grid sm:grid-cols-3 gap-3 order-3 lg:order-none">
              <li className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
                <MessageSquare
                  size={16}
                  strokeWidth={1.75}
                  className="text-[var(--color-accent)] mb-2"
                />
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                  Private 1-on-1s
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  Chat directly with anyone online, with real read ticks.
                </p>
              </li>

              <li className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
                <Users
                  size={16}
                  strokeWidth={1.75}
                  className="text-[var(--color-accent)] mb-2"
                />
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                  Everyone at 3+
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  Get three people in and the group room opens right up.
                </p>
              </li>

              <li className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
                <Radio
                  size={16}
                  strokeWidth={1.75}
                  className="text-[var(--color-accent)] mb-2"
                />
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                  Live &amp; 10 MB files
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  See who’s typing and drop files straight to a friend.
                </p>
              </li>
            </ul>

            <InteractivePreviewCard />
          </div>

          {/* Right column (appears 2nd right below hero on mobile) */}
          <div className="lg:col-span-5 order-2 lg:order-none">
            <div
              ref={cardRef}
              onPointerMove={handlePointerMove}
              onPointerLeave={() =>
                setSpotlight((s) => ({ ...s, active: false }))
              }
              className="relative w-full rounded-xl p-px transition-colors duration-200 bg-[var(--color-border)]"
              style={
                spotlight.active
                  ? {
                    backgroundImage: `radial-gradient(260px circle at ${spotlight.x}% ${spotlight.y}%, var(--color-accent) 0%, var(--color-border) 72%)`,
                  }
                  : undefined
              }
            >
              <div
                style={{ boxShadow: 'var(--shadow-card)' }}
                className="relative rounded-[11px] bg-[var(--color-elevated)] p-6 sm:p-7 overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-0.5 bg-[var(--color-accent)]"
                />
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--color-text-primary)]">
                    Jump into Huddle
                  </h2>
                  <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--color-text-muted)]">
                    No sign-up
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-[var(--color-text-muted)] text-pretty leading-relaxed">
                  Pick any unique nickname to get started.
                </p>

                <form
                  onSubmit={handleSubmit}
                  className="mt-5 space-y-4"
                  noValidate
                >
                  <div>
                    <label
                      htmlFor="display-name"
                      className="block text-xs font-medium uppercase tracking-wider text-[var(--color-text-body)] mb-1.5"
                    >
                      Your nickname
                    </label>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isJoining}
                        onClick={() => {
                          const next = shuffleAvatar();
                          setPreviewSeed(next);
                        }}
                        aria-label="Shuffle avatar face"
                        title="Click to shuffle avatar"
                        className="group relative shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] disabled:opacity-60 cursor-pointer"
                      >
                        <Avatar
                          name={name.trim()}
                          seed={previewSeed}
                          sizeClass="h-10 w-10"
                          textClass="text-sm"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-0.5 -right-0.5 inline-flex h-4.5 w-4.5 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] text-[var(--color-text-muted)] group-hover:text-[var(--color-accent)] group-hover:border-[var(--color-accent-border)] shadow-xs transition-colors"
                        >
                          <RefreshCw size={9} strokeWidth={2.5} />
                        </span>
                      </button>
                      <input
                        id="display-name"
                        name="displayName"
                        type="text"
                        autoComplete="nickname"
                        enterKeyHint="go"
                        autoFocus
                        maxLength={32}
                        value={name}
                        disabled={isJoining}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (joinError) clearJoinError();
                        }}
                        placeholder="e.g. Dario Karp"
                        aria-invalid={Boolean(joinError)}
                        aria-describedby={joinError ? 'join-error' : 'join-hint'}
                        className="clean-input flex-1 min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-base sm:text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-colors hover:border-[var(--color-border-strong)] focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-focus-ring)]/25 disabled:bg-[var(--color-surface)] disabled:text-[var(--color-text-muted)]"
                      />
                      <button
                        type="button"
                        disabled={isJoining}
                        onClick={() => {
                          const randomName = generateRandomNickname();
                          setName(randomName);
                          setPreviewSeed(randomName);
                          if (joinError) clearJoinError();
                        }}
                        aria-label="Generate random nickname"
                        title="Random nickname"
                        className="shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Dices size={16} strokeWidth={1.75} />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      {joinError ? (
                        <p
                          id="join-error"
                          role="alert"
                          className="flex items-center gap-1.5 text-xs font-medium text-[#DF2616] dark:text-[#F87171]"
                        >
                          <AlertCircle
                            size={14}
                            strokeWidth={1.75}
                            className="shrink-0"
                          />
                          <span>{joinError}</span>
                        </p>
                      ) : (
                        <span
                          id="join-hint"
                          className="text-xs text-[var(--color-text-muted)]"
                        >
                          Up to 32 characters
                        </span>
                      )}
                      <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                        {name.trim().length}/32
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isJoining}
                    aria-label={
                      isJoining ? 'Joining Huddle' : 'Start Chatting'
                    }
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-accent-solid)] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-solid-hover)] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <span>{isJoining ? 'Joining…' : 'Start Chatting'}</span>
                    <ArrowRight size={16} strokeWidth={1.75} />
                  </button>
                </form>

                <div className="mt-4 pt-3.5 border-t border-[var(--color-border)] flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center font-mono text-[11px] text-[var(--color-text-muted)]">
                  <span>Press Enter to join</span>
                  <span aria-hidden="true">·</span>
                  <span>Nothing is saved after you leave</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
