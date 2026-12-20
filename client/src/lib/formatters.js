/**
 * Safe formatting helpers (pure data parsing — zero HTML injection).
 */

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '🔥', '🎉'];
export const EXTRA_REACTIONS = ['👀', '🙌', '😢', '🙏'];
export const ALL_REACTIONS = [...QUICK_REACTIONS, ...EXTRA_REACTIONS];

const EMOJI_ADJECTIVES = [
  'Swift',
  'Misty',
  'Emerald',
  'Bright',
  'Calm',
  'Clever',
  'Cosmic',
  'Daring',
  'Sunny',
  'Breezy',
  'Nordic',
  'Velvet',
  'Silver',
  'Wild',
  'Steady',
  'Crisp',
];

const EMOJI_ANIMALS = [
  'Otter',
  'Fox',
  'Robin',
  'Badger',
  'Panda',
  'Lynx',
  'Wren',
  'Falcon',
  'Heron',
  'Koala',
  'Finch',
  'Wolf',
  'Seal',
  'Harbor',
  'Pine',
  'Cedar',
];

export function generateRandomNickname() {
  const adj = EMOJI_ADJECTIVES[Math.floor(Math.random() * EMOJI_ADJECTIVES.length)];
  const noun = EMOJI_ANIMALS[Math.floor(Math.random() * EMOJI_ANIMALS.length)];
  return `${adj} ${noun}`;
}

export function formatTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getDateKey(timestamp) {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function formatDateSeparator(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const todayKey = getDateKey(now.getTime());
  const msgKey = getDateKey(date.getTime());

  if (msgKey === todayKey) return 'Today';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (msgKey === getDateKey(yesterday.getTime())) return 'Yesterday';

  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Returns true if the message contains only 1-3 emojis and whitespace.
 */
export function isEmojiOnlyMessage(text) {
  if (typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return false;
  // Strip emoji sequences, modifiers, variation selectors, and ZWJ
  const withoutEmoji = trimmed.replace(
    /[\p{Extended_Pictographic}\p{Emoji_Presentation}\u200D\uFE0F\s]/gu,
    ''
  );
  if (withoutEmoji.length > 0) return false;
  const matches = trimmed.match(/\p{Extended_Pictographic}/gu);
  return Boolean(matches && matches.length >= 1 && matches.length <= 3);
}

/**
 * Splits text into fenced code blocks (` ```lang\n...\n``` `) and prose segments.
 */
export function parseMessageBlocks(text) {
  if (typeof text !== 'string') return [];
  if (!text.includes('```')) {
    return [{ type: 'text', content: text }];
  }

  const blocks = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    blocks.push({
      type: 'codeblock',
      lang: match[1] || '',
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    blocks.push({ type: 'text', content: text.slice(lastIndex) });
  }
  return blocks;
}

/**
 * Strips trailing sentence punctuation from auto-linked URLs while keeping balanced parens.
 */
export function splitTrailingPunctuation(rawUrl) {
  let url = rawUrl;
  let trailing = '';

  while (url.length > 0) {
    const last = url[url.length - 1];
    if (/[.,;:!?'"\]]/.test(last)) {
      trailing = last + trailing;
      url = url.slice(0, -1);
      continue;
    }
    if (last === ')') {
      const openCount = (url.match(/\(/g) || []).length;
      const closeCount = (url.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        trailing = last + trailing;
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return { url, trailing };
}

/**
 * Tokenizes plain prose into safe inline tokens:
 * code, bold, italic, strike, link, and plain text.
 */
export function tokenizeInline(text) {
  if (typeof text !== 'string' || !text) return [];
  const pattern =
    /(https?:\/\/[^\s<>"']+)|(`[^`\n]+`)|(\*\*[^*\n]+?\*\*)|(~~[^~\n]+?~~)|((?<!\*)\*[^*\n]+?\*(?!\*))/g;

  const tokens = [];
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    if (match[1]) {
      const { url, trailing } = splitTrailingPunctuation(match[1]);
      if (url.length > 8) {
        tokens.push({ type: 'link', value: url });
        if (trailing) {
          tokens.push({ type: 'text', value: trailing });
        }
      } else {
        tokens.push({ type: 'text', value: match[1] });
      }
    } else if (match[2]) {
      tokens.push({ type: 'code', value: match[2].slice(1, -1) });
    } else if (match[3]) {
      tokens.push({ type: 'bold', value: match[3].slice(2, -2) });
    } else if (match[4]) {
      tokens.push({ type: 'strike', value: match[4].slice(2, -2) });
    } else if (match[5]) {
      tokens.push({ type: 'italic', value: match[5].slice(1, -1) });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return tokens;
}

export function formatEta(bytesRemaining, speedBps) {
  if (!Number.isFinite(bytesRemaining) || bytesRemaining <= 0) return '';
  if (!Number.isFinite(speedBps) || speedBps < 1024) return '';
  const seconds = Math.ceil(bytesRemaining / speedBps);
  if (seconds <= 1) return '1s left';
  if (seconds < 60) return `~${seconds}s left`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return `~${mins}m ${rem}s left`;
}

