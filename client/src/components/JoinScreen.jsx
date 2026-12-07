import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCheck,
  FileText,
  MessageSquare,
  Radio,
  Users,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.js';
import ThemeToggle from './ThemeToggle.jsx';
import HuddleMark from './HuddleMark.jsx';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3001';

export default function JoinScreen() {
  const [name, setName] = useState('');
  const [previewTab, setPreviewTab] = useState('everyone');
  const [spotlight, setSpotlight] = useState({ x: 50, y: 50, active: false });
  const [serverHealth, setServerHealth] = useState('checking');
  const cardRef = useRef(null);

  const isJoining = useChatStore((s) => s.isJoining);
  const joinError = useChatStore((s) => s.joinError);
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  const joinWorkspace = useChatStore((s) => s.joinWorkspace);
  const clearJoinError = useChatStore((s) => s.clearJoinError);

  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth() {
      try {
        const res = await fetch(`${SERVER_URL}/health`, {
          method: 'GET',
          signal: controller.signal,
        });
        setServerHealth(res.ok ? 'online' : 'offline');
      } catch {
        if (!controller.signal.aborted) {
          setServerHealth('offline');
        }
      }
    }

    checkHealth();
    return () => controller.abort();
  }, []);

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
    statusLabel = 'Connected';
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
      <header className="relative z-10 shrink-0 border-b border-[var(--color-border)] bg-[var(--color-bg)]/90">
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
            </div>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main 2-column landing + join view */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left column: Feature overview + live workspace preview card */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--color-text-primary)]">
                Direct and group chat, built for clarity.
              </h1>
              <p className="text-sm sm:text-base text-[var(--color-text-muted)] max-w-xl leading-relaxed">
                Pick a display name to message online participants one-on-one or
                jump into the shared Everyone room once three people are here.
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <li className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
                <MessageSquare
                  size={16}
                  strokeWidth={1.75}
                  className="text-[var(--color-accent)] mb-2"
                />
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                  1-on-1 DMs
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  Focused threads with unread counters.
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
                  Group room unlocks at three online.
                </p>
              </li>

              <li className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
                <Radio
                  size={16}
                  strokeWidth={1.75}
                  className="text-[var(--color-accent)] mb-2"
                />
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                  Live typing
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                  Real-time presence and compose states.
                </p>
              </li>
            </ul>

            {/* Interactive 3-tab workspace preview card */}
            <div
              style={{ boxShadow: 'var(--shadow-card)' }}
              className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden"
            >
              <div className="px-3.5 py-2 bg-[var(--color-bg)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2 w-2 rounded-full bg-[var(--color-border-strong)]" />
                  <span className="h-2 w-2 rounded-full bg-[var(--color-border-strong)]" />
                  <span className="h-2 w-2 rounded-full bg-[var(--color-border-strong)]" />
                  <span className="ml-1.5 font-mono text-[10px] text-[var(--color-text-muted)]">
                    huddle.app
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="Preview modes"
                  className="inline-flex items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5 text-[11px]"
                >
                  {[
                    { id: 'everyone', label: 'Everyone (3+)' },
                    { id: 'dm', label: '1-on-1 DM' },
                    { id: 'file', label: 'P2P File' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPreviewTab(tab.id)}
                      aria-label={`Preview ${tab.label}`}
                      aria-pressed={previewTab === tab.id}
                      className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                        previewTab === tab.id
                          ? 'bg-[var(--color-accent-solid)] text-white'
                          : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {previewTab === 'everyone' && (
                <>
                  <div className="px-4 py-2.5 bg-[var(--color-elevated)] border-b border-[var(--color-border)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex items-center justify-center h-6 w-6 rounded-md bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] text-[var(--color-accent)]">
                        <Users size={13} strokeWidth={1.75} />
                      </span>
                      <span className="font-display text-xs font-semibold text-[var(--color-text-primary)]">
                        Everyone
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-[11px] text-[var(--color-text-body)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-status-online)]" />
                        Maya
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-0.5 text-[11px] text-[var(--color-text-body)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-status-online)]" />
                        Sam
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[var(--color-text-muted)] pl-0.5">
                        3 online
                      </span>
                    </div>
                  </div>

                  <div className="p-4 dot-grid-bg space-y-2.5">
                    <div className="flex flex-col items-start">
                      <span className="text-[11px] font-medium text-[var(--color-accent-on-subtle)] mb-0.5 px-0.5">
                        Maya
                      </span>
                      <div className="max-w-[82%] rounded-xl border border-[var(--color-border)] bg-[var(--color-elevated)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
                        Pushed the updated socket schema—ready for a quick check?
                      </div>
                    </div>

                    <div className="flex flex-col items-end">
                      <div className="max-w-[82%] rounded-xl border border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
                        On it. Testing the 3-user Everyone room right now.
                      </div>
                    </div>

                    <div className="pt-0.5">
                      <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] px-2.5 py-1 text-[11px] text-[var(--color-text-body)]">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] typing-dot-1" />
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] typing-dot-2" />
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] typing-dot-3" />
                        </span>
                        <span>Sam is typing</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {previewTab === 'dm' && (
                <>
                  <div className="px-4 py-2.5 bg-[var(--color-elevated)] border-b border-[var(--color-border)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="relative flex items-center justify-center h-6 w-6 rounded-full bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] font-display text-[11px] font-semibold text-[var(--color-accent-on-subtle)]">
                        M
                        <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-[var(--color-status-online)] ring-1 ring-[var(--color-elevated)]" />
                      </span>
                      <span className="font-display text-xs font-semibold text-[var(--color-text-primary)]">
                        Maya
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      ID: u-2-9f4a1c02
                    </span>
                  </div>

                  <div className="p-4 dot-grid-bg space-y-2.5">
                    <div className="flex flex-col items-start">
                      <div className="max-w-[82%] rounded-xl border border-[var(--color-border)] bg-[var(--color-elevated)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
                        Did you get the build link?
                      </div>
                    </div>

                    <div className="flex flex-col items-end">
                      <div className="max-w-[82%] rounded-xl border border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
                        <span>Yep, opening it right now.</span>
                        <span className="mt-1 flex items-center justify-end gap-1 font-mono text-[10px] text-[var(--color-text-muted)]">
                          <span>02:41 AM</span>
                          <CheckCheck
                            size={12}
                            strokeWidth={1.9}
                            className="text-[var(--color-accent)]"
                          />
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {previewTab === 'file' && (
                <>
                  <div className="px-4 py-2.5 bg-[var(--color-elevated)] border-b border-[var(--color-border)] flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-[var(--color-text-primary)]">
                      Direct 1-on-1 P2P Transfer
                    </span>
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      Max 10 MB · Zero server storage
                    </span>
                  </div>

                  <div className="p-4 dot-grid-bg">
                    <div className="max-w-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-elevated)] p-3 space-y-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)]">
                          <FileText size={16} strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[var(--color-text-primary)] truncate">
                            release-notes.pdf
                          </div>
                          <div className="font-mono text-[10px] text-[var(--color-text-muted)]">
                            6.4 MB · Direct P2P
                          </div>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface)] border border-[var(--color-border)]">
                        <div className="h-full w-2/3 rounded-full bg-[var(--color-accent)]" />
                      </div>
                      <div className="flex items-center justify-between font-mono text-[10px] text-[var(--color-text-muted)]">
                        <span>4.2 MB received · 2.2 MB left (66%)</span>
                        <span className="inline-flex items-center gap-1 text-[var(--color-accent-on-subtle)]">
                          <Check size={11} strokeWidth={2} />
                          Accepted
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right column: Elevated Join card */}
          <div className="lg:col-span-5">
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
                    Enter workspace
                  </h2>
                  <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--color-text-muted)]">
                    No sign-up
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                  Active display names are unique—when someone leaves, their name becomes available again.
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
                      Display name
                    </label>
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="shrink-0 flex items-center justify-center h-10 w-10 rounded-full border border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] font-display text-sm font-semibold text-[var(--color-accent-on-subtle)]"
                      >
                        {name.trim().charAt(0).toUpperCase() || '?'}
                      </span>
                      <input
                        id="display-name"
                        name="displayName"
                        type="text"
                        autoComplete="nickname"
                        autoFocus
                        maxLength={32}
                        value={name}
                        disabled={isJoining}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (joinError) clearJoinError();
                        }}
                        placeholder="e.g. Maya Chen"
                        aria-invalid={Boolean(joinError)}
                        aria-describedby={joinError ? 'join-error' : 'join-hint'}
                        className="flex-1 min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-colors hover:border-[var(--color-border-strong)] focus:border-[var(--color-accent)] disabled:bg-[var(--color-surface)] disabled:text-[var(--color-text-muted)]"
                      />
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
                      isJoining ? 'Connecting to workspace' : 'Join Workspace'
                    }
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-accent-solid)] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-solid-hover)] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <span>{isJoining ? 'Connecting…' : 'Join Workspace'}</span>
                    <ArrowRight size={16} strokeWidth={1.75} />
                  </button>
                </form>

                <p className="mt-4 pt-3.5 border-t border-[var(--color-border)] text-center font-mono text-[11px] text-[var(--color-text-muted)]">
                  Enter to join · Ephemeral in-memory session
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
