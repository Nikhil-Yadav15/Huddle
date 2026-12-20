import {
  Bold,
  Code,
  Italic,
  SquareCode,
  Strikethrough,
  X,
} from 'lucide-react';

const FORMAT_ACTIONS = [
  {
    id: 'bold',
    label: 'Bold',
    shortcut: '**text**',
    prefix: '**',
    suffix: '**',
    Icon: Bold,
  },
  {
    id: 'italic',
    label: 'Italic',
    shortcut: '*text*',
    prefix: '*',
    suffix: '*',
    Icon: Italic,
  },
  {
    id: 'strike',
    label: 'Strikethrough',
    shortcut: '~~text~~',
    prefix: '~~',
    suffix: '~~',
    Icon: Strikethrough,
  },
  {
    id: 'code',
    label: 'Inline code',
    shortcut: '`code`',
    prefix: '`',
    suffix: '`',
    Icon: Code,
  },
  {
    id: 'codeblock',
    label: 'Code block',
    shortcut: '```code```',
    prefix: '```\n',
    suffix: '\n```',
    Icon: SquareCode,
  },
];

function isItalicWrappedOnly(text) {
  if (!text.startsWith('*') || !text.endsWith('*') || text.length < 2) {
    return false;
  }
  const startsDouble = text.startsWith('**');
  const endsDouble = text.endsWith('**');
  const startsTriple = text.startsWith('***');
  const endsTriple = text.endsWith('***');
  if (startsDouble && endsDouble && !(startsTriple && endsTriple)) {
    return false;
  }
  return true;
}

function isSurroundingItalicOnly(before, after, id) {
  if (id !== 'italic') return true;
  const prevChar = before.charAt(before.length - 2);
  const prevPrevChar = before.charAt(before.length - 3);
  const nextChar = after.charAt(1);
  const nextNextChar = after.charAt(2);
  // Avoid treating **bold** as *italic* when cursor is inside bold markers
  if (prevChar === '*' && prevPrevChar !== '*' && nextChar === '*' && nextNextChar !== '*') {
    return false;
  }
  return true;
}

export default function FormattingToolbar({
  textareaRef,
  value = '',
  onChange,
  onClose,
}) {
  const applyFormat = (action) => {
    const el = textareaRef?.current;
    const current = typeof value === 'string' ? value : el?.value ?? '';
    const start = el ? el.selectionStart ?? current.length : current.length;
    const end = el ? el.selectionEnd ?? start : start;
    const selected = current.slice(start, end);
    const { prefix, suffix, id } = action;

    let nextValue;
    let nextSelStart;
    let nextSelEnd;

    if (selected.length > 0) {
      const innerMatches =
        selected.length >= prefix.length + suffix.length &&
        selected.startsWith(prefix) &&
        selected.endsWith(suffix) &&
        (id !== 'italic' || isItalicWrappedOnly(selected));

      const beforeText = current.slice(0, start);
      const afterText = current.slice(end);
      const outerMatches =
        beforeText.endsWith(prefix) &&
        afterText.startsWith(suffix) &&
        isSurroundingItalicOnly(beforeText, afterText, id);

      if (innerMatches) {
        const unwrapped = selected.slice(
          prefix.length,
          selected.length - suffix.length
        );
        nextValue =
          current.slice(0, start) + unwrapped + current.slice(end);
        nextSelStart = start;
        nextSelEnd = start + unwrapped.length;
      } else if (outerMatches) {
        nextValue =
          current.slice(0, start - prefix.length) +
          selected +
          current.slice(end + suffix.length);
        nextSelStart = start - prefix.length;
        nextSelEnd = nextSelStart + selected.length;
      } else {
        nextValue =
          current.slice(0, start) +
          prefix +
          selected +
          suffix +
          current.slice(end);
        nextSelStart = start + prefix.length;
        nextSelEnd = nextSelStart + selected.length;
      }
    } else {
      const beforeText = current.slice(0, start);
      const afterText = current.slice(end);
      if (
        beforeText.endsWith(prefix) &&
        afterText.startsWith(suffix) &&
        isSurroundingItalicOnly(beforeText, afterText, id)
      ) {
        // Empty pair already around cursor -> remove it cleanly
        nextValue =
          current.slice(0, start - prefix.length) +
          current.slice(end + suffix.length);
        nextSelStart = start - prefix.length;
        nextSelEnd = nextSelStart;
      } else {
        nextValue =
          current.slice(0, start) + prefix + suffix + current.slice(end);
        nextSelStart = start + prefix.length;
        nextSelEnd = nextSelStart;
      }
    }

    onChange?.(nextValue);

    requestAnimationFrame(() => {
      const target = textareaRef?.current;
      if (!target) return;
      target.focus();
      try {
        target.setSelectionRange(nextSelStart, nextSelEnd);
      } catch {
        // Ignore if input type does not support selection ranges
      }
    });
  };

  return (
    <div
      role="toolbar"
      aria-label="Message formatting"
      className="flex items-center gap-1 border-b border-[var(--color-border)] bg-[var(--color-surface)]/70 px-2 py-1 min-w-0 rounded-t-2xl"
    >
      <div className="flex flex-1 min-w-0 items-center gap-0.5 overflow-x-auto py-0.5">
        {FORMAT_ACTIONS.map((action) => {
          const { Icon } = action;
          return (
            <button
              key={action.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat(action)}
              aria-label={`${action.label} (${action.shortcut})`}
              title={`${action.label} (${action.shortcut})`}
              className="shrink-0 inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-[var(--color-text-body)] hover:bg-[var(--color-elevated)] hover:text-[var(--color-text-primary)] active:scale-95 transition-colors cursor-pointer"
            >
              <Icon size={15} strokeWidth={1.85} />
            </button>
          );
        })}
      </div>

      {onClose && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClose}
          aria-label="Close formatting toolbar"
          title="Close formatting toolbar"
          className="shrink-0 inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-elevated)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
        >
          <X size={14} strokeWidth={1.9} />
        </button>
      )}
    </div>
  );
}
