import { create } from 'zustand';
import {
  connectAndJoin,
  disconnectSocket,
  emitCallSignal,
  emitWebRtcSignal,
  socket,
} from '../lib/socket.js';
import {
  playCallEndSound,
  playMessageSound,
  startIncomingRing,
  startOutgoingRing,
  stopAllRings,
} from '../lib/sound.js';
import {
  acquireLocalMedia,
  createAndSendCallOffer,
  createCallSession,
  flipLocalCamera,
  handleIncomingCallSignal,
  setLocalCameraEnabled,
  setLocalMicEnabled,
  startScreenShare,
  stopCallSession,
  stopScreenShare,
} from '../lib/webrtcCall.js';
import {
  MAX_FILE_SIZE_BYTES,
  abortAllTransferSessions,
  abortTransferSession,
  abortTransfersForChat,
  createSafeImagePreviewUrl,
  handleIncomingWebRtcSignal,
  prepareIncomingTransfer,
  registerOutgoingFile,
  removeOutgoingFile,
  startOutgoingTransfer,
} from '../lib/webrtcTransfer.js';

const THEME_STORAGE_KEY = 'huddle-theme';
const ACCENT_STORAGE_KEY = 'huddle-accent';
const WALLPAPER_STORAGE_KEY = 'huddle-wallpaper';
const SOUND_STORAGE_KEY = 'huddle-sound';
const LAST_NAME_STORAGE_KEY = 'huddle-last-name';
const AVATAR_SEED_STORAGE_KEY = 'huddle-avatar-seed';

function getInitialAvatarSeed() {
  if (typeof window === 'undefined') return '';
  try {
    const saved = window.localStorage.getItem(AVATAR_SEED_STORAGE_KEY) || '';
    return /^[a-zA-Z0-9_-]{1,48}$/.test(saved) ? saved : '';
  } catch {
    return '';
  }
}

