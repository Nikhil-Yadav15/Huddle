import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { lookup as dnsLookup } from 'node:dns/promises';

const MAX_URL_LENGTH = 2048;
const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 5000;
const MAX_RESPONSE_BYTES = 256 * 1024;
const MAX_CACHE_ENTRIES = 200;
const CACHE_TTL_MS = 10 * 60 * 1000;

const MAX_TITLE_LENGTH = 140;
const MAX_DESCRIPTION_LENGTH = 220;
const MAX_SITE_NAME_LENGTH = 60;

const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);
const ALLOWED_CONTENT_TYPES = new Set(['text/html', 'application/xhtml+xml']);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
]);
const BLOCKED_HOSTNAME_SUFFIXES = ['.localhost', '.local', '.internal'];

const NAMED_ENTITIES = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', ' '],
  ['ndash', '–'],
  ['mdash', '—'],
  ['hellip', '…'],
  ['rsquo', '’'],
  ['lsquo', '‘'],
  ['rdquo', '”'],
  ['ldquo', '“'],
  ['copy', '©'],
  ['reg', '®'],
  ['trade', '™'],
  ['middot', '·'],
  ['bull', '•'],
]);

/** @type {Map<string, { expiresAt: number, preview: object }>} */
const previewCache = new Map();

function getCachedPreview(key) {
  const entry = previewCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    previewCache.delete(key);
    return null;
  }
  // Refresh insertion order for LRU eviction.
  previewCache.delete(key);
  previewCache.set(key, entry);
  return entry.preview;
}

function setCachedPreview(key, preview) {
  if (previewCache.has(key)) {
    previewCache.delete(key);
  }
  while (previewCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = previewCache.keys().next().value;
    if (oldestKey === undefined) break;
    previewCache.delete(oldestKey);
  }
  previewCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    preview,
  });
}

function parseIpv4Octets(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const octets = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    octets.push(num);
  }
  return octets;
}

function isPrivateOrReservedIpv4(octets) {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8 (unspecified / this network)
  if (a === 10) return true; // 10.0.0.0/8 (private)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (private)
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 (IETF protocol)
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 88 && c === 99) return true; // 192.88.99.0/24 (6to4 relay)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (private)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmark)
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true; // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved/broadcast)
  return false;
}

