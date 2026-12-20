import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Download,
  FileText,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';

const INITIAL_EVERYONE_MESSAGES = [
  {
    id: 'ev-1',
    sender: 'Dario',
    isOwn: false,
    text: 'Movie night at 8? Who’s bringing the snacks?',
  },
  {
    id: 'ev-2',
    sender: 'You',
    isOwn: true,
    text: 'I’ve got popcorn and soda covered!',
  },
];

const QUICK_REPLIES = [
  { label: 'Count me in!', reply: 'Awesome, see you at 8!' },
  { label: 'Bringing nachos', reply: 'Nachos + movie = unbeatable combo.' },
  { label: 'On my way!', reply: 'Door’s open—come on in!' },
];

export default function InteractivePreviewCard() {
  const [previewTab, setPreviewTab] = useState('everyone');

  // Everyone tab interactive state
  const [everyoneMsgs, setEveryoneMsgs] = useState(INITIAL_EVERYONE_MESSAGES);
  const [samTyping, setSamTyping] = useState(true);
  const [demoReactions, setDemoReactions] = useState({ '👍': 2, '🔥': 1 });
  const [myDemoReacted, setMyDemoReacted] = useState({ '🔥': true });
  const everyoneTimerRef = useRef(null);

  const toggleDemoReaction = (emoji) => {
    const active = Boolean(myDemoReacted[emoji]);
    setMyDemoReacted((prev) => ({ ...prev, [emoji]: !active }));
    setDemoReactions((prev) => ({
      ...prev,
      [emoji]: Math.max(0, (prev[emoji] || 0) + (active ? -1 : 1)),
    }));
  };

  // DM tab interactive state
  const [dmReceipt, setDmReceipt] = useState('read'); // 'sent' | 'delivered' | 'read'
  const [dmPinged, setDmPinged] = useState(false);
  const dmTimersRef = useRef([]);

  // P2P File tab interactive state
  const [fileState, setFileState] = useState('offered'); // 'offered' | 'transferring' | 'completed' | 'declined'
  const [fileProgress, setFileProgress] = useState(0);
  const fileIntervalRef = useRef(null);

  useEffect(() => {
    return () => {
      if (everyoneTimerRef.current) clearTimeout(everyoneTimerRef.current);
      dmTimersRef.current.forEach(clearTimeout);
      if (fileIntervalRef.current) clearInterval(fileIntervalRef.current);
    };
  }, []);

  const handleQuickReply = (item) => {
    if (everyoneTimerRef.current) clearTimeout(everyoneTimerRef.current);
    setEveryoneMsgs((prev) => [
      ...prev.slice(-2),
      {
        id: `ev-${Date.now()}`,
        sender: 'You',
        isOwn: true,
        text: item.label,
      },
    ]);
    setSamTyping(true);
    everyoneTimerRef.current = setTimeout(() => {
      setEveryoneMsgs((prev) => [
        ...prev.slice(-2),
        {
          id: `ev-sam-${Date.now()}`,
          sender: 'Sam',
          isOwn: false,
          text: item.reply,
        },
      ]);
      setSamTyping(false);
    }, 900);
  };

  const handleDmPing = () => {
    dmTimersRef.current.forEach(clearTimeout);
    dmTimersRef.current = [];
    setDmPinged(true);
    setDmReceipt('sent');

    dmTimersRef.current.push(
      setTimeout(() => setDmReceipt('delivered'), 450),
      setTimeout(() => setDmReceipt('read'), 1100)
    );
  };

  const handleFileAccept = () => {
    if (fileIntervalRef.current) clearInterval(fileIntervalRef.current);
    setFileState('transferring');
    setFileProgress(8);

    fileIntervalRef.current = setInterval(() => {
      setFileProgress((prev) => {
        const next = prev + 16;
        if (next >= 100) {
          clearInterval(fileIntervalRef.current);
          fileIntervalRef.current = null;
          setFileState('completed');
          return 100;
        }
        return next;
      });
    }, 180);
  };

  const handleFileDecline = () => {
    if (fileIntervalRef.current) clearInterval(fileIntervalRef.current);
    setFileState('declined');
    setFileProgress(0);
  };

  const handleFileReset = () => {
    if (fileIntervalRef.current) clearInterval(fileIntervalRef.current);
    setFileState('offered');
    setFileProgress(0);
  };

  const totalMb = 6.4;
  const receivedMb = ((totalMb * fileProgress) / 100).toFixed(1);
  const leftMb = Math.max(0, totalMb - Number(receivedMb)).toFixed(1);

  return (
    <div
      style={{ boxShadow: 'var(--shadow-card)' }}
      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden order-4 lg:order-none"
    >
      <div className="px-3.5 py-2 bg-[var(--color-bg)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-[var(--color-border-strong)]" />
          <span className="h-2 w-2 rounded-full bg-[var(--color-border-strong)]" />
          <span className="h-2 w-2 rounded-full bg-[var(--color-border-strong)]" />
          <span className="ml-1.5 font-mono text-[10px] text-[var(--color-text-muted)]">
            huddle.app
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] px-1.5 py-0.5 text-[9px] font-medium text-[var(--color-accent-on-subtle)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] animate-pulse" />
            Interactive
          </span>
        </div>

        <div
          role="group"
          aria-label="Preview modes"
          className="inline-flex items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5 text-[10px] sm:text-[11px] shrink-0"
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
              className={`whitespace-nowrap px-1.5 sm:px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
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

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <span className="whitespace-nowrap inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] text-[var(--color-text-body)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-status-online)]" />
                Dario
              </span>
              <span className="whitespace-nowrap inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] text-[var(--color-text-body)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-status-online)]" />
                Sam
              </span>
              <span className="whitespace-nowrap shrink-0 font-mono tabular-nums text-[10px] sm:text-[11px] text-[var(--color-text-muted)] pl-0.5">
                3 online
              </span>
            </div>
          </div>

          <div className="p-4 dot-grid-bg space-y-2.5">
            {everyoneMsgs.map((msg, idx) => (
              <div
                key={msg.id}
                className={`animate-message-enter flex flex-col ${
                  msg.isOwn ? 'items-end' : 'items-start'
                }`}
              >
                {!msg.isOwn && (
                  <span className="text-[11px] font-medium text-[var(--color-accent-on-subtle)] mb-0.5 px-0.5">
                    {msg.sender}
                  </span>
                )}
                <div
                  className={`max-w-[84%] rounded-xl border px-3 py-2 text-xs text-[var(--color-text-primary)] ${
                    msg.isOwn
                      ? 'border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)]'
                      : 'border-[var(--color-border)] bg-[var(--color-elevated)]'
                  }`}
                >
                  {msg.text}
                </div>
                {idx === 0 && (
                  <div className="mt-1 flex items-center gap-1">
                    {['👍', '🔥'].map((emoji) => {
                      const active = Boolean(myDemoReacted[emoji]);
                      const count = demoReactions[emoji] || 0;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => toggleDemoReaction(emoji)}
                          aria-pressed={active}
                          aria-label={`Toggle ${emoji} reaction`}
                          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)]'
                              : 'border-[var(--color-border)] bg-[var(--color-elevated)] text-[var(--color-text-muted)] hover:border-[var(--color-border-strong)]'
                          }`}
                        >
                          <span>{emoji}</span>
                          <span className="font-mono tabular-nums">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}

            <div className="pt-1 space-y-2">
              {samTyping && (
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] px-2.5 py-1 text-[11px] text-[var(--color-text-body)]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] typing-dot-1" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] typing-dot-2" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] typing-dot-3" />
                  </span>
                  <span>Sam is typing</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="w-full sm:w-auto text-[10px] font-medium uppercase tracking-wider text-[var(--color-text-muted)] mr-0.5">
                  Tap to try:
                </span>
                {QUICK_REPLIES.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleQuickReply(item)}
                    className="whitespace-nowrap rounded-full border border-[var(--color-accent-border)] bg-[var(--color-elevated)] hover:bg-[var(--color-accent-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-accent-on-subtle)] transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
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
                D
                <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-[var(--color-status-online)] ring-1 ring-[var(--color-elevated)]" />
              </span>
              <span className="font-display text-xs font-semibold text-[var(--color-text-primary)]">
                Dario
              </span>
            </div>
            <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
              ID: u-2-9f4a1c02
            </span>
          </div>

          <div className="p-4 dot-grid-bg space-y-2.5">
            <div className="flex flex-col items-start">
              <div className="max-w-[82%] rounded-xl border border-[var(--color-border)] bg-[var(--color-elevated)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
                Hey! Just sent over the trip photos.
              </div>
            </div>

            <div className="flex flex-col items-end">
              <div className="max-w-[82%] rounded-xl border border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
                <span>
                  {dmPinged
                    ? 'Got them—these look awesome!'
                    : 'Opening them right now!'}
                </span>
                <span className="mt-1 flex items-center justify-end gap-1 font-mono text-[10px] text-[var(--color-text-muted)]">
                  <span>02:41 AM</span>
                  {dmReceipt === 'sent' ? (
                    <Check size={12} strokeWidth={1.75} aria-label="Sent" />
                  ) : dmReceipt === 'delivered' ? (
                    <CheckCheck
                      size={12}
                      strokeWidth={1.75}
                      aria-label="Delivered"
                    />
                  ) : (
                    <CheckCheck
                      size={12}
                      strokeWidth={1.9}
                      aria-label="Read"
                      className="text-[var(--color-accent)]"
                    />
                  )}
                </span>
              </div>
            </div>

            <div className="pt-0.5 flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                Status:{' '}
                <strong className="font-medium text-[var(--color-text-primary)]">
                  {dmReceipt === 'sent'
                    ? 'Sent'
                    : dmReceipt === 'delivered'
                      ? 'Delivered'
                      : 'Read'}
                </strong>
              </span>
              <button
                type="button"
                onClick={handleDmPing}
                className="rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] hover:border-[var(--color-accent-border)] hover:bg-[var(--color-accent-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-text-primary)] transition-colors cursor-pointer"
              >
                Replay read ticks
              </button>
            </div>
          </div>
        </>
      )}

      {previewTab === 'file' && (
        <>
          <div className="px-4 py-2.5 bg-[var(--color-elevated)] border-b border-[var(--color-border)] flex items-center justify-between gap-2">
            <span className="font-display text-xs font-semibold text-[var(--color-text-primary)]">
              Send a file directly
            </span>
            <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
              Up to 10 MB · Straight to their device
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
                    weekend-pics.zip
                  </div>
                  <div className="font-mono text-[10px] text-[var(--color-text-muted)]">
                    6.4 MB · Direct transfer
                  </div>
                </div>
              </div>

              {fileState === 'offered' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleFileAccept}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--color-accent-solid)] hover:bg-[var(--color-accent-solid-hover)] px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors cursor-pointer"
                  >
                    <Check size={12} strokeWidth={2} />
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFileDecline}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-text-primary)] transition-colors cursor-pointer"
                  >
                    <X size={12} strokeWidth={1.75} />
                    <span>Decline</span>
                  </button>
                </div>
              )}

              {fileState === 'transferring' && (
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface)] border border-[var(--color-border)]">
                    <div
                      className="h-full rounded-full bg-[var(--color-accent-solid)] dark:bg-[var(--color-accent)] transition-[width] duration-150"
                      style={{ width: `${fileProgress}%` }}
                    />
                  </div>
                  <div className="font-mono text-[10px] text-[var(--color-text-muted)]">
                    {receivedMb} MB received · {leftMb} MB left ({fileProgress}%)
                  </div>
                </div>
              )}

              {fileState === 'completed' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-accent-solid)] px-2.5 py-1 text-[11px] font-medium text-white">
                    <Download size={12} strokeWidth={1.75} />
                    <span>Ready to save</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleFileReset}
                    aria-label="Reset file preview"
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    <RotateCcw size={12} strokeWidth={1.75} />
                    <span>Reset</span>
                  </button>
                </div>
              )}

              {fileState === 'declined' && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
                  <span>Declined</span>
                  <button
                    type="button"
                    onClick={handleFileReset}
                    aria-label="Reset file preview"
                    className="inline-flex items-center gap-1 hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    <RotateCcw size={12} strokeWidth={1.75} />
                    <span>Reset</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