function saveAvatarSeed(seed) {
  if (typeof window === 'undefined') return;
  try {
    if (seed) {
      window.localStorage.setItem(AVATAR_SEED_STORAGE_KEY, seed);
    } else {
      window.localStorage.removeItem(AVATAR_SEED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function generateAvatarSeed() {
  if (globalThis.crypto?.randomUUID) {
    return `av-${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `av-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const VALID_ACCENTS = new Set(['emerald', 'ocean', 'amber', 'rose', 'slate']);
const VALID_WALLPAPERS = new Set(['dots', 'grid', 'aurora', 'clean']);

function getInitialAccent() {
  if (typeof window === 'undefined') return 'emerald';
  try {
    const saved = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    if (VALID_ACCENTS.has(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'emerald';
}

function getInitialWallpaper() {
  if (typeof window === 'undefined') return 'dots';
  try {
    const saved = window.localStorage.getItem(WALLPAPER_STORAGE_KEY);
    if (VALID_WALLPAPERS.has(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'dots';
}

function applyAccentToDom(accent, persist = false) {
  const safe = VALID_ACCENTS.has(accent) ? accent : 'emerald';
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.accent = safe;
  }
  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, safe);
    } catch {
      // Ignore storage access errors
    }
  }
}

function applyWallpaperToDom(wallpaper, persist = false) {
  const safe = VALID_WALLPAPERS.has(wallpaper) ? wallpaper : 'dots';
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.wallpaper = safe;
  }
  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(WALLPAPER_STORAGE_KEY, safe);
    } catch {
      // Ignore storage access errors
    }
  }
}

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

function getInitialSoundEnabled() {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (saved === 'false') return false;
  } catch {
    // Ignore storage access errors
  }
  return true;
}

export function getSavedNickname() {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(LAST_NAME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function saveNickname(name) {
  if (typeof window === 'undefined' || !name) return;
  try {
    window.localStorage.setItem(LAST_NAME_STORAGE_KEY, name);
  } catch {
    // Ignore storage access errors
  }
}

function applyThemeToDom(theme, persist = false) {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta && persist) {
      meta.setAttribute('content', theme);
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'dark' ? '#111513' : '#F4F7F5');
    }
  }
  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }
}

const initialTheme = getInitialTheme();
const initialAccent = getInitialAccent();
const initialWallpaper = getInitialWallpaper();
const initialHasExplicitTheme = (() => {
  if (typeof window === 'undefined') return false;
  try {
    const saved =
      window.localStorage.getItem(THEME_STORAGE_KEY) ||
      window.localStorage.getItem('zesting-theme');
    return saved === 'light' || saved === 'dark';
  } catch {
    return false;
  }
})();
applyThemeToDom(initialTheme, initialHasExplicitTheme);
applyAccentToDom(initialAccent, false);
applyWallpaperToDom(initialWallpaper, false);

let sendErrorTimer = null;
let toastTimer = null;
let callRingTimer = null;
let isStartingCall = false;
let isAcceptingCall = false;

const CALL_RING_TIMEOUT_MS = 45000;

function clearCallRingTimer() {
  if (callRingTimer) {
    clearTimeout(callRingTimer);
    callRingTimer = null;
  }
}

function generateCallId() {
  if (globalThis.crypto?.randomUUID) {
    return `call-${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  }
  return `call-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function emitCallMediaState(call) {
  if (!call || !socket.connected) return;
  socket.emit('call:media-state', {
    callId: call.callId,
    micEnabled: Boolean(call.localMic),
    camEnabled: Boolean(call.localCam),
    screenSharing: Boolean(call.screenSharing),
  });
}

function scheduleSendErrorClear(set) {
  if (sendErrorTimer) {
    clearTimeout(sendErrorTimer);
  }
  sendErrorTimer = setTimeout(() => {
    set({ sendError: null });
    sendErrorTimer = null;
  }, 5000);
}

function scheduleToastClear(set) {
  if (toastTimer) {
    clearTimeout(toastTimer);
  }
  toastTimer = setTimeout(() => {
    set({ toast: null });
    toastTimer = null;
  }, 2600);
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
    if (msg?.kind === 'file') {
      if (msg.blobUrl) {
        try {
          URL.revokeObjectURL(msg.blobUrl);
        } catch {
          // Ignore revoke failures
        }
      }
      if (msg.previewUrl && msg.previewUrl !== msg.blobUrl) {
        try {
          URL.revokeObjectURL(msg.previewUrl);
        } catch {
          // Ignore revoke failures
        }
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

function generateSystemId() {
  return `sys-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function toggleReactionOnMessage(msg, emoji, userId, userName) {
  const prevReactions = msg.reactions ? { ...msg.reactions } : {};
  const list = Array.isArray(prevReactions[emoji])
    ? [...prevReactions[emoji]]
    : [];
  const existingIdx = list.findIndex((entry) => entry.userId === userId);
  if (existingIdx >= 0) {
    list.splice(existingIdx, 1);
  } else {
    list.push({ userId, userName: userName || 'Someone' });
  }
  if (list.length === 0) {
    delete prevReactions[emoji];
  } else {
    prevReactions[emoji] = list;
  }
  return {
    ...msg,
    reactions: prevReactions,
  };
}

const IN_FLIGHT_FILE_STATUSES = new Set([
  'pending_acceptance',
  'connecting',
  'transferring',
]);

function markDepartedTransfersFailed(
  messagesByChat,
  prevParticipants,
  nextParticipants,
  myId
) {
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

  for (const id of onlineIds) {
    if (id in nextDeparted) {
      delete nextDeparted[id];
    }
  }

  for (const prevPeer of prevParticipants) {
    if (!prevPeer?.id || prevPeer.id === myId) continue;
    if (onlineIds.has(prevPeer.id)) continue;

    const hasHistory = (messagesByChat[prevPeer.id]?.length || 0) > 0;
    const isActive = activeChatId === prevPeer.id;

    if ((hasHistory || isActive) && !(prevPeer.id in nextDeparted)) {
      nextDeparted[prevPeer.id] = {
        id: prevPeer.id,
        name: prevPeer.name,
        ...(prevPeer.avatarSeed ? { avatarSeed: prevPeer.avatarSeed } : {}),
        leftAt: Date.now(),
      };
    }
  }

  return nextDeparted;
}

function buildPresenceSystemMessages(prevParticipants, nextParticipants, myId) {
  if (!prevParticipants || prevParticipants.length === 0) return [];
  const prevMap = new Map(prevParticipants.map((p) => [p.id, p]));
  const nextMap = new Map(nextParticipants.map((p) => [p.id, p]));
  const events = [];
  const nowIso = new Date().toISOString();

  for (const [id, peer] of nextMap.entries()) {
    if (id !== myId && !prevMap.has(id)) {
      events.push({
        id: generateSystemId(),
        kind: 'system',
        text: `${peer.name} joined`,
        timestamp: nowIso,
      });
    }
  }
  for (const [id, peer] of prevMap.entries()) {
    if (id !== myId && !nextMap.has(id)) {
      events.push({
        id: generateSystemId(),
        kind: 'system',
        text: `${peer.name} left`,
        timestamp: nowIso,
      });
    }
  }
  return events;
}

export const useChatStore = create((set, get) => ({
  theme: initialTheme,
  accent: initialAccent,
  wallpaper: initialWallpaper,
  avatarSeed: getInitialAvatarSeed(),
  myStatus: 'online',
  soundEnabled: getInitialSoundEnabled(),
  me: null,
  joinedName: null,
  participants: [],
  departedPeers: {},
  activeChatId: null,
  messagesByChat: {},
  lastActivityByChat: {},
  unreadCounts: {},
  unreadDividerByChat: {},
  typingByChat: {},
  draftsByChat: {},
  replyingToByChat: {},
  editingByChat: {},
  connectionStatus: 'disconnected',
  isJoining: false,
  joinError: null,
  sendError: null,
  toast: null,
  activeCall: null,

  toggleTheme: () =>
    set((state) => {
      const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
      applyThemeToDom(nextTheme, true);
      return { theme: nextTheme };
    }),

  setAccent: (accent) => {
    const safe = VALID_ACCENTS.has(accent) ? accent : 'emerald';
    applyAccentToDom(safe, true);
    set({ accent: safe });
  },

  setWallpaper: (wallpaper) => {
    const safe = VALID_WALLPAPERS.has(wallpaper) ? wallpaper : 'dots';
    applyWallpaperToDom(safe, true);
    set({ wallpaper: safe });
  },

  shuffleAvatar: () => {
    const nextSeed = generateAvatarSeed();
    saveAvatarSeed(nextSeed);
    set((state) => ({
      avatarSeed: nextSeed,
      me: state.me ? { ...state.me, avatarSeed: nextSeed } : state.me,
    }));
    if (socket.connected && get().me) {
      socket.emit('profile:avatar', { avatarSeed: nextSeed });
    }
    return nextSeed;
  },

  setPresenceStatus: (status) => {
    const safe = status === 'away' ? 'away' : 'online';
    if (get().myStatus === safe) return;
    set({ myStatus: safe });
    if (socket.connected && get().me) {
      socket.emit('presence:status', { status: safe });
    }
  },

  syncThemeFromSystemOrStorage: () => {
    const next = getInitialTheme();
    if (next !== get().theme) {
      applyThemeToDom(next, false);
      set({ theme: next });
    }
    const nextAccent = getInitialAccent();
    if (nextAccent !== get().accent) {
      applyAccentToDom(nextAccent, false);
      set({ accent: nextAccent });
    }
    const nextWallpaper = getInitialWallpaper();
    if (nextWallpaper !== get().wallpaper) {
      applyWallpaperToDom(nextWallpaper, false);
      set({ wallpaper: nextWallpaper });
    }
  },

  toggleSound: () =>
    set((state) => {
      const next = !state.soundEnabled;
      if (!next) {
        stopAllRings();
      }
      try {
        window.localStorage.setItem(SOUND_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return { soundEnabled: next };
    }),

  showToast: (text, tone = 'info') => {
    if (!text) return;
    set({ toast: { id: Date.now(), text, tone } });
    scheduleToastClear(set);
  },

  clearToast: () => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toast: null });
  },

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

  setReplyingTo: (chatId, message) => {
    if (!chatId || !message) return;
    set((state) => {
      const nextEditing = { ...state.editingByChat };
      delete nextEditing[chatId];
      return {
        editingByChat: nextEditing,
        replyingToByChat: {
          ...state.replyingToByChat,
          [chatId]: {
            id: message.id,
            fromId: message.fromId,
            fromName: message.fromName,
            kind: message.kind === 'file' ? 'file' : 'text',
            text: message.kind === 'file' ? message.name : message.text,
          },
        },
      };
    });
  },

  clearReplyingTo: (chatId) =>
    set((state) => {
      if (!(chatId in state.replyingToByChat)) return state;
      const next = { ...state.replyingToByChat };
      delete next[chatId];
      return { replyingToByChat: next };
    }),

  setEditingMessage: (chatId, message) => {
    if (!chatId || !message || message.kind === 'file' || message.kind === 'system') {
      return;
    }
    set((state) => {
      const nextReplying = { ...state.replyingToByChat };
      delete nextReplying[chatId];
      return {
        replyingToByChat: nextReplying,
        editingByChat: {
          ...state.editingByChat,
          [chatId]: {
            id: message.id,
            text: message.text,
          },
        },
        draftsByChat: {
          ...state.draftsByChat,
          [chatId]: message.text,
        },
      };
    });
  },

  clearEditingMessage: (chatId) =>
    set((state) => {
      if (!(chatId in state.editingByChat)) return state;
      const next = { ...state.editingByChat };
      delete next[chatId];
      return {
        editingByChat: next,
        draftsByChat: {
          ...state.draftsByChat,
          [chatId]: '',
        },
      };
    }),

  clearUnreadDivider: (chatId) =>
    set((state) => {
      if (!chatId || !(chatId in state.unreadDividerByChat)) return state;
      const next = { ...state.unreadDividerByChat };
      delete next[chatId];
      return { unreadDividerByChat: next };
    }),

  setActiveChat: (chatId) => {
    let shouldEmitRead = false;
    set((state) => {
      const prevChatId = state.activeChatId;
      const nextDivider = { ...state.unreadDividerByChat };
      if (prevChatId && prevChatId !== chatId && prevChatId in nextDivider) {
        delete nextDivider[prevChatId];
      }

      if (!chatId) {
        return {
          activeChatId: null,
          unreadDividerByChat: nextDivider,
          sendError: null,
        };
      }

      const unreadCount = state.unreadCounts[chatId] || 0;
      const nextUnread = { ...state.unreadCounts };
      if (nextUnread[chatId]) {
        nextUnread[chatId] = 0;
      }

      const msgs = state.messagesByChat[chatId] || [];
      if (unreadCount > 0 && msgs.length > 0 && prevChatId !== chatId) {
        const myId = state.me?.id;
        let seen = 0;
        let firstUnreadId = null;
        for (let i = msgs.length - 1; i >= 0; i -= 1) {
          const m = msgs[i];
          if (m.fromId !== myId && m.kind !== 'system') {
            seen += 1;
            firstUnreadId = m.id;
            if (seen >= unreadCount) break;
          }
        }
        if (firstUnreadId) {
          nextDivider[chatId] = firstUnreadId;
        }
      } else if (unreadCount === 0 && prevChatId !== chatId) {
        delete nextDivider[chatId];
      }

      let nextMessagesByChat = state.messagesByChat;
      const isOnlineDm =
        chatId !== 'everyone' &&
        state.participants.some((p) => p.id === chatId) &&
        isTabVisible();

      if (isOnlineDm) {
        const hasUnreadIncoming = msgs.some(
          (m) =>
            m.fromId === chatId &&
            m.kind !== 'file' &&
            m.kind !== 'system' &&
            !m.readByMe
        );
        if (hasUnreadIncoming) {
          shouldEmitRead = true;
          nextMessagesByChat = {
            ...state.messagesByChat,
            [chatId]: msgs.map((m) =>
              m.fromId === chatId &&
              m.kind !== 'file' &&
              m.kind !== 'system' &&
              !m.readByMe
                ? { ...m, readByMe: true }
                : m
            ),
          };
        }
      }

      return {
        activeChatId: chatId,
        unreadCounts: nextUnread,
        unreadDividerByChat: nextDivider,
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
    if (!chatId || !state.me || !isTabVisible()) {
      return;
    }

    const hadUnread = (state.unreadCounts[chatId] || 0) > 0;
    const isOnlineDm =
      chatId !== 'everyone' &&
      socket.connected &&
      state.participants.some((p) => p.id === chatId);

    const msgs = state.messagesByChat[chatId] || [];
    const hasUnreadIncoming =
      isOnlineDm &&
      msgs.some(
        (m) =>
          m.fromId === chatId &&
          m.kind !== 'file' &&
          m.kind !== 'system' &&
          !m.readByMe
      );

    if (!hadUnread && !hasUnreadIncoming) return;

    set((curr) => ({
      unreadCounts: hadUnread
        ? { ...curr.unreadCounts, [chatId]: 0 }
        : curr.unreadCounts,
      messagesByChat: hasUnreadIncoming
        ? {
            ...curr.messagesByChat,
            [chatId]: (curr.messagesByChat[chatId] || []).map((m) =>
              m.fromId === chatId &&
              m.kind !== 'file' &&
              m.kind !== 'system' &&
              !m.readByMe
                ? { ...m, readByMe: true }
                : m
            ),
          }
        : curr.messagesByChat,
    }));

    if (hasUnreadIncoming) {
      socket.emit('dm:read', { toId: chatId });
    }
  },

  deleteChat: (chatId) => {
    if (!chatId) return;
    abortTransfersForChat(chatId);
    const existingMessages = get().messagesByChat[chatId];
    revokeChatBlobUrls(existingMessages);

    set((state) => {
      const nextMessages = { ...state.messagesByChat };
      delete nextMessages[chatId];

      const nextActivity = { ...state.lastActivityByChat };
      delete nextActivity[chatId];

      const nextUnread = { ...state.unreadCounts };
      delete nextUnread[chatId];

      const nextDivider = { ...state.unreadDividerByChat };
      delete nextDivider[chatId];

      const nextDrafts = { ...state.draftsByChat };
      delete nextDrafts[chatId];

      const nextReplying = { ...state.replyingToByChat };
      delete nextReplying[chatId];

      const nextEditing = { ...state.editingByChat };
      delete nextEditing[chatId];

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
        lastActivityByChat: nextActivity,
        unreadCounts: nextUnread,
        unreadDividerByChat: nextDivider,
        draftsByChat: nextDrafts,
        replyingToByChat: nextReplying,
        editingByChat: nextEditing,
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

    connectAndJoin(trimmed, useChatStore, get().avatarSeed);
  },

  reconnectWorkspace: () => {
    const name = get().joinedName;
    if (!name || get().isJoining) return;
    set({
      isJoining: true,
      connectionStatus: socket.connected ? 'connected' : 'connecting',
    });
    connectAndJoin(name, useChatStore, get().avatarSeed);
  },

  leaveWorkspace: () => {
    if (sendErrorTimer) {
      clearTimeout(sendErrorTimer);
      sendErrorTimer = null;
    }
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    clearCallRingTimer();
    stopAllRings();
    stopCallSession();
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
      lastActivityByChat: {},
      unreadCounts: {},
      unreadDividerByChat: {},
      myStatus: 'online',
      typingByChat: {},
      draftsByChat: {},
      replyingToByChat: {},
      editingByChat: {},
      connectionStatus: 'disconnected',
      isJoining: false,
      joinError: null,
      sendError: null,
      toast: null,
      activeCall: null,
    });
  },

  handleJoinSuccess: (user, participants) => {
    saveNickname(user.name);
    set((state) => {
      const list = Array.isArray(participants) ? participants : [];
      const oldMeId = state.me?.id;
      let nextMessagesByChat = state.messagesByChat;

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
    });
  },

  handleJoinError: (error) =>
    set({
      isJoining: false,
      joinError: error,
    }),

  handleReconnectJoinFailure: (error) => {
    if (sendErrorTimer) {
      clearTimeout(sendErrorTimer);
      sendErrorTimer = null;
    }
    clearCallRingTimer();
    stopAllRings();
    stopCallSession();
    abortAllTransferSessions();
    const allMessages = Object.values(get().messagesByChat);
    for (const msgs of allMessages) {
      revokeChatBlobUrls(msgs);
    }
    set({
      me: null,
      joinedName: null,
      participants: [],
      departedPeers: {},
      activeChatId: null,
      messagesByChat: {},
      lastActivityByChat: {},
      unreadCounts: {},
      unreadDividerByChat: {},
      myStatus: 'online',
      typingByChat: {},
      draftsByChat: {},
      replyingToByChat: {},
      editingByChat: {},
      sendError: null,
      isJoining: false,
      joinError: error,
      activeCall: null,
    });
  },

  handleParticipantsUpdate: (participants) => {
    let unlockedToast = null;
    let closedEveryoneToast = null;

    set((state) => {
      const list = Array.isArray(participants) ? participants : [];
      const prevCount = state.participants.length;
      const onlineIds = new Set(list.map((p) => p.id));

      const nextDepartedPeers = mergeDepartedPeers({
        prevParticipants: state.participants,
        nextParticipants: list,
        prevDepartedPeers: state.departedPeers,
        messagesByChat: state.messagesByChat,
        activeChatId: state.activeChatId,
        myId: state.me?.id,
      });

      let nextMessagesByChat = markDepartedTransfersFailed(
        state.messagesByChat,
        state.participants,
        list,
        state.me?.id
      );

      if (prevCount > 0 && prevCount < 3 && list.length >= 3) {
        unlockedToast = 'Everyone group room unlocked!';
      }

      if (list.length >= 3 && state.me?.id) {
        const sysEvents = buildPresenceSystemMessages(
          state.participants,
          list,
          state.me.id
        );
        if (sysEvents.length > 0 && (nextMessagesByChat.everyone?.length || 0) > 0) {
          nextMessagesByChat = {
            ...nextMessagesByChat,
            everyone: [...(nextMessagesByChat.everyone || []), ...sysEvents],
          };
        }
      }

      let nextActiveChatId = state.activeChatId;
      if (nextActiveChatId === 'everyone' && list.length < 3) {
        nextActiveChatId = null;
        closedEveryoneToast = 'Everyone room paused (needs 3+ people online).';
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
    });

    if (unlockedToast) {
      get().showToast(unlockedToast, 'accent');
    } else if (closedEveryoneToast) {
      get().showToast(closedEveryoneToast, 'info');
    }
  },

  handleDmReceive: (message) => {
    if (!message || !message.id) return;
    const stateNow = get();
    const myId = stateNow.me?.id;
    const chatId = message.fromId === myId ? message.toId : message.fromId;
    if (!chatId) return;

    const isFromOther = message.fromId !== myId;
    const tabVisible = isTabVisible();
    let shouldEmitDelivered = false;
    let shouldEmitRead = false;
    let shouldChime = false;

    set((state) => {
      const existing = state.messagesByChat[chatId] || [];
      if (existing.some((m) => m.id === message.id)) {
        return state;
      }

      const isActiveAndVisible =
        isFromOther && state.activeChatId === chatId && tabVisible;
      const shouldIncrementUnread = isFromOther && !isActiveAndVisible;

      if (isFromOther) {
        shouldEmitDelivered = true;
        if (isActiveAndVisible) {
          shouldEmitRead = true;
        } else {
          shouldChime = state.soundEnabled;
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
        lastActivityByChat: {
          ...state.lastActivityByChat,
          [chatId]: Date.now(),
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

    if (shouldChime) {
      playMessageSound();
    }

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
        if (m.id === messageId && m.kind !== 'file' && m.kind !== 'system') {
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
        if (
          m.fromId === myId &&
          m.kind !== 'file' &&
          m.kind !== 'system' &&
          m.status !== 'read'
        ) {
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

  handleGroupReceive: (message) => {
    let shouldChime = false;
    set((state) => {
      if (!message || !message.id) return state;
      const chatId = 'everyone';
      const existing = state.messagesByChat[chatId] || [];
      if (existing.some((m) => m.id === message.id)) {
        return state;
      }

      const isFromOther = message.fromId !== state.me?.id;
      const isActiveAndVisible = state.activeChatId === chatId && isTabVisible();
      const shouldIncrementUnread = isFromOther && !isActiveAndVisible;
      if (shouldIncrementUnread && state.soundEnabled) {
        shouldChime = true;
      }

      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: [...existing, message],
        },
        lastActivityByChat: {
          ...state.lastActivityByChat,
          [chatId]: Date.now(),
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

    if (shouldChime) {
      playMessageSound();
    }
  },

  handleMessageEdited: ({ chatId, messageId, text, editedAt, fromId }) =>
    set((state) => {
      if (!chatId || !messageId || typeof text !== 'string') return state;
      const existing = state.messagesByChat[chatId];
      if (!existing || existing.length === 0) return state;

      let changed = false;
      const nextMsgs = existing.map((m) => {
        if (m.id === messageId && m.fromId === fromId && m.kind !== 'file') {
          changed = true;
          return { ...m, text, editedAt: editedAt || new Date().toISOString() };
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

  handleMessageDeleted: ({ chatId, messageId, fromId }) =>
    set((state) => {
      if (!chatId || !messageId) return state;
      const existing = state.messagesByChat[chatId];
      if (!existing || existing.length === 0) return state;

      let changed = false;
      const nextMsgs = existing.map((m) => {
        if (m.id === messageId && m.fromId === fromId) {
          changed = true;
          return {
            id: m.id,
            fromId: m.fromId,
            fromName: m.fromName,
            timestamp: m.timestamp,
            deleted: true,
            text: '',
          };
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

  handleMessageReaction: ({ chatId, messageId, emoji, userId, userName }) =>
    set((state) => {
      if (!chatId || !messageId || !emoji || !userId) return state;
      const existing = state.messagesByChat[chatId];
      if (!existing || existing.length === 0) return state;

      let changed = false;
      const nextMsgs = existing.map((m) => {
        if (m.id === messageId && !m.deleted && m.kind !== 'system') {
          changed = true;
          return toggleReactionOnMessage(m, emoji, userId, userName);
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

  sendMessage: (chatId, text, replyToOverride) => {
    const state = get();
    if (!state.me || !socket.connected) {
      const err = 'Reconnecting to server. Your draft is preserved.';
      state.setSendError(err);
      return Promise.resolve({ ok: false, error: err });
    }

    const replyTo = replyToOverride ?? state.replyingToByChat[chatId] ?? null;
    const eventName = chatId === 'everyone' ? 'group:send' : 'dm:send';
    const payload =
      chatId === 'everyone'
        ? { text, ...(replyTo ? { replyTo } : {}) }
        : { toId: chatId, text, ...(replyTo ? { replyTo } : {}) };

    return new Promise((resolve) => {
      socket.emit(eventName, payload, (ack) => {
        if (ack?.ok && ack.message) {
          const sentMsg = { ...ack.message, status: 'sent' };
          set((curr) => {
            const existing = curr.messagesByChat[chatId] || [];
            const deduped = existing.some((m) => m.id === sentMsg.id)
              ? existing
              : [...existing, sentMsg];

            const nextReplying = { ...curr.replyingToByChat };
            delete nextReplying[chatId];

            const nextDivider = { ...curr.unreadDividerByChat };
            delete nextDivider[chatId];

            return {
              messagesByChat: {
                ...curr.messagesByChat,
                [chatId]: deduped,
              },
              lastActivityByChat: {
                ...curr.lastActivityByChat,
                [chatId]: Date.now(),
              },
              draftsByChat: {
                ...curr.draftsByChat,
                [chatId]: '',
              },
              replyingToByChat: nextReplying,
              unreadDividerByChat: nextDivider,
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

  editMessage: (chatId, messageId, newText) => {
    const state = get();
    if (!state.me || !socket.connected) {
      const err = 'Reconnecting to server. Cannot edit right now.';
      state.setSendError(err);
      return Promise.resolve({ ok: false, error: err });
    }

    return new Promise((resolve) => {
      socket.emit('message:edit', { chatId, messageId, text: newText }, (ack) => {
        if (ack?.ok) {
          get().handleMessageEdited({
            chatId,
            messageId,
            text: ack.text,
            editedAt: ack.editedAt,
            fromId: state.me.id,
          });
          set((curr) => {
            const nextEditing = { ...curr.editingByChat };
            delete nextEditing[chatId];
            return {
              editingByChat: nextEditing,
              draftsByChat: {
                ...curr.draftsByChat,
                [chatId]: '',
              },
              sendError: null,
            };
          });
          resolve({ ok: true });
        } else {
          const errorMsg = ack?.error || 'Message could not be edited.';
          get().setSendError(errorMsg);
          resolve({ ok: false, error: errorMsg });
        }
      });
    });
  },

  deleteMessage: (chatId, messageId) => {
    const state = get();
    if (!state.me || !socket.connected) {
      const err = 'Reconnecting to server. Cannot delete right now.';
      state.setSendError(err);
      return Promise.resolve({ ok: false, error: err });
    }

    return new Promise((resolve) => {
      socket.emit('message:delete', { chatId, messageId }, (ack) => {
        if (ack?.ok) {
          get().handleMessageDeleted({
            chatId,
            messageId,
            fromId: state.me.id,
          });
          get().showToast('Message deleted', 'info');
          resolve({ ok: true });
        } else {
          const errorMsg = ack?.error || 'Message could not be deleted.';
          get().setSendError(errorMsg);
          resolve({ ok: false, error: errorMsg });
        }
      });
    });
  },

  toggleReaction: (chatId, messageId, emoji) => {
    const state = get();
    if (!state.me || !socket.connected || !chatId || !messageId || !emoji) {
      return;
    }

    // Optimistic toggle immediately for snappy UX
    get().handleMessageReaction({
      chatId,
      messageId,
      emoji,
      userId: state.me.id,
      userName: state.me.name,
    });

    socket.emit('message:react', { chatId, messageId, emoji }, (ack) => {
      if (!ack?.ok) {
        // Revert optimistic update on failure
        get().handleMessageReaction({
          chatId,
          messageId,
          emoji,
          userId: state.me.id,
          userName: state.me.name,
        });
        if (ack?.error) {
          get().setSendError(ack.error);
        }
      }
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
    const previewUrl = createSafeImagePreviewUrl(file);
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
              ...(previewUrl ? { previewUrl } : {}),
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
                lastActivityByChat: {
                  ...curr.lastActivityByChat,
                  [chatId]: Date.now(),
                },
                sendError: null,
              };
            });
            resolve({ ok: true, offer });
          } else {
            removeOutgoingFile(transferId);
            if (previewUrl) {
              try {
                URL.revokeObjectURL(previewUrl);
              } catch {
                // Ignore revoke error
              }
            }
            const errorMsg = ack?.error || 'Could not send file offer.';
            get().setSendError(errorMsg);
            resolve({ ok: false, error: errorMsg });
          }
        }
      );
    });
  },

  handleFileOffer: (offer) => {
    let shouldChime = false;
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

      const isActiveAndVisible = state.activeChatId === chatId && isTabVisible();
      const shouldIncrementUnread = !isActiveAndVisible;
      if (shouldIncrementUnread && state.soundEnabled) {
        shouldChime = true;
      }

      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: [...existing, fileMsg],
        },
        lastActivityByChat: {
          ...state.lastActivityByChat,
          [chatId]: Date.now(),
        },
        unreadCounts: shouldIncrementUnread
          ? {
              ...state.unreadCounts,
              [chatId]: (state.unreadCounts[chatId] || 0) + 1,
            }
          : state.unreadCounts,
      };
    });

    if (shouldChime) {
      playMessageSound();
    }
  },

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

  // ─── 1-on-1 Audio / Video Calling Actions ─────────────────────────────────
  startCall: async (peerId, mediaType = 'audio') => {
    if (isStartingCall) return;
    const state = get();
    if (!state.me || !socket.connected) {
      state.setSendError('Disconnected from server. Cannot place call right now.');
      return;
    }
    if (!peerId || peerId === 'everyone' || state.departedPeers[peerId]) {
      state.setSendError('Calls are only available with online 1-on-1 participants.');
      return;
    }
    if (state.activeCall) {
      state.showToast('You are already in a call.', 'info');
      return;
    }

    const peer = state.participants.find((p) => p.id === peerId);
    if (!peer) {
      state.setSendError('Participant is no longer online.');
      return;
    }

    isStartingCall = true;
    let media;
    try {
      const wantVideo = mediaType === 'video';
      media = await acquireLocalMedia({ video: wantVideo, facingMode: 'user' });
    } finally {
      isStartingCall = false;
    }

    if (!media.ok) {
      get().showToast(media.error || 'Could not access microphone/camera.', 'info');
      get().setSendError(media.error || 'Could not access microphone/camera.');
      return;
    }

    // Guard against leaving workspace, disconnecting, or receiving another call while waiting for permissions
    const latestState = get();
    if (!latestState.me || !socket.connected || latestState.activeCall) {
      for (const t of media.stream.getTracks()) {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      }
      return;
    }

    if (media.warning) {
      latestState.showToast(media.warning, 'info');
    }

    const callId = generateCallId();
    const effectiveVideo = media.hasVideo;

    createCallSession({
      callId,
      peerId,
      role: 'caller',
      localStream: media.stream,
      facingMode: 'user',
      emitSignal: emitCallSignal,
      onRemoteStream: () => {
        set((curr) =>
          curr.activeCall?.callId === callId
            ? {
                activeCall: {
                  ...curr.activeCall,
                  mediaVersion: (curr.activeCall.mediaVersion || 0) + 1,
                },
              }
            : curr
        );
      },
      onConnectionState: (connState, errMsg) => {
        set((curr) => {
          if (curr.activeCall?.callId !== callId) return curr;
          if (connState === 'connected') {
            clearCallRingTimer();
            stopAllRings();
            return {
              activeCall: {
                ...curr.activeCall,
                status: 'connected',
                connectedAt: curr.activeCall.connectedAt || Date.now(),
                error: null,
              },
            };
          }
          if (connState === 'reconnecting') {
            return {
              activeCall: {
                ...curr.activeCall,
                status: 'reconnecting',
              },
            };
          }
          if (connState === 'failed') {
            return curr;
          }
          return curr;
        });
        if (connState === 'failed') {
          get().endCall(errMsg || 'Connection failed');
        }
      },
      onScreenShareEnded: () => {
        set((curr) => {
          if (curr.activeCall?.callId !== callId) return curr;
          const next = {
            ...curr.activeCall,
            screenSharing: false,
            mediaVersion: (curr.activeCall.mediaVersion || 0) + 1,
          };
          emitCallMediaState(next);
          return { activeCall: next };
        });
      },
    });

    set({
      activeCall: {
        callId,
        peerId: peer.id,
        peerName: peer.name,
        direction: 'outgoing',
        mediaType: effectiveVideo ? 'video' : 'audio',
        status: 'calling',
        startedAt: Date.now(),
        connectedAt: null,
        localMic: true,
        localCam: effectiveVideo,
        remoteMic: true,
        remoteCam: effectiveVideo,
        screenSharing: false,
        remoteScreenSharing: false,
        isMinimized: false,
        facingMode: 'user',
        mediaVersion: 1,
        error: null,
      },
    });

    socket.emit(
      'call:invite',
      { toId: peer.id, callId, mediaType: effectiveVideo ? 'video' : 'audio' },
      (ack) => {
        if (!ack?.ok) {
          clearCallRingTimer();
          stopAllRings();
          stopCallSession();
          set({ activeCall: null });
          get().setSendError(ack?.error || 'Could not start call.');
          return;
        }
        if (get().soundEnabled) {
          startOutgoingRing();
        }
        clearCallRingTimer();
        callRingTimer = setTimeout(() => {
          const curr = get().activeCall;
          if (curr?.callId === callId && curr.status === 'calling') {
            get().endCall('No answer');
          }
        }, CALL_RING_TIMEOUT_MS);
      }
    );
  },

  handleCallIncoming: ({ callId, fromId, fromName, mediaType }) => {
    if (!callId || !fromId) return;
    const state = get();
    if (state.activeCall) {
      socket.emit('call:reject', { callId, reason: 'Busy' });
      return;
    }

    const isVideo = mediaType === 'video';
    set({
      activeCall: {
        callId,
        peerId: fromId,
        peerName: fromName || 'Participant',
        direction: 'incoming',
        mediaType: isVideo ? 'video' : 'audio',
        status: 'ringing',
        startedAt: Date.now(),
        connectedAt: null,
        localMic: true,
        localCam: isVideo,
        remoteMic: true,
        remoteCam: isVideo,
        screenSharing: false,
        remoteScreenSharing: false,
        isMinimized: false,
        facingMode: 'user',
        mediaVersion: 0,
        error: null,
      },
    });

    if (state.soundEnabled) {
      startIncomingRing();
    }

    clearCallRingTimer();
    callRingTimer = setTimeout(() => {
      const curr = get().activeCall;
      if (curr?.callId === callId && curr.status === 'ringing') {
        get().rejectCall('Missed call');
      }
    }, CALL_RING_TIMEOUT_MS);
  },

  acceptCall: async (asVideoOverride) => {
    if (isAcceptingCall) return;
    const call = get().activeCall;
    if (!call || call.direction !== 'incoming' || call.status !== 'ringing') {
      return;
    }

    clearCallRingTimer();
    stopAllRings();

    const wantVideo =
      typeof asVideoOverride === 'boolean'
        ? asVideoOverride
        : call.mediaType === 'video';

    isAcceptingCall = true;
    let media;
    try {
      media = await acquireLocalMedia({ video: wantVideo, facingMode: 'user' });
    } finally {
      isAcceptingCall = false;
    }
    if (!media.ok) {
      get().showToast(media.error || 'Could not access microphone/camera.', 'info');
      get().setSendError(media.error || 'Could not access microphone/camera.');
      if (get().activeCall?.callId === call.callId) {
        if (socket.connected) {
          socket.emit('call:reject', { callId: call.callId, reason: 'No mic/camera' });
        }
        set({ activeCall: null });
      }
      return;
    }

    // Guard against caller cancelling/hanging up while waiting for mic/camera permission
    if (get().activeCall?.callId !== call.callId || !socket.connected) {
      for (const t of media.stream.getTracks()) {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      }
      return;
    }

    if (media.warning) {
      get().showToast(media.warning, 'info');
    }

    const effectiveVideo = media.hasVideo;
    createCallSession({
      callId: call.callId,
      peerId: call.peerId,
      role: 'callee',
      localStream: media.stream,
      facingMode: 'user',
      emitSignal: emitCallSignal,
      onRemoteStream: () => {
        set((curr) =>
          curr.activeCall?.callId === call.callId
            ? {
                activeCall: {
                  ...curr.activeCall,
                  mediaVersion: (curr.activeCall.mediaVersion || 0) + 1,
                },
              }
            : curr
        );
      },
      onConnectionState: (connState, errMsg) => {
        set((curr) => {
          if (curr.activeCall?.callId !== call.callId) return curr;
          if (connState === 'connected') {
            return {
              activeCall: {
                ...curr.activeCall,
                status: 'connected',
                connectedAt: curr.activeCall.connectedAt || Date.now(),
                error: null,
              },
            };
          }
          if (connState === 'reconnecting') {
            return {
              activeCall: {
                ...curr.activeCall,
                status: 'reconnecting',
              },
            };
          }
          return curr;
        });
        if (connState === 'failed') {
          get().endCall(errMsg || 'Connection failed');
        }
      },
      onScreenShareEnded: () => {
        set((curr) => {
          if (curr.activeCall?.callId !== call.callId) return curr;
          const next = {
            ...curr.activeCall,
            screenSharing: false,
            mediaVersion: (curr.activeCall.mediaVersion || 0) + 1,
          };
          emitCallMediaState(next);
          return { activeCall: next };
        });
      },
    });

    const updatedCall = {
      ...call,
      mediaType: effectiveVideo || call.mediaType === 'video' ? 'video' : 'audio',
      status: 'connecting',
      localMic: true,
      localCam: effectiveVideo,
      mediaVersion: 1,
    };
    set({ activeCall: updatedCall });

    socket.emit('call:accept', { callId: call.callId }, (ack) => {
      if (!ack?.ok) {
        stopCallSession();
        set({ activeCall: null });
        get().showToast(ack?.error || 'Call ended.', 'info');
        return;
      }
      emitCallMediaState(updatedCall);
    });
  },

  rejectCall: (reason = 'Declined') => {
    const call = get().activeCall;
    if (!call) return;
    clearCallRingTimer();
    stopAllRings();
    stopCallSession();
    if (socket.connected) {
      socket.emit('call:reject', { callId: call.callId, reason });
    }
    set({ activeCall: null });
  },

  endCall: (reason = 'Ended') => {
    const call = get().activeCall;
    clearCallRingTimer();
    stopAllRings();
    stopCallSession();
    if (!call) return;

    if (socket.connected && call.status !== 'ended') {
      socket.emit('call:end', { callId: call.callId, reason });
    }
    if (get().soundEnabled && call.status !== 'calling') {
      playCallEndSound();
    }
    set({ activeCall: null });
    if (reason && reason !== 'Ended') {
      get().showToast(`Call ended: ${reason}`, 'info');
    }
  },

  handleCallAccepted: ({ callId }) => {
    const call = get().activeCall;
    if (!call || call.callId !== callId) return;
    clearCallRingTimer();
    stopAllRings();
    set((curr) =>
      curr.activeCall?.callId === callId
        ? { activeCall: { ...curr.activeCall, status: 'connecting' } }
        : curr
    );
    emitCallMediaState(call);
    createAndSendCallOffer(callId);
  },

  handleCallRejected: ({ callId, reason }) => {
    const call = get().activeCall;
    if (!call || call.callId !== callId) return;
    clearCallRingTimer();
    stopAllRings();
    stopCallSession();
    if (get().soundEnabled) {
      playCallEndSound();
    }
    set({ activeCall: null });
    get().showToast(
      reason === 'Busy'
        ? `${call.peerName} is busy on another call.`
        : `${call.peerName} declined the call.`,
      'info'
    );
  },

  handleCallEnded: ({ callId, reason }) => {
    const call = get().activeCall;
    if (!call || (callId && call.callId !== callId)) return;
    clearCallRingTimer();
    stopAllRings();
    stopCallSession();
    if (get().soundEnabled) {
      playCallEndSound();
    }
    set({ activeCall: null });
    get().showToast(
      reason && reason !== 'Ended' ? `Call ended: ${reason}` : 'Call ended.',
      'info'
    );
  },

  handleCallSignal: ({ callId, signal }) => {
    const call = get().activeCall;
    if (!call || call.callId !== callId || !signal) return;
    handleIncomingCallSignal(callId, signal);
  },

  handleCallMediaState: ({ callId, micEnabled, camEnabled, screenSharing }) => {
    let shouldYieldScreenShare = false;
    let peerName = '';

    set((curr) => {
      if (curr.activeCall?.callId !== callId) return curr;
      const remoteSharing = Boolean(screenSharing);
      // Deterministic tie-breaker if both peers start screen sharing at the exact same moment:
      // caller keeps sharing, callee yields cleanly.
      if (
        remoteSharing &&
        curr.activeCall.screenSharing &&
        curr.activeCall.direction === 'incoming'
      ) {
        shouldYieldScreenShare = true;
        peerName = curr.activeCall.peerName;
      }

      return {
        activeCall: {
          ...curr.activeCall,
          remoteMic: Boolean(micEnabled),
          remoteCam: Boolean(camEnabled),
          remoteScreenSharing: remoteSharing,
          mediaType:
            camEnabled || remoteSharing ? 'video' : curr.activeCall.mediaType,
        },
      };
    });

    if (shouldYieldScreenShare) {
      stopScreenShare();
      get().showToast(`${peerName} started sharing their screen first.`, 'info');
    }
  },

  toggleCallMic: () => {
    const call = get().activeCall;
    if (!call) return;
    const nextMic = !call.localMic;
    setLocalMicEnabled(nextMic);
    const updated = { ...call, localMic: nextMic };
    set({ activeCall: updated });
    emitCallMediaState(updated);
  },

  toggleCallCamera: async () => {
    const call = get().activeCall;
    if (!call) return;
    const nextCam = !call.localCam;
    const res = await setLocalCameraEnabled(nextCam);
    if (!res.ok) {
      if (res.error) get().showToast(res.error, 'info');
      return;
    }
    const updated = {
      ...call,
      localCam: res.enabled,
      mediaType: res.enabled ? 'video' : call.mediaType,
      mediaVersion: res.streamUpdated
        ? (call.mediaVersion || 0) + 1
        : call.mediaVersion,
    };
    set({ activeCall: updated });
    emitCallMediaState(updated);
  },

  flipCallCamera: async () => {
    const call = get().activeCall;
    if (!call || !call.localCam || call.screenSharing) return;
    const res = await flipLocalCamera();
    if (!res.ok) {
      if (res.error) get().showToast(res.error, 'info');
      return;
    }
    set((curr) =>
      curr.activeCall?.callId === call.callId
        ? {
            activeCall: {
              ...curr.activeCall,
              facingMode: res.facingMode,
              mediaVersion: (curr.activeCall.mediaVersion || 0) + 1,
            },
          }
        : curr
    );
  },

  toggleCallScreenShare: async () => {
    const call = get().activeCall;
    if (!call) return;

    if (call.screenSharing) {
      await stopScreenShare();
      return;
    }

    if (call.remoteScreenSharing) {
      get().showToast(`${call.peerName} is currently sharing their screen.`, 'info');
      return;
    }

    const res = await startScreenShare();
    if (!res.ok) {
      if (res.error) get().showToast(res.error, 'info');
      return;
    }

    // Re-check in case peer started sharing while picker was open
    const latest = get().activeCall;
    if (!latest || latest.callId !== call.callId) {
      await stopScreenShare();
      return;
    }
    if (latest.remoteScreenSharing && latest.direction === 'incoming') {
      await stopScreenShare();
      get().showToast(`${latest.peerName} is currently sharing their screen.`, 'info');
      return;
    }

    const updated = {
      ...latest,
      screenSharing: true,
      mediaType: 'video',
      mediaVersion: (latest.mediaVersion || 0) + 1,
    };
    set({ activeCall: updated });
    emitCallMediaState(updated);
  },

  toggleCallMinimized: () =>
    set((curr) =>
      curr.activeCall
        ? {
            activeCall: {
              ...curr.activeCall,
              isMinimized: !curr.activeCall.isMinimized,
            },
          }
        : curr
    ),
}));