function parseIpv6Hextets(ip) {
  let working = ip.toLowerCase();

  // Convert trailing embedded IPv4 (e.g. ::ffff:127.0.0.1) into two hex groups.
  const lastColon = working.lastIndexOf(':');
  if (lastColon !== -1 && working.slice(lastColon + 1).includes('.')) {
    const ipv4Part = working.slice(lastColon + 1);
    const octets = parseIpv4Octets(ipv4Part);
    if (!octets) return null;
    const g1 = ((octets[0] << 8) | octets[1]).toString(16);
    const g2 = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon + 1)}${g1}:${g2}`;
  }

  const halves = working.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];

  let groups;
  if (halves.length === 2) {
    const missing = 8 - (left.length + right.length);
    if (missing < 0) return null;
    groups = [...left, ...new Array(missing).fill('0'), ...right];
  } else {
    if (left.length !== 8) return null;
    groups = left;
  }

  const hextets = [];
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    hextets.push(parseInt(group, 16));
  }
  return hextets;
}

/**
 * Returns true if an IPv4 or IPv6 literal belongs to a loopback, private,
 * link-local, multicast, unspecified, CGNAT, documentation, or otherwise
 * reserved range (including IPv4-mapped IPv6 forms).
 */
export function isPrivateOrReservedIp(ip) {
  if (typeof ip !== 'string') return true;

  let normalized = ip.trim().toLowerCase();
  if (normalized.startsWith('[') && normalized.endsWith(']')) {
    normalized = normalized.slice(1, -1);
  }
  const zoneIdx = normalized.indexOf('%');
  if (zoneIdx !== -1) {
    normalized = normalized.slice(0, zoneIdx);
  }

  const version = net.isIP(normalized);
  if (version === 4) {
    const octets = parseIpv4Octets(normalized);
    return !octets || isPrivateOrReservedIpv4(octets);
  }

  if (version === 6) {
    const h = parseIpv6Hextets(normalized);
    if (!h) return true;

    const allZeroFirst6 =
      h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0;

    // Unspecified (::), loopback (::1), and deprecated IPv4-compatible (::/96)
    if (allZeroFirst6 && h[5] === 0) return true;

    // IPv4-mapped IPv6 (::ffff:0:0/96)
    if (allZeroFirst6 && h[5] === 0xffff) {
      return isPrivateOrReservedIpv4([
        (h[6] >> 8) & 0xff,
        h[6] & 0xff,
        (h[7] >> 8) & 0xff,
        h[7] & 0xff,
      ]);
    }

    // NAT64 well-known prefix (64:ff9b::/96)
    if (
      h[0] === 0x0064 &&
      h[1] === 0xff9b &&
      h[2] === 0 &&
      h[3] === 0 &&
      h[4] === 0 &&
      h[5] === 0
    ) {
      return isPrivateOrReservedIpv4([
        (h[6] >> 8) & 0xff,
        h[6] & 0xff,
        (h[7] >> 8) & 0xff,
        h[7] & 0xff,
      ]);
    }

    // Local-use NAT64 (64:ff9b:1::/48)
    if (h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 0x0001) return true;

    // Discard-only (100::/64)
    if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return true;

    // Teredo (2001::/32) and documentation (2001:db8::/32)
    if (h[0] === 0x2001 && (h[1] === 0x0000 || h[1] === 0x0db8)) return true;

    // 6to4 (2002::/16)
    if (h[0] === 0x2002) {
      return isPrivateOrReservedIpv4([
        (h[1] >> 8) & 0xff,
        h[1] & 0xff,
        (h[2] >> 8) & 0xff,
        h[2] & 0xff,
      ]);
    }

    // Unique local (fc00::/7)
    if ((h[0] & 0xfe00) === 0xfc00) return true;

    // Link-local (fe80::/10)
    if ((h[0] & 0xffc0) === 0xfe80) return true;

    // Deprecated site-local (fec0::/10)
    if ((h[0] & 0xffc0) === 0xfec0) return true;

    // Multicast (ff00::/8)
    if ((h[0] & 0xff00) === 0xff00) return true;

    return false;
  }

  return true;
}

function isBlockedHostname(hostname) {
  const lower = hostname.toLowerCase().replace(/\.+$/, '');
  if (!lower) return true;
  if (BLOCKED_HOSTNAMES.has(lower)) return true;
  return BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

function stripBrackets(hostname) {
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    return hostname.slice(1, -1);
  }
  return hostname;
}

function validateUrlSyntax(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return { ok: false, status: 400, error: 'URL is required.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `URL must be between 1 and ${MAX_URL_LENGTH} characters.`,
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, status: 400, error: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      status: 400,
      error: 'Only http and https URLs are supported.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      status: 400,
      error: 'URLs with embedded credentials are not allowed.',
    };
  }

  if (!parsed.hostname) {
    return { ok: false, status: 400, error: 'URL hostname is required.' };
  }

  if (isBlockedHostname(parsed.hostname)) {
    return {
      ok: false,
      status: 403,
      error: 'Previews for local or internal addresses are blocked.',
    };
  }

  return { ok: true, url: parsed };
}

async function resolveAndValidateTarget(urlObj) {
  const bareHost = stripBrackets(urlObj.hostname);
  const ipVersion = net.isIP(bareHost);

  if (ipVersion !== 0) {
    if (isPrivateOrReservedIp(bareHost)) {
      return {
        ok: false,
        status: 403,
        error: 'Previews for private or reserved IP addresses are blocked.',
      };
    }
    return {
      ok: true,
      address: bareHost,
      family: ipVersion,
    };
  }

  let records;
  try {
    records = await dnsLookup(bareHost, { all: true, verbatim: true });
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Could not resolve destination host.',
    };
  }

  if (!Array.isArray(records) || records.length === 0) {
    return {
      ok: false,
      status: 502,
      error: 'Could not resolve destination host.',
    };
  }

  for (const record of records) {
    if (!record?.address || isPrivateOrReservedIp(record.address)) {
      return {
        ok: false,
        status: 403,
        error: 'Previews for private or reserved IP addresses are blocked.',
      };
    }
  }

  return {
    ok: true,
    address: records[0].address,
    family: records[0].family,
  };
}

function requestOnce(urlObj, resolved, signal) {
  const isHttps = urlObj.protocol === 'https:';
  const transport = isHttps ? https : http;
  const bareHost = stripBrackets(urlObj.hostname);

  const pinnedLookup = (_hostname, options, callback) => {
    if (typeof options === 'function') {
      options(null, resolved.address, resolved.family);
      return;
    }
    if (options && options.all) {
      callback(null, [{ address: resolved.address, family: resolved.family }]);
      return;
    }
    callback(null, resolved.address, resolved.family);
  };

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('Request timed out'));
      return;
    }

    let settled = false;
    const finishResolve = (value) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      resolve(value);
    };
    const finishReject = (err) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      reject(err);
    };

    const req = transport.request(
      urlObj,
      {
        method: 'GET',
        lookup: pinnedLookup,
        ...(isHttps && net.isIP(bareHost) === 0 ? { servername: bareHost } : {}),
        headers: {
          'User-Agent': 'HuddleLinkPreview/1.0 (+https://huddle.local)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'Accept-Encoding': 'identity',
          'Accept-Language': 'en-US,en;q=0.8',
        },
      },
      (res) => {
        const statusCode = res.statusCode || 0;

        if (REDIRECT_STATUS_CODES.has(statusCode) && res.headers.location) {
          res.resume();
          finishResolve({
            kind: 'redirect',
            location: String(res.headers.location),
          });
          return;
        }

        if (statusCode < 200 || statusCode >= 300) {
          res.resume();
          finishResolve({
            kind: 'error',
            status: 502,
            error: `Upstream server responded with status ${statusCode}.`,
          });
          return;
        }

        const rawContentType = String(res.headers['content-type'] || '');
        const mimeType = rawContentType.split(';')[0].trim().toLowerCase();
        if (!ALLOWED_CONTENT_TYPES.has(mimeType)) {
          res.destroy();
          finishResolve({
            kind: 'error',
            status: 400,
            error: 'URL does not point to an HTML page.',
          });
          return;
        }

        const chunks = [];
        let totalBytes = 0;

        res.on('data', (chunk) => {
          const remaining = MAX_RESPONSE_BYTES - totalBytes;
          if (remaining <= 0) {
            res.destroy();
            finishResolve({
              kind: 'html',
              html: Buffer.concat(chunks).toString('utf8'),
            });
            return;
          }
          if (chunk.length >= remaining) {
            chunks.push(chunk.subarray(0, remaining));
            totalBytes += remaining;
            res.destroy();
            finishResolve({
              kind: 'html',
              html: Buffer.concat(chunks).toString('utf8'),
            });
            return;
          }
          chunks.push(chunk);
          totalBytes += chunk.length;
        });

        res.on('end', () => {
          finishResolve({
            kind: 'html',
            html: Buffer.concat(chunks).toString('utf8'),
          });
        });

        res.on('close', () => {
          finishResolve({
            kind: 'html',
            html: Buffer.concat(chunks).toString('utf8'),
          });
        });

        res.on('error', (err) => {
          if (totalBytes > 0) {
            finishResolve({
              kind: 'html',
              html: Buffer.concat(chunks).toString('utf8'),
            });
            return;
          }
          finishReject(err);
        });
      }
    );

    const onAbort = () => {
      req.destroy(new Error('Request timed out'));
    };
    signal.addEventListener('abort', onAbort, { once: true });

    req.on('error', (err) => {
      finishReject(err);
    });

    req.end();
  });
}

function decodeHtmlEntities(input) {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith('#x')) {
      const code = parseInt(lower.slice(2), 16);
      if (Number.isInteger(code) && code > 0 && code <= 0x10ffff) {
        if (code >= 0xd800 && code <= 0xdfff) return '';
        return String.fromCodePoint(code);
      }
      return '';
    }
    if (lower.startsWith('#')) {
      const code = parseInt(lower.slice(1), 10);
      if (Number.isInteger(code) && code > 0 && code <= 0x10ffff) {
        if (code >= 0xd800 && code <= 0xdfff) return '';
        return String.fromCodePoint(code);
      }
      return '';
    }
    return NAMED_ENTITIES.get(lower) ?? match;
  });
}

function cleanPlainText(raw, maxLength) {
  if (typeof raw !== 'string') return '';
  const withoutTags = raw.replace(/<[^>]*>/g, ' ');
  const decoded = decodeHtmlEntities(withoutTags);
  const collapsed = decoded
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!collapsed) return '';
  if (collapsed.length <= maxLength) return collapsed;
  return `${collapsed.slice(0, maxLength - 1).trimEnd()}…`;
}

function parseTagAttributes(attrString) {
  const attrs = new Map();
  const attrRegex =
    /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match;
  while ((match = attrRegex.exec(attrString)) !== null) {
    const key = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    if (!attrs.has(key)) {
      attrs.set(key, value);
    }
  }
  return attrs;
}

function resolveSafeImageUrl(rawImage, baseUrl) {
  if (typeof rawImage !== 'string') return null;
  const decoded = decodeHtmlEntities(rawImage).trim();
  if (!decoded || decoded.length > MAX_URL_LENGTH) return null;

  let resolved;
  try {
    resolved = new URL(decoded, baseUrl);
  } catch {
    return null;
  }

  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
    return null;
  }
  if (resolved.username || resolved.password) {
    return null;
  }
  if (isBlockedHostname(resolved.hostname)) {
    return null;
  }
  const bareHost = stripBrackets(resolved.hostname);
  if (net.isIP(bareHost) !== 0 && isPrivateOrReservedIp(bareHost)) {
    return null;
  }
  return resolved.href;
}

function extractMetadata(html, finalUrl) {
  const metaMap = new Map();
  const metaTagRegex = /<meta\b([^>]*)>/gi;
  let match;
  let count = 0;

  while ((match = metaTagRegex.exec(html)) !== null && count < 200) {
    count += 1;
    const attrs = parseTagAttributes(match[1]);
    const content = attrs.get('content');
    if (content === undefined) continue;
    const key = (attrs.get('property') || attrs.get('name') || '').trim().toLowerCase();
    if (!key) continue;
    if (!metaMap.has(key) && content.trim()) {
      metaMap.set(key, content);
    }
  }

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const htmlTitle = titleMatch ? titleMatch[1] : '';

  const hostname = finalUrl.hostname.toLowerCase().replace(/^www\./, '');
  const title =
    cleanPlainText(metaMap.get('og:title'), MAX_TITLE_LENGTH) ||
    cleanPlainText(metaMap.get('twitter:title'), MAX_TITLE_LENGTH) ||
    cleanPlainText(htmlTitle, MAX_TITLE_LENGTH) ||
    hostname;
  const description =
    cleanPlainText(metaMap.get('og:description'), MAX_DESCRIPTION_LENGTH) ||
    cleanPlainText(metaMap.get('twitter:description'), MAX_DESCRIPTION_LENGTH) ||
    cleanPlainText(metaMap.get('description'), MAX_DESCRIPTION_LENGTH);
  const siteName =
    cleanPlainText(metaMap.get('og:site_name'), MAX_SITE_NAME_LENGTH) ||
    cleanPlainText(hostname, MAX_SITE_NAME_LENGTH);

  const rawImage =
    metaMap.get('og:image') || metaMap.get('twitter:image') || null;
  const image = rawImage ? resolveSafeImageUrl(rawImage, finalUrl.href) : null;

  return {
    url: finalUrl.href,
    hostname,
    title,
    description,
    siteName,
    image,
  };
}

/**
 * Validate, fetch with SSRF protection, and extract safe link preview metadata.
 * Returns { ok: true, preview } or { ok: false, status, error }.
 */
export async function fetchLinkPreview(rawUrl) {
  const initialValidation = validateUrlSyntax(rawUrl);
  if (!initialValidation.ok) {
    return initialValidation;
  }

  const cacheKey = initialValidation.url.href;
  const cached = getCachedPreview(cacheKey);
  if (cached) {
    return { ok: true, preview: cached };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    let currentUrl = initialValidation.url;

    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
      const resolved = await resolveAndValidateTarget(currentUrl);
      if (!resolved.ok) {
        return resolved;
      }

      const result = await requestOnce(currentUrl, resolved, controller.signal);

      if (result.kind === 'redirect') {
        if (redirectCount >= MAX_REDIRECTS) {
          return {
            ok: false,
            status: 502,
            error: 'Too many redirects while fetching link preview.',
          };
        }
        let nextRaw;
        try {
          nextRaw = new URL(result.location, currentUrl.href).href;
        } catch {
          return {
            ok: false,
            status: 502,
            error: 'Invalid redirect target.',
          };
        }
        const nextValidation = validateUrlSyntax(nextRaw);
        if (!nextValidation.ok) {
          return nextValidation;
        }
        currentUrl = nextValidation.url;
        continue;
      }

      if (result.kind === 'error') {
        return {
          ok: false,
          status: result.status,
          error: result.error,
        };
      }

      const preview = extractMetadata(result.html, currentUrl);
      setCachedPreview(cacheKey, preview);
      return { ok: true, preview };
    }

    return {
      ok: false,
      status: 502,
      error: 'Too many redirects while fetching link preview.',
    };
  } catch (err) {
    if (controller.signal.aborted || err?.message === 'Request timed out') {
      return {
        ok: false,
        status: 502,
        error: 'Timed out while fetching link preview.',
      };
    }
    return {
      ok: false,
      status: 502,
      error: 'Failed to fetch link preview.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
