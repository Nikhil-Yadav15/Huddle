import { randomUUID } from 'node:crypto';

const JOINED_ROOM = 'joined';
const TYPING_TTL_MS = 5000;
const MAX_NAME_LENGTH = 32;
const MAX_TEXT_LENGTH = 4000;
const MAX_REPLY_SNIPPET_LENGTH = 160;
const MAX_REASON_LENGTH = 64;
const MAX_MESSAGE_META_ENTRIES = 5000;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_FILE_NAME_LENGTH = 180;
const ALLOWED_REACTION_EMOJIS = new Set([
  '👍',
  '❤️',
  '😂',
  '😮',
  '🔥',
  '🎉',
  '👀',
  '🙌',
  '😢',
  '🙏',
]);
const RATE_LIMIT_ERROR =
  "You're sending messages too fast. Try again in a moment.";
const FILE_RATE_LIMIT_ERROR =
  'Too many file offers at once. Please wait a moment.';
const MIME_TYPE_REGEX =
  /^[a-z0-9][a-z0-9!#$&^_.+-]{0,60}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,60}$/;
const TRANSFER_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

/**
 * Strip control characters, collapse internal newlines, trim whitespace,
 * and enforce 1..32 characters. Returns null if invalid.
 */
function sanitizeName(raw) {
  if (typeof raw !== 'string') return null;

  const cleaned = raw
    .replace(/[ \t]*[\r\n]+[ \t]*/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .trim();

  if (cleaned.length < 1 || cleaned.length > MAX_NAME_LENGTH) {
    return null;
  }
  return cleaned;
}

/**
 * Strip unsafe control characters (preserving \n and emojis), trim leading/trailing
 * whitespace, and enforce 1..4000 characters. Returns null if invalid.
 */
function sanitizeText(raw) {
  if (typeof raw !== 'string') return null;

  const cleaned = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, '')
    .trim();

  if (cleaned.length < 1 || cleaned.length > MAX_TEXT_LENGTH) {
    return null;
  }
  return cleaned;
}

function sanitizeFileName(raw) {
  if (typeof raw !== 'string') return null;

  const cleaned = raw
    .replace(/[/\\]/g, '_')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    cleaned.length < 1 ||
    cleaned.length > MAX_FILE_NAME_LENGTH ||
    cleaned === '.' ||
    cleaned === '..'
  ) {
    return null;
  }
  return cleaned;
}

function sanitizeMimeType(raw) {
  if (typeof raw !== 'string') return 'application/octet-stream';
  const cleaned = raw.trim().toLowerCase();
  if (!MIME_TYPE_REGEX.test(cleaned)) {
    return 'application/octet-stream';
  }
  return cleaned;
}

function sanitizeTransferId(raw) {
  if (typeof raw !== 'string') return null;
  return TRANSFER_ID_REGEX.test(raw) ? raw : null;
}

function sanitizeAvatarSeed(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return /^[a-zA-Z0-9_-]{1,48}$/.test(trimmed) ? trimmed : null;
}

function sanitizeReason(raw) {
  if (typeof raw !== 'string') return 'Cancelled';
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_REASON_LENGTH);
  return cleaned || 'Cancelled';
}

function sanitizeReplyTo(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeTransferId(raw.id);
  const fromName = sanitizeName(raw.fromName);
  const fromId = typeof raw.fromId === 'string' && raw.fromId.length <= 64 ? raw.fromId : null;
  if (!id || !fromName) return null;

  const kind = raw.kind === 'file' ? 'file' : 'text';
  if (kind === 'file') {
    const fileName = sanitizeFileName(raw.text || raw.name) || 'Attachment';
    return { id, fromId, fromName, kind: 'file', text: fileName };
  }

  const rawText = typeof raw.text === 'string' ? raw.text : '';
  const snippet = rawText
    .replace(/\r\n?/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_REPLY_SNIPPET_LENGTH);
  if (!snippet) return null;

  return { id, fromId, fromName, kind: 'text', text: snippet };
}

function isValidWebRtcSignal(signal) {
  if (!signal || typeof signal !== 'object') return false;
  if (signal.sdp && typeof signal.sdp === 'object') {
    const type = signal.sdp.type;
    const sdp = signal.sdp.sdp;
    return (
      (type === 'offer' || type === 'answer') &&
      typeof sdp === 'string' &&
      sdp.length > 0
    );
  }
  if ('candidate' in signal) {
    return (
      signal.candidate === null ||
      (typeof signal.candidate === 'object' &&
        typeof signal.candidate.candidate === 'string')
    );
  }
  return false;
}

function sendAck(ack, payload) {
  if (typeof ack === 'function') {
    ack(payload);
  }
}

/**
 * Register Socket.IO event handlers per PROTOCOL.md.
 */
