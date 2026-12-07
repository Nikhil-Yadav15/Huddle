import { create } from 'zustand';
import {
  connectAndJoin,
  disconnectSocket,
  emitWebRtcSignal,
  socket,
} from '../lib/socket.js';
import {
  MAX_FILE_SIZE_BYTES,
  abortAllTransferSessions,
  abortTransferSession,
  abortTransfersForChat,
  handleIncomingWebRtcSignal,
  prepareIncomingTransfer,
  registerOutgoingFile,
  removeOutgoingFile,
  startOutgoingTransfer,
} from '../lib/webrtcTransfer.js';

const THEME_STORAGE_KEY = 'huddle-theme';

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved =
      window.localStorage.getItem(THEME_STORAGE_KEY) ||
      window.localStorage.getItem('zesting-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage access errors
  }
  if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function applyThemeToDom(theme) {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }
}

const initialTheme = getInitialTheme();
applyThemeToDom(initialTheme);

let sendErrorTimer = null;

function scheduleSendErrorClear(set) {
  if (sendErrorTimer) {
    clearTimeout(sendErrorTimer);
  }
  sendErrorTimer = setTimeout(() => {
    set({ sendError: null });
    sendErrorTimer = null;
  }, 5000);
}

function isTabVisible() {
  return (
    typeof document === 'undefined' || document.visibilityState === 'visible'
  );
}

function clearTypingForUser(typingByChat, chatId, userId) {
  const chatTyping = typingByChat[chatId];
  if (!chatTyping || !(userId in chatTyping)) {
    return typingByChat;
  }
  const nextChatTyping = { ...chatTyping };
  delete nextChatTyping[userId];
  return {
    ...typingByChat,
    [chatId]: nextChatTyping,
  };
}

function revokeChatBlobUrls(messages) {
  if (!Array.isArray(messages)) return;
  for (const msg of messages) {
    if (msg?.kind === 'file' && msg.blobUrl) {
      try {
        URL.revokeObjectURL(msg.blobUrl);
      } catch {
        // Ignore revoke failures
      }
    }
  }
}

