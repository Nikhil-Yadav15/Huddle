import { create } from 'zustand';
import { connectAndJoin, disconnectSocket, socket } from '../lib/socket.js';

const THEME_STORAGE_KEY = 'zesting-theme';

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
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

  setActiveChat: (chatId) =>
    set((state) => {
      if (!chatId) {
        return { activeChatId: null, sendError: null };
      }
      const nextUnread = { ...state.unreadCounts };
      if (nextUnread[chatId]) {
        nextUnread[chatId] = 0;
      }
      return {
        activeChatId: chatId,
        unreadCounts: nextUnread,
        sendError: null,
      };
    }),

  deleteChat: (chatId) =>
    set((state) => {
      if (!chatId) return state;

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
    }),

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
        activeChatId: nextActiveChatId,
        typingByChat: nextTypingByChat,
      };
    }),

  handleDmReceive: (message) =>
    set((state) => {
      if (!message || !message.id) return state;
      const myId = state.me?.id;
      const chatId = message.fromId === myId ? message.toId : message.fromId;
      if (!chatId) return state;

      const existing = state.messagesByChat[chatId] || [];
      if (existing.some((m) => m.id === message.id)) {
        return state;
      }

      const isFromOther = message.fromId !== myId;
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
          set((curr) => {
            const existing = curr.messagesByChat[chatId] || [];
            const deduped = existing.some((m) => m.id === ack.message.id)
              ? existing
              : [...existing, ack.message];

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
          resolve({ ok: true, message: ack.message });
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
}));
