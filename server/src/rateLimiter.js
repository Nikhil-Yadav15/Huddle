/**
 * Rate-limiting and connection-cap utilities for Socket.IO.
 */

const DEFAULT_MAX_CLIENTS = 500;
const DEFAULT_MAX_SOCKETS_PER_IP = 20;

const MESSAGE_BUCKET_CAPACITY = 15;
const MESSAGE_REFILL_PER_SEC = 2.5;

const TYPING_BUCKET_CAPACITY = 12;
const TYPING_REFILL_PER_SEC = 5;

const FILE_OFFER_BUCKET_CAPACITY = 10;
const FILE_OFFER_REFILL_PER_SEC = 1;

const SIGNAL_BUCKET_CAPACITY = 80;
const SIGNAL_REFILL_PER_SEC = 40;

/**
 * Resolve the client IP from a Socket.IO handshake, respecting trust proxy = 1.
 */
export function getSocketIp(socket) {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    const parts = forwarded
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      // With trust proxy = 1, the rightmost entry before our app is the client IP appended by the proxy.
      return normalizeIp(parts[parts.length - 1]);
    }
  }
  return normalizeIp(socket.handshake.address || 'unknown');
}

function normalizeIp(ip) {
  if (ip.startsWith('::ffff:')) {
    return ip.slice(7);
  }
  return ip;
}

function createTokenBucket(capacity, refillPerSec) {
  return {
    tokens: capacity,
    lastRefillMs: Date.now(),
    capacity,
    refillPerSec,
  };
}

function consumeToken(bucket) {
  const now = Date.now();
  const elapsedSeconds = Math.max(0, (now - bucket.lastRefillMs) / 1000);
  bucket.tokens = Math.min(
    bucket.capacity,
    bucket.tokens + elapsedSeconds * bucket.refillPerSec
  );
  bucket.lastRefillMs = now;

  if (bucket.tokens >= 1) {
    bucket.tokens -= 1;
    return true;
  }
  return false;
}

/**
 * Creates stateful connection and per-socket rate limiters.
 */
export function createSocketRateLimiter(options = {}) {
  const maxClients =
    Number.isFinite(options.maxClients) && options.maxClients > 0
      ? options.maxClients
      : DEFAULT_MAX_CLIENTS;
  const maxSocketsPerIp =
    Number.isFinite(options.maxSocketsPerIp) && options.maxSocketsPerIp > 0
      ? options.maxSocketsPerIp
      : DEFAULT_MAX_SOCKETS_PER_IP;
  const log = options.logger || null;

  /** @type {Map<string, Set<string>>} */
  const socketsByIp = new Map();
  /** @type {Set<string>} */
  const activeSockets = new Set();
  /** @type {Map<string, ReturnType<typeof createTokenBucket>>} */
  const messageBuckets = new Map();
  /** @type {Map<string, ReturnType<typeof createTokenBucket>>} */
  const typingBuckets = new Map();
  /** @type {Map<string, ReturnType<typeof createTokenBucket>>} */
  const fileOfferBuckets = new Map();
  /** @type {Map<string, ReturnType<typeof createTokenBucket>>} */
  const signalBuckets = new Map();

  /**
   * Socket.IO middleware enforcing global client cap and per-IP socket cap.
   */
  function connectionMiddleware(socket, next) {
    const ip = getSocketIp(socket);

    if (activeSockets.size >= maxClients) {
      log?.warn('WARN', 'Connection rejected: server capacity reached', {
        socketId: socket.id,
        ip,
        activeSockets: activeSockets.size,
        maxClients,
      });
      return next(new Error('Server is at capacity. Please try again later.'));
    }

    let ipSockets = socketsByIp.get(ip);
    if (ipSockets && ipSockets.size >= maxSocketsPerIp) {
      log?.warn('WARN', 'Connection rejected: per-IP socket limit reached', {
        socketId: socket.id,
        ip,
        ipConnections: ipSockets.size,
        maxSocketsPerIp,
      });
      return next(
        new Error('Too many concurrent connections from this IP address.')
      );
    }

    if (!ipSockets) {
      ipSockets = new Set();
      socketsByIp.set(ip, ipSockets);
    }

    ipSockets.add(socket.id);
    activeSockets.add(socket.id);
    messageBuckets.set(
      socket.id,
      createTokenBucket(MESSAGE_BUCKET_CAPACITY, MESSAGE_REFILL_PER_SEC)
    );
    typingBuckets.set(
      socket.id,
      createTokenBucket(TYPING_BUCKET_CAPACITY, TYPING_REFILL_PER_SEC)
    );
    fileOfferBuckets.set(
      socket.id,
      createTokenBucket(FILE_OFFER_BUCKET_CAPACITY, FILE_OFFER_REFILL_PER_SEC)
    );
    signalBuckets.set(
      socket.id,
      createTokenBucket(SIGNAL_BUCKET_CAPACITY, SIGNAL_REFILL_PER_SEC)
    );

    socket.data.clientIp = ip;
    return next();
  }

  function consumeMessage(socketId) {
    const bucket = messageBuckets.get(socketId);
    if (!bucket) return false;
    return consumeToken(bucket);
  }

  function consumeTyping(socketId) {
    const bucket = typingBuckets.get(socketId);
    if (!bucket) return false;
    return consumeToken(bucket);
  }

  function consumeFileOffer(socketId) {
    const bucket = fileOfferBuckets.get(socketId);
    if (!bucket) return false;
    return consumeToken(bucket);
  }

  function consumeSignal(socketId) {
    const bucket = signalBuckets.get(socketId);
    if (!bucket) return false;
    return consumeToken(bucket);
  }

  function releaseSocket(socket) {
    activeSockets.delete(socket.id);
    messageBuckets.delete(socket.id);
    typingBuckets.delete(socket.id);
    fileOfferBuckets.delete(socket.id);
    signalBuckets.delete(socket.id);

    const ip = socket.data?.clientIp || getSocketIp(socket);
    const ipSockets = socketsByIp.get(ip);
    if (ipSockets) {
      ipSockets.delete(socket.id);
      if (ipSockets.size === 0) {
        socketsByIp.delete(ip);
      }
    }
  }

  return {
    connectionMiddleware,
    consumeMessage,
    consumeTyping,
    consumeFileOffer,
    consumeSignal,
    releaseSocket,
    getActiveSocketCount: () => activeSockets.size,
  };
}