export function registerSocketHandlers(io, rateLimiter, log = null) {
  let nextUserSeq = 0;

  /** @type {Map<string, { id: string, name: string, status: 'online' | 'away', socketId: string, joinedAt: number, ip: string }>} */
  const participantsById = new Map();
  /** @type {Map<string, string>} */
  const socketIdToUserId = new Map();
  /** @type {Map<string, string>} */
  const activeNames = new Map();
  /** @type {Map<string, Map<string, ReturnType<typeof setTimeout>>>} */
  const typingTimers = new Map();
  /**
   * Ephemeral active 1-on-1 call pairing ONLY (zero media ever touches server).
   * @type {Map<string, { callId: string, peerId: string }>}
   */
  const activeCallsByUser = new Map();

  function clearCallPair(userId, callId = null) {
    const entry = activeCallsByUser.get(userId);
    if (!entry) return null;
    if (callId && entry.callId !== callId) return null;

    activeCallsByUser.delete(userId);
    const peerEntry = activeCallsByUser.get(entry.peerId);
    if (peerEntry && peerEntry.callId === entry.callId) {
      activeCallsByUser.delete(entry.peerId);
    }
    return entry;
  }

  /**
   * Ephemeral ownership metadata ONLY (no message text is ever stored).
   * @type {Map<string, { fromId: string, targetId: string, isGroup: boolean, createdAt: number }>}
   */
  const messageMeta = new Map();

  function recordMessageMeta(messageId, fromId, targetId, isGroup) {
    if (messageMeta.size >= MAX_MESSAGE_META_ENTRIES) {
      const oldestKey = messageMeta.keys().next().value;
      if (oldestKey !== undefined) {
        messageMeta.delete(oldestKey);
      }
    }
    messageMeta.set(messageId, {
      fromId,
      targetId,
      isGroup,
      createdAt: Date.now(),
    });
  }

  function pruneUserMessageMeta(userId) {
    for (const [msgId, meta] of messageMeta.entries()) {
      if (meta.fromId === userId || (!meta.isGroup && meta.targetId === userId)) {
        messageMeta.delete(msgId);
      }
    }
  }

  function getParticipantsList() {
    return Array.from(participantsById.values(), ({ id, name, status, avatarSeed }) => ({
      id,
      name,
      status: status || 'online',
      ...(avatarSeed ? { avatarSeed } : {}),
    }));
  }

  function getSender(socketId) {
    const userId = socketIdToUserId.get(socketId);
    if (!userId) return null;
    return participantsById.get(userId) || null;
  }

  function emitTypingUpdate(sender, targetId, isTyping) {
    if (targetId === 'everyone') {
      io.to(JOINED_ROOM).except(sender.socketId).emit('typing:update', {
        chatId: 'everyone',
        userId: sender.id,
        userName: sender.name,
        isTyping,
      });
      return;
    }

    const target = participantsById.get(targetId);
    if (target) {
      io.to(target.socketId).emit('typing:update', {
        chatId: sender.id,
        userId: sender.id,
        userName: sender.name,
        isTyping,
      });
    }
  }

  function clearTypingForTarget(sender, targetId, shouldEmitStop = true) {
    if (!sender) return;
    const userTimers = typingTimers.get(sender.id);
    if (!userTimers) return;

    const timer = userTimers.get(targetId);
    if (!timer) return;

    clearTimeout(timer);
    userTimers.delete(targetId);
    if (userTimers.size === 0) {
      typingTimers.delete(sender.id);
    }

    if (shouldEmitStop) {
      emitTypingUpdate(sender, targetId, false);
    }
  }

  function clearAllTypingForUser(sender) {
    if (!sender) return;
    const userTimers = typingTimers.get(sender.id);
    if (!userTimers) return;

    for (const [targetId, timer] of userTimers.entries()) {
      clearTimeout(timer);
      emitTypingUpdate(sender, targetId, false);
    }
    typingTimers.delete(sender.id);
  }

  io.on('connection', (socket) => {
    const clientIp = socket.data?.clientIp || 'unknown';
    const connectedAt = Date.now();
    const initialTransport = socket.conn?.transport?.name || 'unknown';

    log?.info('CONN', 'Client socket connected', {
      socketId: socket.id,
      ip: clientIp,
      transport: initialTransport,
      activeSockets: rateLimiter.getActiveSocketCount?.() ?? undefined,
    });

    socket.conn?.on('upgrade', (transport) => {
      log?.debug('CONN', 'Transport upgraded', {
        socketId: socket.id,
        transport: transport?.name,
      });
    });

    socket.on('join', (payload, ack) => {
      const existing = getSender(socket.id);
      if (existing) {
        sendAck(ack, {
          ok: true,
          user: {
            id: existing.id,
            name: existing.name,
            status: existing.status || 'online',
            ...(existing.avatarSeed ? { avatarSeed: existing.avatarSeed } : {}),
          },
          participants: getParticipantsList(),
        });
        return;
      }

      const name = sanitizeName(payload?.name);
      if (!name) {
        log?.warn('WARN', 'Join rejected: invalid display name', {
          socketId: socket.id,
          ip: clientIp,
        });
        sendAck(ack, {
          ok: false,
          error: 'Display name must be between 1 and 32 characters.',
        });
        return;
      }

      const lowerName = name.toLowerCase();
      if (activeNames.has(lowerName)) {
        const holderId = activeNames.get(lowerName);
        log?.warn('WARN', 'Join rejected: duplicate active display name', {
          attemptedName: name,
          heldBy: holderId,
          socketId: socket.id,
          ip: clientIp,
        });
        sendAck(ack, {
          ok: false,
          error: `Display name "${name}" is already in use. Please choose another.`,
        });
        return;
      }

      const id = `u-${++nextUserSeq}-${randomUUID().slice(0, 8)}`;
      const avatarSeed = sanitizeAvatarSeed(payload?.avatarSeed);
      const user = {
        id,
        name,
        status: 'online',
        ...(avatarSeed ? { avatarSeed } : {}),
      };

      participantsById.set(id, {
        id,
        name,
        status: 'online',
        avatarSeed,
        socketId: socket.id,
        joinedAt: Date.now(),
        ip: clientIp,
      });
      socketIdToUserId.set(socket.id, id);
      activeNames.set(lowerName, id);
      socket.join(JOINED_ROOM);

      const list = getParticipantsList();
      io.to(JOINED_ROOM).emit('participants:update', list);
      log?.info('JOIN', 'Client joined workspace', {
        userId: id,
        name,
        socketId: socket.id,
        ip: clientIp,
        online: list.length,
        everyoneUnlocked: list.length >= 3,
      });
      sendAck(ack, {
        ok: true,
        user,
        participants: list,
      });
    });

    socket.on('dm:send', (payload, ack) => {
      const sender = getSender(socket.id);
      if (!sender) {
        log?.warn('WARN', 'DM rejected: client not joined', {
          socketId: socket.id,
          ip: clientIp,
        });
        sendAck(ack, {
          ok: false,
          error: 'You must join before sending messages.',
        });
        return;
      }

      if (!rateLimiter.consumeMessage(socket.id)) {
        log?.warn('WARN', 'DM rate-limited', {
          userId: sender.id,
          name: sender.name,
          ip: clientIp,
        });
        sendAck(ack, { ok: false, error: RATE_LIMIT_ERROR });
        return;
      }

      const toId = payload?.toId;
      const target =
        typeof toId === 'string' && toId !== sender.id
          ? participantsById.get(toId)
          : null;
      if (!target) {
        log?.warn('WARN', 'DM rejected: recipient unavailable', {
          fromId: sender.id,
          toId: typeof toId === 'string' ? toId : 'invalid',
        });
        sendAck(ack, {
          ok: false,
          error: 'Recipient is not currently connected.',
        });
        return;
      }

      const text = sanitizeText(payload?.text);
      if (!text) {
        log?.warn('WARN', 'DM rejected: invalid message length', {
          fromId: sender.id,
          toId: target.id,
        });
        sendAck(ack, {
          ok: false,
          error: 'Message must be between 1 and 4000 characters.',
        });
        return;
      }

      clearTypingForTarget(sender, target.id, true);

      const replyTo = sanitizeReplyTo(payload?.replyTo);

      const message = {
        id: randomUUID(),
        fromId: sender.id,
        toId: target.id,
        fromName: sender.name,
        text,
        timestamp: new Date().toISOString(),
        ...(replyTo ? { replyTo } : {}),
      };

      recordMessageMeta(message.id, sender.id, target.id, false);
      io.to(target.socketId).emit('dm:receive', message);
      log?.info('CHAT', 'DM routed', {
        msgId: message.id.slice(0, 8),
        from: `${sender.name}(${sender.id})`,
        to: `${target.name}(${target.id})`,
        chars: text.length,
      });
      sendAck(ack, { ok: true, message });
    });

    socket.on('dm:delivered', (payload) => {
      if (!rateLimiter.consumeSignal(socket.id)) return;
      const sender = getSender(socket.id);
      if (!sender) return;

      const toId = payload?.toId;
      const target =
        typeof toId === 'string' &&
        toId !== 'everyone' &&
        toId !== sender.id
          ? participantsById.get(toId)
          : null;
      if (!target) return;

      const messageId = sanitizeTransferId(payload?.messageId);
      if (!messageId) return;

      io.to(target.socketId).emit('dm:status', {
        chatId: sender.id,
        messageId,
        status: 'delivered',
      });
      log?.debug('CHAT', 'DM delivered ack', {
        msgId: messageId.slice(0, 8),
        by: sender.id,
        to: target.id,
      });
    });

    socket.on('dm:read', (payload) => {
      if (!rateLimiter.consumeSignal(socket.id)) return;
      const sender = getSender(socket.id);
      if (!sender) return;

      const toId = payload?.toId;
      const target =
        typeof toId === 'string' &&
        toId !== 'everyone' &&
        toId !== sender.id
          ? participantsById.get(toId)
          : null;
      if (!target) return;

      io.to(target.socketId).emit('dm:read', {
        chatId: sender.id,
        readAt: new Date().toISOString(),
      });
      log?.debug('CHAT', 'DM read receipt', {
        by: sender.id,
        to: target.id,
      });
    });

    socket.on('group:send', (payload, ack) => {
      const sender = getSender(socket.id);
      if (!sender) {
        log?.warn('WARN', 'Group message rejected: client not joined', {
          socketId: socket.id,
          ip: clientIp,
        });
        sendAck(ack, {
          ok: false,
          error: 'You must join before sending messages.',
        });
        return;
      }

      if (!rateLimiter.consumeMessage(socket.id)) {
        log?.warn('WARN', 'Group message rate-limited', {
          userId: sender.id,
          name: sender.name,
          ip: clientIp,
        });
        sendAck(ack, { ok: false, error: RATE_LIMIT_ERROR });
        return;
      }

      const text = sanitizeText(payload?.text);
      if (!text) {
        log?.warn('WARN', 'Group message rejected: invalid message length', {
          fromId: sender.id,
        });
        sendAck(ack, {
          ok: false,
          error: 'Message must be between 1 and 4000 characters.',
        });
        return;
      }

      clearTypingForTarget(sender, 'everyone', true);

      const replyTo = sanitizeReplyTo(payload?.replyTo);

      const message = {
        id: randomUUID(),
        fromId: sender.id,
        fromName: sender.name,
        text,
        timestamp: new Date().toISOString(),
        ...(replyTo ? { replyTo } : {}),
      };

      recordMessageMeta(message.id, sender.id, 'everyone', true);
      socket.to(JOINED_ROOM).emit('group:receive', message);
      log?.info('CHAT', 'Everyone broadcast', {
        msgId: message.id.slice(0, 8),
        from: `${sender.name}(${sender.id})`,
        recipients: Math.max(0, participantsById.size - 1),
        chars: text.length,
      });
      sendAck(ack, { ok: true, message });
    });

    socket.on('message:edit', (payload, ack) => {
      const sender = getSender(socket.id);
      if (!sender) {
        sendAck(ack, { ok: false, error: 'You must join before editing messages.' });
        return;
      }
      if (!rateLimiter.consumeMessage(socket.id)) {
        sendAck(ack, { ok: false, error: RATE_LIMIT_ERROR });
        return;
      }

      const messageId = sanitizeTransferId(payload?.messageId);
      const chatId = payload?.chatId;
      const text = sanitizeText(payload?.text);
      if (!messageId || !text || typeof chatId !== 'string') {
        sendAck(ack, { ok: false, error: 'Invalid edit request.' });
        return;
      }

      const meta = messageMeta.get(messageId);
      if (!meta || meta.fromId !== sender.id) {
        sendAck(ack, { ok: false, error: 'You can only edit your own messages.' });
        return;
      }

      const editedAt = new Date().toISOString();

      if (meta.isGroup && chatId === 'everyone') {
        const update = { chatId: 'everyone', messageId, text, editedAt, fromId: sender.id };
        socket.to(JOINED_ROOM).emit('message:edited', update);
        sendAck(ack, { ok: true, ...update });
        return;
      }

      if (!meta.isGroup && chatId === meta.targetId) {
        const target = participantsById.get(meta.targetId);
        if (!target) {
          sendAck(ack, { ok: false, error: 'Recipient is no longer connected.' });
          return;
        }
        io.to(target.socketId).emit('message:edited', {
          chatId: sender.id,
          messageId,
          text,
          editedAt,
          fromId: sender.id,
        });
        sendAck(ack, {
          ok: true,
          chatId: target.id,
          messageId,
          text,
          editedAt,
          fromId: sender.id,
        });
        return;
      }

      sendAck(ack, { ok: false, error: 'Conversation mismatch.' });
    });

    socket.on('message:delete', (payload, ack) => {
      const sender = getSender(socket.id);
      if (!sender) {
        sendAck(ack, { ok: false, error: 'You must join before deleting messages.' });
        return;
      }
      if (!rateLimiter.consumeMessage(socket.id)) {
        sendAck(ack, { ok: false, error: RATE_LIMIT_ERROR });
        return;
      }

      const messageId = sanitizeTransferId(payload?.messageId);
      const chatId = payload?.chatId;
      if (!messageId || typeof chatId !== 'string') {
        sendAck(ack, { ok: false, error: 'Invalid delete request.' });
        return;
      }

      const meta = messageMeta.get(messageId);
      if (!meta || meta.fromId !== sender.id) {
        sendAck(ack, { ok: false, error: 'You can only delete your own messages.' });
        return;
      }

      if (meta.isGroup && chatId === 'everyone') {
        messageMeta.delete(messageId);
        const update = { chatId: 'everyone', messageId, fromId: sender.id };
        socket.to(JOINED_ROOM).emit('message:deleted', update);
        sendAck(ack, { ok: true, ...update });
        return;
      }

      if (!meta.isGroup && chatId === meta.targetId) {
        messageMeta.delete(messageId);
        const target = participantsById.get(meta.targetId);
        if (target) {
          io.to(target.socketId).emit('message:deleted', {
            chatId: sender.id,
            messageId,
            fromId: sender.id,
          });
        }
        sendAck(ack, { ok: true, chatId: meta.targetId, messageId, fromId: sender.id });
        return;
      }

      sendAck(ack, { ok: false, error: 'Conversation mismatch.' });
    });

    socket.on('message:react', (payload, ack) => {
      const sender = getSender(socket.id);
      if (!sender) {
        sendAck(ack, { ok: false, error: 'You must join first.' });
        return;
      }
      if (!rateLimiter.consumeTyping(socket.id)) {
        sendAck(ack, { ok: false, error: 'Too many reactions too quickly.' });
        return;
      }

      const messageId = sanitizeTransferId(payload?.messageId);
      const chatId = payload?.chatId;
      const emoji = typeof payload?.emoji === 'string' ? payload.emoji.trim() : '';
      if (!messageId || typeof chatId !== 'string' || !ALLOWED_REACTION_EMOJIS.has(emoji)) {
        sendAck(ack, { ok: false, error: 'Invalid reaction.' });
        return;
      }

      if (chatId === 'everyone') {
        const update = {
          chatId: 'everyone',
          messageId,
          emoji,
          userId: sender.id,
          userName: sender.name,
        };
        socket.to(JOINED_ROOM).emit('message:reaction', update);
        sendAck(ack, { ok: true, ...update });
        return;
      }

      const target =
        chatId !== sender.id ? participantsById.get(chatId) : null;
      if (!target) {
        sendAck(ack, { ok: false, error: 'Recipient is not currently connected.' });
        return;
      }

      io.to(target.socketId).emit('message:reaction', {
        chatId: sender.id,
        messageId,
        emoji,
        userId: sender.id,
        userName: sender.name,
      });
      sendAck(ack, {
        ok: true,
        chatId: target.id,
        messageId,
        emoji,
        userId: sender.id,
        userName: sender.name,
      });
    });

    socket.on('typing:start', (payload) => {
      if (!rateLimiter.consumeTyping(socket.id)) return;

      const sender = getSender(socket.id);
      if (!sender) return;

      const targetId = payload?.targetId;
      if (typeof targetId !== 'string') return;
      if (
        targetId !== 'everyone' &&
        (targetId === sender.id || !participantsById.has(targetId))
      ) {
        return;
      }

      let userTimers = typingTimers.get(sender.id);
      if (!userTimers) {
        userTimers = new Map();
        typingTimers.set(sender.id, userTimers);
      }

      const existingTimer = userTimers.get(targetId);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }

      const timer = setTimeout(() => {
        const currentSender = participantsById.get(sender.id);
        clearTypingForTarget(currentSender, targetId, true);
      }, TYPING_TTL_MS);

      userTimers.set(targetId, timer);
      emitTypingUpdate(sender, targetId, true);
      log?.debug('TYPE', 'Typing started', {
        userId: sender.id,
        name: sender.name,
        targetId,
      });
    });

    socket.on('typing:stop', (payload) => {
      if (!rateLimiter.consumeTyping(socket.id)) return;

      const sender = getSender(socket.id);
      if (!sender) return;

      const targetId = payload?.targetId;
      if (typeof targetId !== 'string') return;
      if (
        targetId !== 'everyone' &&
        (targetId === sender.id || !participantsById.has(targetId))
      ) {
        return;
      }

      const userTimers = typingTimers.get(sender.id);
      if (userTimers?.has(targetId)) {
        clearTypingForTarget(sender, targetId, true);
      } else {
        emitTypingUpdate(sender, targetId, false);
      }
      log?.debug('TYPE', 'Typing stopped', {
        userId: sender.id,
        name: sender.name,
        targetId,
      });
    });

    socket.on('presence:status', (payload) => {
      if (!rateLimiter.consumeTyping(socket.id)) return;

      const sender = getSender(socket.id);
      if (!sender) return;

      const status = payload?.status;
      if (status !== 'online' && status !== 'away') return;
      if (sender.status === status) return;

      sender.status = status;
      io.to(JOINED_ROOM).emit('participants:update', getParticipantsList());
      log?.debug('PRESENCE', 'Status updated', {
        userId: sender.id,
        name: sender.name,
        status,
      });
    });

    socket.on('profile:avatar', (payload, ack) => {
      if (!rateLimiter.consumeTyping(socket.id)) {
        sendAck(ack, { ok: false, error: 'Too many avatar updates.' });
        return;
      }
      const sender = getSender(socket.id);
      if (!sender) {
        sendAck(ack, { ok: false, error: 'You must join first.' });
        return;
      }

      const avatarSeed = sanitizeAvatarSeed(payload?.avatarSeed);
      if (!avatarSeed) {
        sendAck(ack, { ok: false, error: 'Invalid avatar seed.' });
        return;
      }
      if (sender.avatarSeed === avatarSeed) {
        sendAck(ack, { ok: true, avatarSeed });
        return;
      }

      sender.avatarSeed = avatarSeed;
      io.to(JOINED_ROOM).emit('participants:update', getParticipantsList());
      sendAck(ack, { ok: true, avatarSeed });
    });

    socket.on('file:offer', (payload, ack) => {
      const sender = getSender(socket.id);
      if (!sender) {
        sendAck(ack, {
          ok: false,
          error: 'You must join before sending files.',
        });
        return;
      }

      if (!rateLimiter.consumeFileOffer(socket.id)) {
        log?.warn('WARN', 'File offer rate-limited', {
          userId: sender.id,
          name: sender.name,
          ip: clientIp,
        });
        sendAck(ack, { ok: false, error: FILE_RATE_LIMIT_ERROR });
        return;
      }

      const toId = payload?.toId;
      const target =
        typeof toId === 'string' &&
        toId !== 'everyone' &&
        toId !== sender.id
          ? participantsById.get(toId)
          : null;
      if (!target) {
        sendAck(ack, {
          ok: false,
          error: 'Recipient is not currently connected.',
        });
        return;
      }

      const transferId = sanitizeTransferId(payload?.transferId);
      if (!transferId) {
        sendAck(ack, { ok: false, error: 'Invalid file transfer ID.' });
        return;
      }

      const size = payload?.size;
      if (!Number.isInteger(size) || size < 1 || size > MAX_FILE_SIZE_BYTES) {
        log?.warn('WARN', 'File offer rejected: invalid size', {
          fromId: sender.id,
          toId: target.id,
          size,
        });
        sendAck(ack, {
          ok: false,
          error: 'File size must be between 1 byte and 10 MB.',
        });
        return;
      }

      const name = sanitizeFileName(payload?.name);
      if (!name) {
        sendAck(ack, { ok: false, error: 'Invalid file name.' });
        return;
      }

      const mimeType = sanitizeMimeType(payload?.mimeType);
      const offer = {
        transferId,
        fromId: sender.id,
        toId: target.id,
        fromName: sender.name,
        name,
        size,
        mimeType,
        timestamp: new Date().toISOString(),
      };

      io.to(target.socketId).emit('file:offer', offer);
      log?.info('CHAT', 'P2P file offer relayed', {
        transferId,
        from: `${sender.name}(${sender.id})`,
        to: `${target.name}(${target.id})`,
        bytes: size,
      });
      sendAck(ack, { ok: true, offer });
    });

    socket.on('file:respond', (payload, ack) => {
      if (!rateLimiter.consumeSignal(socket.id)) {
        sendAck(ack, { ok: false, error: 'Too many requests.' });
        return;
      }
      const sender = getSender(socket.id);
      if (!sender) {
        sendAck(ack, { ok: false, error: 'You must join first.' });
        return;
      }

      const toId = payload?.toId;
      const target =
        typeof toId === 'string' &&
        toId !== 'everyone' &&
        toId !== sender.id
          ? participantsById.get(toId)
          : null;
      if (!target) {
        sendAck(ack, {
          ok: false,
          error: 'Sender is no longer connected.',
        });
        return;
      }

      const transferId = sanitizeTransferId(payload?.transferId);
      if (!transferId) {
        sendAck(ack, { ok: false, error: 'Invalid file transfer ID.' });
        return;
      }

      const accepted = Boolean(payload?.accepted);
      io.to(target.socketId).emit('file:response', {
        transferId,
        fromId: sender.id,
        accepted,
      });
      log?.info('CHAT', accepted ? 'P2P file accepted' : 'P2P file declined', {
        transferId,
        by: `${sender.name}(${sender.id})`,
        to: `${target.name}(${target.id})`,
      });
      sendAck(ack, { ok: true });
    });

    socket.on('file:cancel', (payload) => {
      if (!rateLimiter.consumeSignal(socket.id)) return;
      const sender = getSender(socket.id);
      if (!sender) return;

      const toId = payload?.toId;
      const target =
        typeof toId === 'string' &&
        toId !== 'everyone' &&
        toId !== sender.id
          ? participantsById.get(toId)
          : null;
      if (!target) return;

      const transferId = sanitizeTransferId(payload?.transferId);
      if (!transferId) return;

      const reason = sanitizeReason(payload?.reason);
      io.to(target.socketId).emit('file:cancelled', {
        transferId,
        fromId: sender.id,
        reason,
      });
      log?.info('CHAT', 'P2P file cancelled', {
        transferId,
        by: `${sender.name}(${sender.id})`,
        reason,
      });
    });

    socket.on('webrtc:signal', (payload) => {
      if (!rateLimiter.consumeSignal(socket.id)) return;

      const sender = getSender(socket.id);
      if (!sender) return;

      const toId = payload?.toId;
      const target =
        typeof toId === 'string' &&
        toId !== 'everyone' &&
        toId !== sender.id
          ? participantsById.get(toId)
          : null;
      if (!target) return;

      const transferId = sanitizeTransferId(payload?.transferId);
      if (!transferId) return;

      if (!isValidWebRtcSignal(payload?.signal)) return;

      io.to(target.socketId).emit('webrtc:signal', {
        transferId,
        fromId: sender.id,
        signal: payload.signal,
      });
    });

    // ─── 1-on-1 Audio / Video Call Signaling (P2P media never hits server) ───
    socket.on('call:invite', (payload, ack) => {
      if (!rateLimiter.consumeFileOffer(socket.id)) {
        sendAck(ack, { ok: false, error: 'Too many call attempts. Please wait a moment.' });
        return;
      }

      const sender = getSender(socket.id);
      if (!sender) {
        sendAck(ack, { ok: false, error: 'You must join before starting a call.' });
        return;
      }

      const toId = payload?.toId;
      const target =
        typeof toId === 'string' &&
        toId !== 'everyone' &&
        toId !== sender.id
          ? participantsById.get(toId)
          : null;
      if (!target) {
        sendAck(ack, { ok: false, error: 'Recipient is not currently online.' });
        return;
      }

      const callId = sanitizeTransferId(payload?.callId);
      if (!callId) {
        sendAck(ack, { ok: false, error: 'Invalid call ID.' });
        return;
      }

      const mediaType = payload?.mediaType === 'video' ? 'video' : 'audio';

      if (activeCallsByUser.has(sender.id)) {
        sendAck(ack, { ok: false, busy: true, error: 'You are already in a call.' });
        return;
      }

      if (activeCallsByUser.has(target.id)) {
        sendAck(ack, {
          ok: false,
          busy: true,
          error: `${target.name} is currently on another call.`,
        });
        return;
      }

      activeCallsByUser.set(sender.id, { callId, peerId: target.id });
      activeCallsByUser.set(target.id, { callId, peerId: sender.id });

      io.to(target.socketId).emit('call:incoming', {
        callId,
        fromId: sender.id,
        fromName: sender.name,
        mediaType,
        timestamp: new Date().toISOString(),
      });

      log?.info('CALL', '1-on-1 call invite relayed', {
        callId,
        mediaType,
        from: `${sender.name}(${sender.id})`,
        to: `${target.name}(${target.id})`,
      });
      sendAck(ack, { ok: true, callId });
    });

    socket.on('call:accept', (payload, ack) => {
      if (!rateLimiter.consumeSignal(socket.id)) {
        sendAck(ack, { ok: false, error: 'Too many requests.' });
        return;
      }

      const sender = getSender(socket.id);
      if (!sender) {
        sendAck(ack, { ok: false, error: 'You must join first.' });
        return;
      }

      const callId = sanitizeTransferId(payload?.callId);
      const entry = callId ? activeCallsByUser.get(sender.id) : null;
      if (!entry || entry.callId !== callId) {
        sendAck(ack, { ok: false, error: 'Call is no longer active.' });
        return;
      }

      const target = participantsById.get(entry.peerId);
      if (!target) {
        clearCallPair(sender.id, callId);
        sendAck(ack, { ok: false, error: 'Caller is no longer connected.' });
        return;
      }

      io.to(target.socketId).emit('call:accepted', {
        callId,
        fromId: sender.id,
      });
      log?.info('CALL', '1-on-1 call accepted', {
        callId,
        by: `${sender.name}(${sender.id})`,
        to: `${target.name}(${target.id})`,
      });
      sendAck(ack, { ok: true });
    });

    socket.on('call:reject', (payload) => {
      if (!rateLimiter.consumeSignal(socket.id)) return;
      const sender = getSender(socket.id);
      if (!sender) return;

      const callId = sanitizeTransferId(payload?.callId);
      const entry = callId ? clearCallPair(sender.id, callId) : null;
      if (!entry) return;

      const target = participantsById.get(entry.peerId);
      if (target) {
        io.to(target.socketId).emit('call:rejected', {
          callId,
          fromId: sender.id,
          reason: sanitizeReason(payload?.reason || 'Declined'),
        });
      }
      log?.info('CALL', '1-on-1 call rejected', {
        callId,
        by: `${sender.name}(${sender.id})`,
      });
    });

    socket.on('call:end', (payload) => {
      if (!rateLimiter.consumeSignal(socket.id)) return;
      const sender = getSender(socket.id);
      if (!sender) return;

      const callId = sanitizeTransferId(payload?.callId);
      const entry = callId ? clearCallPair(sender.id, callId) : null;
      if (!entry) return;

      const target = participantsById.get(entry.peerId);
      if (target) {
        io.to(target.socketId).emit('call:ended', {
          callId,
          fromId: sender.id,
          reason: sanitizeReason(payload?.reason || 'Ended'),
        });
      }
      log?.info('CALL', '1-on-1 call ended', {
        callId,
        by: `${sender.name}(${sender.id})`,
      });
    });

    socket.on('call:signal', (payload) => {
      if (!rateLimiter.consumeSignal(socket.id)) return;
      const sender = getSender(socket.id);
      if (!sender) return;

      const callId = sanitizeTransferId(payload?.callId);
      const entry = callId ? activeCallsByUser.get(sender.id) : null;
      if (!entry || entry.callId !== callId) return;

      const target = participantsById.get(entry.peerId);
      if (!target) return;

      if (!isValidWebRtcSignal(payload?.signal)) return;

      io.to(target.socketId).emit('call:signal', {
        callId,
        fromId: sender.id,
        signal: payload.signal,
      });
    });

    socket.on('call:media-state', (payload) => {
      if (!rateLimiter.consumeSignal(socket.id)) return;
      const sender = getSender(socket.id);
      if (!sender) return;

      const callId = sanitizeTransferId(payload?.callId);
      const entry = callId ? activeCallsByUser.get(sender.id) : null;
      if (!entry || entry.callId !== callId) return;

      const target = participantsById.get(entry.peerId);
      if (!target) return;

      io.to(target.socketId).emit('call:media-state', {
        callId,
        fromId: sender.id,
        micEnabled: Boolean(payload?.micEnabled),
        camEnabled: Boolean(payload?.camEnabled),
        screenSharing: Boolean(payload?.screenSharing),
      });
    });

    socket.on('disconnect', (reason) => {
      const userId = socketIdToUserId.get(socket.id);
      let departedUser = null;

      if (userId) {
        departedUser = participantsById.get(userId) || null;
        clearAllTypingForUser(departedUser);
        pruneUserMessageMeta(userId);

        const endedCall = clearCallPair(userId);
        if (endedCall) {
          const peer = participantsById.get(endedCall.peerId);
          if (peer) {
            io.to(peer.socketId).emit('call:ended', {
              callId: endedCall.callId,
              fromId: userId,
              reason: 'Peer disconnected',
            });
          }
        }

        socketIdToUserId.delete(socket.id);
        participantsById.delete(userId);

        if (departedUser) {
          const lowerName = departedUser.name.toLowerCase();
          if (activeNames.get(lowerName) === userId) {
            activeNames.delete(lowerName);
          }
        }

        io.to(JOINED_ROOM).emit('participants:update', getParticipantsList());
      }

      rateLimiter.releaseSocket(socket);

      if (departedUser) {
        log?.info('LEAVE', 'Client left workspace', {
          userId: departedUser.id,
          name: departedUser.name,
          releasedName: departedUser.name,
          reason,
          session: log.formatDuration(Date.now() - departedUser.joinedAt),
          online: participantsById.size,
        });
      } else {
        log?.info('CONN', 'Unjoined socket disconnected', {
          socketId: socket.id,
          ip: clientIp,
          reason,
          duration: log.formatDuration(Date.now() - connectedAt),
        });
      }
    });
  });

  function cleanup() {
    for (const userTimers of typingTimers.values()) {
      for (const timer of userTimers.values()) {
        clearTimeout(timer);
      }
    }
    typingTimers.clear();
    messageMeta.clear();
    activeCallsByUser.clear();
  }

  return {
    getOnlineCount: () => participantsById.size,
    cleanup,
  };
}
