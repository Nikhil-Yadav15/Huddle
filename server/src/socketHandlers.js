import { randomUUID } from 'node:crypto';

const JOINED_ROOM = 'joined';
const TYPING_TTL_MS = 5000;
const MAX_NAME_LENGTH = 32;
const MAX_TEXT_LENGTH = 4000;
const RATE_LIMIT_ERROR =
  "You're sending messages too fast. Try again in a moment.";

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

  /** @type {Map<string, { id: string, name: string, socketId: string, joinedAt: number, ip: string }>} */
  const participantsById = new Map();
  /** @type {Map<string, string>} */
  const socketIdToUserId = new Map();
  /** @type {Map<string, string>} */
  const activeNames = new Map();
  /** @type {Map<string, Map<string, ReturnType<typeof setTimeout>>>} */
  const typingTimers = new Map();

  function getParticipantsList() {
    return Array.from(participantsById.values(), ({ id, name }) => ({
      id,
      name,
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
          user: { id: existing.id, name: existing.name },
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
      const user = { id, name };

      participantsById.set(id, {
        id,
        name,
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

      const message = {
        id: randomUUID(),
        fromId: sender.id,
        toId: target.id,
        fromName: sender.name,
        text,
        timestamp: new Date().toISOString(),
      };

      io.to(target.socketId).emit('dm:receive', message);
      log?.info('CHAT', 'DM routed', {
        msgId: message.id.slice(0, 8),
        from: `${sender.name}(${sender.id})`,
        to: `${target.name}(${target.id})`,
        chars: text.length,
      });
      sendAck(ack, { ok: true, message });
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

      const message = {
        id: randomUUID(),
        fromId: sender.id,
        fromName: sender.name,
        text,
        timestamp: new Date().toISOString(),
      };

      socket.to(JOINED_ROOM).emit('group:receive', message);
      log?.info('CHAT', 'Everyone broadcast', {
        msgId: message.id.slice(0, 8),
        from: `${sender.name}(${sender.id})`,
        recipients: Math.max(0, participantsById.size - 1),
        chars: text.length,
      });
      sendAck(ack, { ok: true, message });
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

    socket.on('disconnect', (reason) => {
      const userId = socketIdToUserId.get(socket.id);
      let departedUser = null;

      if (userId) {
        departedUser = participantsById.get(userId) || null;
        clearAllTypingForUser(departedUser);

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
}
