import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Moon,
  Palette,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { playSubtlePop } from '../lib/sound.js';
import { useChatStore } from '../store/useChatStore.js';

const ACCENT_OPTIONS = [
  { id: 'emerald', label: 'Emerald', lightSwatch: '#00A86B', darkSwatch: '#00F09A' },
  { id: 'ocean', label: 'Ocean', lightSwatch: '#0284C7', darkSwatch: '#38BDF8' },
  { id: 'amber', label: 'Amber', lightSwatch: '#D97706', darkSwatch: '#FBBF24' },
  { id: 'rose', label: 'Rose', lightSwatch: '#E11D48', darkSwatch: '#FB7185' },
  { id: 'slate', label: 'Slate', lightSwatch: '#475569', darkSwatch: '#94A3B8' },
];

const WALLPAPER_OPTIONS = [
  { id: 'dots', label: 'Dots', className: 'wallpaper-dots' },
  { id: 'grid', label: 'Grid', className: 'wallpaper-grid' },
  { id: 'aurora', label: 'Aurora', className: 'wallpaper-aurora' },
  { id: 'clean', label: 'Clean', className: 'wallpaper-clean' },
];

export default function AppearanceMenu({ buttonClassName = '', align = 'right' }) {
  const theme = useChatStore((s) => s.theme);
  const toggleTheme = useChatStore((s) => s.toggleTheme);
  const accent = useChatStore((s) => s.accent) || 'emerald';
  const setAccent = useChatStore((s) => s.setAccent);
  const wallpaper = useChatStore((s) => s.wallpaper) || 'dots';
  const setWallpaper = useChatStore((s) => s.setWallpaper);
  const soundEnabled = useChatStore((s) => s.soundEnabled);
  const toggleSound = useChatStore((s) => s.toggleSound);

  const [open, setOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 768px)').matches
      : true
  );
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const panelId = useId();
  const titleId = useId();

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isDark = theme === 'dark';
  const activeAccentLabel =
    ACCENT_OPTIONS.find((item) => item.id === accent)?.label || 'Emerald';

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (e) => {
      if (
        !containerRef.current?.contains(e.target) &&
        !panelRef.current?.contains(e.target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const handleClose = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleSelectTheme = (nextTheme) => {
    if (nextTheme !== theme) {
      toggleTheme();
    }
  };

  const handleSelectAccent = (nextAccent) => {
    if (typeof setAccent === 'function') {
      setAccent(nextAccent);
    }
  };

  const handleSelectWallpaper = (nextWallpaper) => {
    if (typeof setWallpaper === 'function') {
      setWallpaper(nextWallpaper);
    }
  };

  const handleToggleSound = () => {
    const nextEnabled = !soundEnabled;
    toggleSound();
    if (nextEnabled) {
      playSubtlePop();
    }
  };

  const alignClass = align === 'left' ? 'left-0' : 'right-0';

  const panelContent = (
    <>
      {/* Mobile drag handle */}
      <div
        aria-hidden="true"
        className="md:hidden mx-auto mb-2.5 h-1 w-10 rounded-full bg-[var(--color-border-strong)]"
      />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)]">
            <Palette size={13} strokeWidth={1.9} />
          </span>
          <h2
            id={titleId}
            className="font-display text-sm font-semibold text-[var(--color-text-primary)] truncate"
          >
            Appearance
          </h2>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close appearance settings"
          className="md:hidden -mr-1.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      <div className="space-y-4">
        {/* Theme */}
        <section aria-label="Theme mode">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
            Theme
          </p>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
            <button
              type="button"
              onClick={() => handleSelectTheme('light')}
              aria-pressed={!isDark}
              className={`min-h-[40px] md:min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-all cursor-pointer ${
                !isDark
                  ? 'bg-[var(--color-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)] shadow-xs'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] border border-transparent'
              }`}
            >
              <Sun size={14} strokeWidth={1.8} />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectTheme('dark')}
              aria-pressed={isDark}
              className={`min-h-[40px] md:min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-all cursor-pointer ${
                isDark
                  ? 'bg-[var(--color-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)] shadow-xs'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] border border-transparent'
              }`}
            >
              <Moon size={14} strokeWidth={1.8} />
              <span>Dark</span>
            </button>
          </div>
        </section>

        {/* Accent color */}
        <section aria-label="Accent color">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
              Accent color
            </p>
            <span className="text-[11px] font-medium text-[var(--color-text-body)]">
              {activeAccentLabel}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            {ACCENT_OPTIONS.map((option) => {
              const selected = accent === option.id;
              const swatchColor = isDark ? option.darkSwatch : option.lightSwatch;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleSelectAccent(option.id)}
                  aria-label={`${option.label} accent`}
                  aria-pressed={selected}
                  title={option.label}
                  className={`relative inline-flex h-10 w-10 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-full border-2 transition-transform cursor-pointer ${
                    selected
                      ? 'border-[var(--color-text-primary)] scale-105'
                      : 'border-transparent hover:scale-105'
                  }`}
                >
                  <span
                    style={{ backgroundColor: swatchColor }}
                    className="inline-flex h-7 w-7 md:h-6 md:w-6 items-center justify-center rounded-full shadow-xs"
                  >
                    {selected && (
                      <Check
                        size={13}
                        strokeWidth={2.75}
                        className={isDark ? 'text-[#111513]' : 'text-white'}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Chat wallpaper */}
        <section aria-label="Chat wallpaper">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
            Chat wallpaper
          </p>
          <div className="grid grid-cols-2 gap-2">
            {WALLPAPER_OPTIONS.map((option) => {
              const selected = wallpaper === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleSelectWallpaper(option.id)}
                  aria-label={`${option.label} wallpaper`}
                  aria-pressed={selected}
                  className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--color-accent)] ring-1 ring-[var(--color-accent)] bg-[var(--color-accent-subtle)]/40'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="relative h-12 w-full bg-[var(--color-bg)] p-2 flex flex-col justify-between overflow-hidden"
                  >
                    <div className={`absolute inset-0 ${option.className}`} />
                    <span className="relative h-2 w-9 rounded-full bg-[var(--color-border-strong)]/60 self-start" />
                    <span className="relative h-2 w-11 rounded-full bg-[var(--color-accent-solid)]/80 self-end" />
                  </div>
                  <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 md:py-1.5 min-h-[32px]">
                    <span
                      className={`text-xs font-medium truncate ${
                        selected
                          ? 'text-[var(--color-accent-on-subtle)]'
                          : 'text-[var(--color-text-body)]'
                      }`}
                    >
                      {option.label}
                    </span>
                    {selected && (
                      <Check
                        size={12}
                        strokeWidth={2.5}
                        className="shrink-0 text-[var(--color-accent)]"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Sound alerts */}
        <section
          aria-label="Sound alerts"
          className="pt-3 border-t border-[var(--color-border)]"
        >
          <button
            type="button"
            onClick={handleToggleSound}
            aria-pressed={soundEnabled}
            className="w-full min-h-[44px] md:min-h-[40px] flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 hover:border-[var(--color-border-strong)] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  soundEnabled
                    ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent-on-subtle)]'
                    : 'bg-[var(--color-elevated)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 size={14} strokeWidth={1.8} />
                ) : (
                  <VolumeX size={14} strokeWidth={1.8} />
                )}
              </span>
              <span className="text-xs font-medium text-[var(--color-text-primary)] truncate">
                Sound alerts
              </span>
            </span>

            <span
              className={`shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                soundEnabled
                  ? 'bg-[var(--color-accent-solid)] text-[var(--color-on-accent)]'
                  : 'bg-[var(--color-elevated)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
              }`}
            >
              {soundEnabled ? 'On' : 'Muted'}
            </span>
          </button>
        </section>
      </div>
    </>
  );

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Appearance settings"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        title="Appearance"
        className={`relative z-10 pointer-events-auto h-9 w-9 md:h-8 md:w-8 inline-flex items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-elevated)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] transition-colors cursor-pointer ${
          open
            ? 'border-[var(--color-accent-border)] text-[var(--color-accent-on-subtle)] bg-[var(--color-accent-subtle)]'
            : ''
        } ${buttonClassName}`}
      >
        <Palette size={15} strokeWidth={1.75} />
      </button>

      {open &&
        (isDesktop ? (
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-labelledby={titleId}
            style={{ boxShadow: 'var(--shadow-float)' }}
            className={`animate-appearance-panel absolute top-full mt-2 z-50 w-72 rounded-2xl border border-[var(--color-border)] bg-[var(--color-elevated)] p-4 ${alignClass}`}
          >
            {panelContent}
          </div>
        ) : (
          typeof document !== 'undefined' &&
          createPortal(
            <>
              <div
                aria-hidden="true"
                onClick={handleClose}
                className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-[2px]"
              />
              <div
                ref={panelRef}
                id={panelId}
                role="dialog"
                aria-labelledby={titleId}
                style={{ boxShadow: 'var(--shadow-float)' }}
                className="animate-appearance-panel fixed inset-x-0 bottom-0 z-[70] rounded-t-3xl border-t border-[var(--color-border)] bg-[var(--color-elevated)] px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[85dvh] overflow-y-auto"
              >
                {panelContent}
              </div>
            </>,
            document.body
          )
        ))}
    </div>
  );
}
