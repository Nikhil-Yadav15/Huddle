const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const ANSI = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
  gray: '\x1b[90m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  emerald: '\x1b[92m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
};

const TAG_COLORS = {
  BOOT: ANSI.emerald,
  HTTP: ANSI.gray,
  CONN: ANSI.cyan,
  JOIN: ANSI.green,
  CHAT: ANSI.blue,
  TYPE: ANSI.magenta,
  LEAVE: ANSI.yellow,
  WARN: ANSI.yellow,
  ERR: ANSI.red,
};

function sanitizeLogValue(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').trim();
}

function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '0ms';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const remSec = Math.round(seconds % 60);
  return `${mins}m${remSec}s`;
}

function formatMetaPretty(meta, useColor) {
  if (!meta || typeof meta !== 'object') return '';
  const entries = Object.entries(meta).filter(
    ([, val]) => val !== undefined && val !== null && val !== ''
  );
  if (entries.length === 0) return '';

  return entries
    .map(([key, val]) => {
      const cleanVal =
        typeof val === 'number' || typeof val === 'boolean'
          ? String(val)
          : `"${sanitizeLogValue(val)}"`;
      if (!useColor) return `${key}=${cleanVal}`;
      return `${ANSI.gray}${key}=${ANSI.reset}${cleanVal}`;
    })
    .join(' ');
}

function formatTimestamp(date = new Date()) {
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

export function createLogger(options = {}) {
  const configuredLevel = (
    options.level ||
    process.env.LOG_LEVEL ||
    'info'
  ).toLowerCase();
  const minLevel = LEVELS[configuredLevel] ?? LEVELS.info;

  const format = (
    options.format ||
    process.env.LOG_FORMAT ||
    'pretty'
  ).toLowerCase();

  const useColor =
    options.color !== undefined
      ? Boolean(options.color)
      : format === 'pretty' &&
        process.env.NO_COLOR === undefined &&
        Boolean(process.stdout.isTTY);

  function write(levelName, tag, message, meta) {
    const levelValue = LEVELS[levelName] ?? LEVELS.info;
    if (levelValue < minLevel) return;

    const cleanMessage = sanitizeLogValue(message);

    if (format === 'json') {
      const record = {
        ts: new Date().toISOString(),
        level: levelName,
        tag,
        msg: cleanMessage,
        ...(meta || {}),
      };
      const line = JSON.stringify(record);
      if (levelValue >= LEVELS.error) {
        console.error(line);
      } else {
        console.log(line);
      }
      return;
    }

    const time = formatTimestamp();
    const paddedTag = tag.padEnd(5, ' ');
    const metaText = formatMetaPretty(meta, useColor);
    const tagColor = TAG_COLORS[tag] || ANSI.cyan;

    let line;
    if (useColor) {
      line = `${ANSI.gray}${time}${ANSI.reset} ${ANSI.bold}${tagColor}[${paddedTag}]${ANSI.reset} ${cleanMessage}${metaText ? ` ${metaText}` : ''}`;
    } else {
      line = `${time} [${paddedTag}] ${cleanMessage}${metaText ? ` ${metaText}` : ''}`;
    }

    if (levelValue >= LEVELS.error) {
      console.error(line);
    } else if (levelValue >= LEVELS.warn) {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  return {
    formatDuration,
    debug: (tag, message, meta) => write('debug', tag, message, meta),
    info: (tag, message, meta) => write('info', tag, message, meta),
    warn: (tag, message, meta) => write('warn', tag, message, meta),
    error: (tag, message, meta) => write('error', tag, message, meta),
  };
}

export const logger = createLogger();