function generateTransferId() {
  if (globalThis.crypto?.randomUUID) {
    return `ft-${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `ft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const IN_FLIGHT_FILE_STATUSES = new Set([
  'pending_acceptance',
  'connecting',
  'transferring',
]);

function markDepartedTransfersFailed(messagesByChat, prevParticipants, nextParticipants, myId) {
  const nextIds = new Set(nextParticipants.map((p) => p.id));
  let updatedMessagesByChat = messagesByChat;
  let changed = false;

  for (const prevPeer of prevParticipants) {
    if (!prevPeer?.id || prevPeer.id === myId || nextIds.has(prevPeer.id)) {
      continue;
    }

    abortTransfersForChat(prevPeer.id);
    const msgs = updatedMessagesByChat[prevPeer.id];
    if (!msgs || msgs.length === 0) continue;

    let chatChanged = false;
    const nextMsgs = msgs.map((m) => {
      if (m?.kind === 'file' && IN_FLIGHT_FILE_STATUSES.has(m.status)) {
        chatChanged = true;
        return {
          ...m,
          status: 'failed',
          error: 'Peer left the workspace before transfer finished.',
        };
      }
      return m;
    });

    if (chatChanged) {
      if (!changed) {
        updatedMessagesByChat = { ...updatedMessagesByChat };
        changed = true;
      }
      updatedMessagesByChat[prevPeer.id] = nextMsgs;
    }
  }

  return updatedMessagesByChat;
}

function mergeDepartedPeers({
  prevParticipants,
  nextParticipants,
  prevDepartedPeers,
  messagesByChat,
  activeChatId,
  myId,
}) {
  const onlineIds = new Set(nextParticipants.map((p) => p.id));
  const nextDeparted = { ...prevDepartedPeers };

  // Remove any ID that is currently online
  for (const id of onlineIds) {
    if (id in nextDeparted) {
      delete nextDeparted[id];
    }
  }

  // Record peers who just left if they have message history or are actively open
  for (const prevPeer of prevParticipants) {
    if (!prevPeer?.id || prevPeer.id === myId) continue;
    if (onlineIds.has(prevPeer.id)) continue;

    const hasHistory = (messagesByChat[prevPeer.id]?.length || 0) > 0;
    const isActive = activeChatId === prevPeer.id;

    if ((hasHistory || isActive) && !(prevPeer.id in nextDeparted)) {
      nextDeparted[prevPeer.id] = {
        id: prevPeer.id,
        name: prevPeer.name,
        leftAt: Date.now(),
      };
    }
  }

  return nextDeparted;
}

export const useChatStore = create((set, get) => ({
  theme: initialTheme,
  me: null,
  joinedName: null,
  participants: [],
  departedPeers: {},
  activeChatId: null,
  messagesByChat: {},
  unreadCounts: {},
  typingByChat: {},
  draftsByChat: {},
  connectionStatus: 'disconnected',
  isJoining: false,
  joinError: null,
  sendError: null,

  toggleTheme: () =>
    set((state) => {
      const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
      applyThemeToDom(nextTheme);
      return { theme: nextTheme };
    }),

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),

  clearJoinError: () => set({ joinError: null }),

  clearSendError: () => {
    if (sendErrorTimer) {
      clearTimeout(sendErrorTimer);
      sendErrorTimer = null;
    }
    set({ sendError: null });
  },

  setSendError: (error) => {
    set({ sendError: error });
    if (error) {
      scheduleSendErrorClear(set);
    }
  },

  setDraft: (chatId, text) =>
    set((state) => ({
      draftsByChat: {
        ...state.draftsByChat,
        [chatId]: text,
      },
    })),

  setActiveChat: (chatId) => {
    let shouldEmitRead = false;
    set((state) => {
      if (!chatId) {
        return { activeChatId: null, sendError: null };
      }

      const nextUnread = { ...state.unreadCounts };
      if (nextUnread[chatId]) {
        nextUnread[chatId] = 0;
      }

      let nextMessagesByChat = state.messagesByChat;
      const isOnlineDm =
        chatId !== 'everyone' &&
        state.participants.some((p) => p.id === chatId) &&
        isTabVisible();

      if (isOnlineDm) {
        const msgs = state.messagesByChat[chatId] || [];
        const hasUnreadIncoming = msgs.some(
          (m) => m.fromId === chatId && m.kind !== 'file' && !m.readByMe
        );
        if (hasUnreadIncoming) {
          shouldEmitRead = true;
          nextMessagesByChat = {
            ...state.messagesByChat,
            [chatId]: msgs.map((m) =>
              m.fromId === chatId && m.kind !== 'file' && !m.readByMe
                ? { ...m, readByMe: true }
                : m
            ),
          };
        }
      }

      return {
        activeChatId: chatId,
        unreadCounts: nextUnread,
        messagesByChat: nextMessagesByChat,
        sendError: null,
      };
    });

    if (shouldEmitRead && socket.connected) {
      socket.emit('dm:read', { toId: chatId });
    }
  },

  markActiveChatRead: () => {
    const state = get();
    const chatId = state.activeChatId;
    if (
      !chatId ||
      chatId === 'everyone' ||
      !state.me ||
      !socket.connected ||
      !isTabVisible()
    ) {
      return;
    }
    const isOnline = state.participants.some((p) => p.id === chatId);
    if (!isOnline) return;

    const msgs = state.messagesByChat[chatId] || [];
    const hasUnreadIncoming = msgs.some(
      (m) => m.fromId === chatId && m.kind !== 'file' && !m.readByMe
    );
    if (!hasUnreadIncoming) return;

    set((curr) => ({
      messagesByChat: {
        ...curr.messagesByChat,
        [chatId]: (curr.messagesByChat[chatId] || []).map((m) =>
          m.fromId === chatId && m.kind !== 'file' && !m.readByMe
            ? { ...m, readByMe: true }
            : m
        ),
      },
    }));
    socket.emit('dm:read', { toId: chatId });
  },

  deleteChat: (chatId) => {
    if (!chatId) return;
    abortTransfersForChat(chatId);
    const existingMessages = get().messagesByChat[chatId];
    revokeChatBlobUrls(existingMessages);

    set((state) => {
      const nextMessages = { ...state.messagesByChat };
      delete nextMessages[chatId];

      const nextUnread = { ...state.unreadCounts };
      delete nextUnread[chatId];

      const nextDrafts = { ...state.draftsByChat };
      delete nextDrafts[chatId];

      const nextDeparted = { ...state.departedPeers };
      delete nextDeparted[chatId];

      const nextTyping = { ...state.typingByChat };
      delete nextTyping[chatId];

      const closingActive = state.activeChatId === chatId;
      if (closingActive && sendErrorTimer) {
        clearTimeout(sendErrorTimer);
        sendErrorTimer = null;
      }

      return {
        messagesByChat: nextMessages,
        unreadCounts: nextUnread,
        draftsByChat: nextDrafts,
        departedPeers: nextDeparted,
        typingByChat: nextTyping,
        activeChatId: closingActive ? null : state.activeChatId,
        sendError: closingActive ? null : state.sendError,
      };
    });
  },

  joinWorkspace: (rawName) => {
    const trimmed = String(rawName ?? '').replace(/[\r\n]+/g, ' ').trim();
    if (!trimmed) {
      set({ joinError: 'Please enter a display name.' });
      return;
    }
    if (trimmed.length > 32) {
      set({ joinError: 'Display name must be 32 characters or fewer.' });
      return;
    }

    set({
      isJoining: true,
      joinError: null,
      connectionStatus: socket.connected ? 'connected' : 'connecting',
    });

    connectAndJoin(trimmed, useChatStore);
  },

  reconnectWorkspace: () => {
    const name = get().joinedName;
    if (!name || get().isJoining) return;
    set({
      isJoining: true,
      connectionStatus: socket.connected ? 'connected' : 'connecting',
    });
    connectAndJoin(name, useChatStore);
  },

  leaveWorkspace: () => {
    if (sendErrorTimer) {
      clearTimeout(sendErrorTimer);
      sendErrorTimer = null;
    }
    abortAllTransferSessions();
    const allMessages = Object.values(get().messagesByChat);
    for (const msgs of allMessages) {
      revokeChatBlobUrls(msgs);
    }
    disconnectSocket();
    set({
      me: null,
      joinedName: null,
      participants: [],
      departedPeers: {},
      activeChatId: null,
      messagesByChat: {},
      unreadCounts: {},
      typingByChat: {},
      draftsByChat: {},
      connectionStatus: 'disconnected',
      isJoining: false,
      joinError: null,
      sendError: null,
    });
  },

  handleJoinSuccess: (user, participants) =>
    set((state) => {
      const list = Array.isArray(participants) ? participants : [];
      const oldMeId = state.me?.id;
      let nextMessagesByChat = state.messagesByChat;

      // Preserve ownership alignment on own messages across socket reconnects
      if (oldMeId && oldMeId !== user.id) {
        nextMessagesByChat = {};
        for (const [chatId, msgs] of Object.entries(state.messagesByChat)) {
          nextMessagesByChat[chatId] = msgs.map((m) =>
            m.fromId === oldMeId ? { ...m, fromId: user.id } : m
          );
        }
      }

      const nextDepartedPeers = mergeDepartedPeers({
        prevParticipants: state.participants,
        nextParticipants: list,
        prevDepartedPeers: state.departedPeers,
        messagesByChat: nextMessagesByChat,
        activeChatId: state.activeChatId,
        myId: user.id,
      });

      let nextActiveChatId = state.activeChatId;
      if (nextActiveChatId === 'everyone' && list.length < 3) {
        nextActiveChatId = null;
      }

      return {
        me: user,
        joinedName: user.name,
        participants: list,
        departedPeers: nextDepartedPeers,
        messagesByChat: nextMessagesByChat,
        activeChatId: nextActiveChatId,
        isJoining: false,
        joinError: null,
        connectionStatus: 'connected',
      };
    }),

  handleJoinError: (error) =>
    set({
      isJoining: false,
      joinError: error,
    }),

  handleReconnectJoinFailure: (error) =>
    set({
      me: null,
      joinedName: null,
      participants: [],
      departedPeers: {},
      activeChatId: null,
      isJoining: false,
      joinError: error,
    }),

  handleParticipantsUpdate: (participants) =>
    set((state) => {
      const list = Array.isArray(participants) ? participants : [];
      const onlineIds = new Set(list.map((p) => p.id));

      const nextDepartedPeers = mergeDepartedPeers({
        prevParticipants: state.participants,
        nextParticipants: list,
        prevDepartedPeers: state.departedPeers,
        messagesByChat: state.messagesByChat,
        activeChatId: state.activeChatId,
        myId: state.me?.id,
      });

      const nextMessagesByChat = markDepartedTransfersFailed(
        state.messagesByChat,
        state.participants,
        list,
        state.me?.id
      );

      let nextActiveChatId = state.activeChatId;
      if (nextActiveChatId === 'everyone' && list.length < 3) {
        nextActiveChatId = null;
      }

      const nextTypingByChat = {};
      for (const [chatId, usersMap] of Object.entries(state.typingByChat)) {
        if (chatId !== 'everyone' && !onlineIds.has(chatId)) {
          continue;
        }
        const filtered = {};
        for (const [uid, uname] of Object.entries(usersMap)) {
          if (onlineIds.has(uid)) {
            filtered[uid] = uname;
          }
        }
        if (Object.keys(filtered).length > 0) {
          nextTypingByChat[chatId] = filtered;
        }
      }

      return {
        participants: list,
        departedPeers: nextDepartedPeers,
        messagesByChat: nextMessagesByChat,
        activeChatId: nextActiveChatId,
        typingByChat: nextTypingByChat,
      };
    }),

  handleDmReceive: (message) => {
    if (!message || !message.id) return;
    const myId = get().me?.id;
    const chatId = message.fromId === myId ? message.toId : message.fromId;
    if (!chatId) return;

    const isFromOther = message.fromId !== myId;
    let shouldEmitDelivered = false;
    let shouldEmitRead = false;

    set((state) => {
      const existing = state.messagesByChat[chatId] || [];
      if (existing.some((m) => m.id === message.id)) {
        return state;
      }

      const isActiveAndVisible =
        isFromOther && state.activeChatId === chatId && isTabVisible();
      const shouldIncrementUnread = isFromOther && state.activeChatId !== chatId;

      if (isFromOther) {
        shouldEmitDelivered = true;
        if (isActiveAndVisible) {
          shouldEmitRead = true;
        }
      }

      const storedMessage = isActiveAndVisible
        ? { ...message, readByMe: true }
        : message;

      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: [...existing, storedMessage],
        },
        unreadCounts: shouldIncrementUnread
          ? {
              ...state.unreadCounts,
              [chatId]: (state.unreadCounts[chatId] || 0) + 1,
            }
          : state.unreadCounts,
        typingByChat: clearTypingForUser(state.typingByChat, chatId, message.fromId),
      };
    });

    if (socket.connected) {
      if (shouldEmitDelivered) {
        socket.emit('dm:delivered', {
          toId: message.fromId,
          messageId: message.id,
        });
      }
      if (shouldEmitRead) {
        socket.emit('dm:read', { toId: message.fromId });
      }
    }
  },

  handleDmStatus: ({ chatId, messageId, status }) =>
    set((state) => {
      if (!chatId || !messageId || !status) return state;
      const existing = state.messagesByChat[chatId];
      if (!existing || existing.length === 0) return state;

      let changed = false;
      const nextMsgs = existing.map((m) => {
        if (m.id === messageId && m.kind !== 'file') {
          if (m.status === 'read' && status === 'delivered') {
            return m;
          }
          if (m.status !== status) {
            changed = true;
            return { ...m, status };
          }
        }
        return m;
      });

      if (!changed) return state;
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: nextMsgs,
        },
      };
    }),

  handleDmRead: ({ chatId }) =>
    set((state) => {
      if (!chatId) return state;
      const myId = state.me?.id;
      const existing = state.messagesByChat[chatId];
      if (!existing || existing.length === 0) return state;

      let changed = false;
      const nextMsgs = existing.map((m) => {
        if (m.fromId === myId && m.kind !== 'file' && m.status !== 'read') {
          changed = true;
          return { ...m, status: 'read' };
        }
        return m;
      });

      if (!changed) return state;
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: nextMsgs,
        },
      };
    }),

  handleGroupReceive: (message) =>
    set((state) => {
      if (!message || !message.id) return state;
      const chatId = 'everyone';
      const existing = state.messagesByChat[chatId] || [];
      if (existing.some((m) => m.id === message.id)) {
        return state;
      }

      const isFromOther = message.fromId !== state.me?.id;
      const shouldIncrementUnread = isFromOther && state.activeChatId !== chatId;

      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: [...existing, message],
        },
        unreadCounts: shouldIncrementUnread
          ? {
              ...state.unreadCounts,
              [chatId]: (state.unreadCounts[chatId] || 0) + 1,
            }
          : state.unreadCounts,
        typingByChat: clearTypingForUser(state.typingByChat, chatId, message.fromId),
      };
    }),

  handleTypingUpdate: ({ chatId, userId, userName, isTyping }) =>
    set((state) => {
      if (!chatId || !userId || userId === state.me?.id) {
        return state;
      }
      const currentChatTyping = state.typingByChat[chatId] || {};
      if (isTyping) {
        if (currentChatTyping[userId] === userName) {
          return state;
        }
        return {
          typingByChat: {
            ...state.typingByChat,
            [chatId]: {
              ...currentChatTyping,
              [userId]: userName || 'Someone',
            },
          },
        };
      }

      if (!(userId in currentChatTyping)) {
        return state;
      }
      const nextChatTyping = { ...currentChatTyping };
      delete nextChatTyping[userId];
      return {
        typingByChat: {
          ...state.typingByChat,
          [chatId]: nextChatTyping,
        },
      };
    }),

  sendMessage: (chatId, text) => {
    const state = get();
    if (!state.me || !socket.connected) {
      const err = 'Reconnecting to server. Your draft is preserved.';
      state.setSendError(err);
      return Promise.resolve({ ok: false, error: err });
    }

    const eventName = chatId === 'everyone' ? 'group:send' : 'dm:send';
    const payload = chatId === 'everyone' ? { text } : { toId: chatId, text };

    return new Promise((resolve) => {
      socket.emit(eventName, payload, (ack) => {
        if (ack?.ok && ack.message) {
          const sentMsg = { ...ack.message, status: 'sent' };
          set((curr) => {
            const existing = curr.messagesByChat[chatId] || [];
            const deduped = existing.some((m) => m.id === sentMsg.id)
              ? existing
              : [...existing, sentMsg];

            return {
              messagesByChat: {
                ...curr.messagesByChat,
                [chatId]: deduped,
              },
              draftsByChat: {
                ...curr.draftsByChat,
                [chatId]: '',
              },
              sendError: null,
            };
          });
          resolve({ ok: true, message: sentMsg });
        } else {
          const errorMsg = ack?.error || 'Message could not be sent.';
          get().setSendError(errorMsg);
          resolve({ ok: false, error: errorMsg });
        }
      });
    });
  },

  emitTypingStart: (targetId) => {
    if (socket.connected && targetId && get().me) {
      socket.emit('typing:start', { targetId });
    }
  },

  emitTypingStop: (targetId) => {
    if (socket.connected && targetId && get().me) {
      socket.emit('typing:stop', { targetId });
    }
  },

  updateFileTransferMessage: (chatId, transferId, patch) =>
    set((state) => {
      const existing = state.messagesByChat[chatId];
      if (!existing || existing.length === 0) return state;

      let updated = false;
      const nextMsgs = existing.map((m) => {
        if (m?.kind === 'file' && m.transferId === transferId) {
          updated = true;
          return { ...m, ...patch };
        }
        return m;
      });

      if (!updated) return state;
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: nextMsgs,
        },
      };
    }),

  sendFileOffer: (chatId, file) => {
    const state = get();
    if (!state.me || !socket.connected) {
      const err = 'Reconnecting to server. Cannot send file right now.';
      state.setSendError(err);
      return Promise.resolve({ ok: false, error: err });
    }
    if (!chatId || chatId === 'everyone' || state.departedPeers[chatId]) {
      const err = 'Files can only be sent directly to an online 1-on-1 participant.';
      state.setSendError(err);
      return Promise.resolve({ ok: false, error: err });
    }
    if (!file || file.size <= 0) {
      const err = 'Cannot send an empty file.';
      state.setSendError(err);
      return Promise.resolve({ ok: false, error: err });
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      const err = 'File exceeds the 10 MB peer-to-peer limit.';
      state.setSendError(err);
      return Promise.resolve({ ok: false, error: err });
    }

    const transferId = generateTransferId();
    registerOutgoingFile(transferId, file);

    return new Promise((resolve) => {
      socket.emit(
        'file:offer',
        {
          toId: chatId,
          transferId,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
        },
        (ack) => {
          if (ack?.ok && ack.offer) {
            const offer = ack.offer;
            const fileMsg = {
              id: offer.transferId,
              transferId: offer.transferId,
              kind: 'file',
              fromId: offer.fromId,
              toId: offer.toId,
              fromName: offer.fromName,
              name: offer.name,
              size: offer.size,
              mimeType: offer.mimeType,
              timestamp: offer.timestamp,
              status: 'pending_acceptance',
              progress: 0,
              bytesTransferred: 0,
              bytesRemaining: offer.size,
              speedBps: 0,
            };

            set((curr) => {
              const existing = curr.messagesByChat[chatId] || [];
              if (existing.some((m) => m.id === fileMsg.id)) {
                return { sendError: null };
              }
              return {
                messagesByChat: {
                  ...curr.messagesByChat,
                  [chatId]: [...existing, fileMsg],
                },
                sendError: null,
              };
            });
            resolve({ ok: true, offer });
          } else {
            removeOutgoingFile(transferId);
            const errorMsg = ack?.error || 'Could not send file offer.';
            get().setSendError(errorMsg);
            resolve({ ok: false, error: errorMsg });
          }
        }
      );
    });
  },

  handleFileOffer: (offer) =>
    set((state) => {
      if (!offer?.transferId || !offer.fromId) return state;
      const chatId = offer.fromId;
      const existing = state.messagesByChat[chatId] || [];
      if (existing.some((m) => m.id === offer.transferId)) {
        return state;
      }

      const fileMsg = {
        id: offer.transferId,
        transferId: offer.transferId,
        kind: 'file',
        fromId: offer.fromId,
        toId: offer.toId,
        fromName: offer.fromName,
        name: offer.name,
        size: offer.size,
        mimeType: offer.mimeType,
        timestamp: offer.timestamp,
        status: 'pending_acceptance',
        progress: 0,
        bytesTransferred: 0,
        bytesRemaining: offer.size,
        speedBps: 0,
      };

      const shouldIncrementUnread = state.activeChatId !== chatId;
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: [...existing, fileMsg],
        },
        unreadCounts: shouldIncrementUnread
          ? {
              ...state.unreadCounts,
              [chatId]: (state.unreadCounts[chatId] || 0) + 1,
            }
          : state.unreadCounts,
      };
    }),

  respondToFileOffer: (chatId, transferId, accepted) => {
    const state = get();
    const msgs = state.messagesByChat[chatId] || [];
    const targetMsg = msgs.find(
      (m) => m?.kind === 'file' && m.transferId === transferId
    );
    if (!targetMsg || targetMsg.status !== 'pending_acceptance') {
      return;
    }

    if (!socket.connected) {
      state.updateFileTransferMessage(chatId, transferId, {
        status: 'failed',
        error: 'Disconnected from server.',
      });
      return;
    }

    if (accepted) {
      state.updateFileTransferMessage(chatId, transferId, {
        status: 'connecting',
        error: null,
      });

      prepareIncomingTransfer({
        transferId,
        peerId: chatId,
        chatId,
        name: targetMsg.name,
        size: targetMsg.size,
        mimeType: targetMsg.mimeType,
        emitSignal: emitWebRtcSignal,
        onStatus: (patch) =>
          get().updateFileTransferMessage(chatId, transferId, patch),
      });

      socket.emit('file:respond', { toId: chatId, transferId, accepted: true }, (ack) => {
        if (!ack?.ok) {
          abortTransferSession(transferId);
          get().updateFileTransferMessage(chatId, transferId, {
            status: 'failed',
            error: ack?.error || 'Sender is no longer available.',
          });
        }
      });
    } else {
      state.updateFileTransferMessage(chatId, transferId, {
        status: 'declined',
      });
      socket.emit('file:respond', { toId: chatId, transferId, accepted: false });
    }
  },

  handleFileResponse: ({ transferId, fromId, accepted }) => {
    if (!transferId || !fromId) return;
    const state = get();
    const msgs = state.messagesByChat[fromId] || [];
    const targetMsg = msgs.find(
      (m) => m?.kind === 'file' && m.transferId === transferId
    );
    if (!targetMsg || targetMsg.status !== 'pending_acceptance') return;

    if (!accepted) {
      removeOutgoingFile(transferId);
      state.updateFileTransferMessage(fromId, transferId, {
        status: 'declined',
      });
      return;
    }

    state.updateFileTransferMessage(fromId, transferId, {
      status: 'connecting',
      error: null,
    });

    startOutgoingTransfer({
      transferId,
      peerId: fromId,
      chatId: fromId,
      emitSignal: emitWebRtcSignal,
      onStatus: (patch) =>
        get().updateFileTransferMessage(fromId, transferId, patch),
    });
  },

  cancelFileTransfer: (chatId, transferId) => {
    abortTransferSession(transferId);
    get().updateFileTransferMessage(chatId, transferId, {
      status: 'cancelled',
      error: 'Cancelled',
    });
    if (socket.connected && chatId && chatId !== 'everyone') {
      socket.emit('file:cancel', { toId: chatId, transferId, reason: 'Cancelled' });
    }
  },

  handleFileCancelled: ({ transferId, fromId, reason }) => {
    if (!transferId || !fromId) return;
    abortTransferSession(transferId);
    get().updateFileTransferMessage(fromId, transferId, {
      status: 'cancelled',
      error: reason || 'Cancelled by peer',
    });
  },

  handleWebRtcSignal: ({ transferId, fromId, signal }) => {
    if (!transferId || !fromId || !signal) return;
    handleIncomingWebRtcSignal({
      transferId,
      peerId: fromId,
      signal,
      emitSignal: emitWebRtcSignal,
      onStatus: (patch) =>
        get().updateFileTransferMessage(fromId, transferId, patch),
    });
  },
}));
