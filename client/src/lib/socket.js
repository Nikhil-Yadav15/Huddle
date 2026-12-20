import { io } from 'socket.io-client';

export const SERVER_URL = (
  import.meta.env.VITE_SERVER_URL || 'http://localhost:3001'
).replace(/\/+$/, '');

export const socket = io(SERVER_URL, {
  autoConnect: false,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
});

let listenersBound = false;
let initialConnectHandler = null;
let initialErrorHandler = null;

function clearInitialHandlers() {
  if (initialConnectHandler) {
    socket.off('connect', initialConnectHandler);
    initialConnectHandler = null;
  }
  if (initialErrorHandler) {
    socket.off('connect_error', initialErrorHandler);
    initialErrorHandler = null;
  }
}

/**
 * Registers singleton Socket.IO listeners once (React StrictMode-safe).
 */
export function initSocketListeners(useChatStore) {
  if (listenersBound) return;
  listenersBound = true;

  socket.on('connect', () => {
    const state = useChatStore.getState();
    state.setConnectionStatus('connected');

    // Auto re-join when reconnecting after an established session
    if (state.joinedName && !state.isJoining) {
      socket.emit(
        'join',
        {
          name: state.joinedName,
          ...(state.avatarSeed ? { avatarSeed: state.avatarSeed } : {}),
        },
        (ack) => {
        if (ack?.ok) {
          useChatStore.getState().handleJoinSuccess(ack.user, ack.participants);
          const currentStatus = useChatStore.getState().myStatus;
          if (currentStatus === 'away') {
            socket.emit('presence:status', { status: 'away' });
          }
        } else {
          useChatStore.getState().handleReconnectJoinFailure(
            ack?.error || 'Session expired. Please join again.'
          );
        }
      });
    }
  });

  socket.on('disconnect', (reason) => {
    const state = useChatStore.getState();
    if (state.activeCall) {
      state.handleCallEnded({
        callId: state.activeCall.callId,
        reason: reason === 'io client disconnect' ? 'Ended' : 'Connection lost',
      });
    }
    if (reason === 'io client disconnect') {
      state.setConnectionStatus('disconnected');
    } else if (state.joinedName || state.isJoining) {
      state.setConnectionStatus('reconnecting');
    } else {
      state.setConnectionStatus('disconnected');
    }
  });

  socket.on('connect_error', () => {
    const state = useChatStore.getState();
    if (state.joinedName) {
      state.setConnectionStatus('reconnecting');
    }
  });

  socket.io.on('reconnect_attempt', () => {
    const state = useChatStore.getState();
    if (state.joinedName) {
      state.setConnectionStatus('reconnecting');
    }
  });

  socket.io.on('reconnect_failed', () => {
    useChatStore.getState().setConnectionStatus('disconnected');
  });

  socket.on('participants:update', (participants) => {
    useChatStore.getState().handleParticipantsUpdate(participants);
  });

  socket.on('dm:receive', (message) => {
    useChatStore.getState().handleDmReceive(message);
  });

  socket.on('dm:status', (payload) => {
    useChatStore.getState().handleDmStatus(payload);
  });

  socket.on('dm:read', (payload) => {
    useChatStore.getState().handleDmRead(payload);
  });

  socket.on('group:receive', (message) => {
    useChatStore.getState().handleGroupReceive(message);
  });

  socket.on('message:edited', (payload) => {
    useChatStore.getState().handleMessageEdited(payload);
  });

  socket.on('message:deleted', (payload) => {
    useChatStore.getState().handleMessageDeleted(payload);
  });

  socket.on('message:reaction', (payload) => {
    useChatStore.getState().handleMessageReaction(payload);
  });

  socket.on('typing:update', (payload) => {
    useChatStore.getState().handleTypingUpdate(payload);
  });

  socket.on('file:offer', (offer) => {
    useChatStore.getState().handleFileOffer(offer);
  });

  socket.on('file:response', (payload) => {
    useChatStore.getState().handleFileResponse(payload);
  });

  socket.on('file:cancelled', (payload) => {
    useChatStore.getState().handleFileCancelled(payload);
  });

  socket.on('webrtc:signal', (payload) => {
    useChatStore.getState().handleWebRtcSignal(payload);
  });

  socket.on('call:incoming', (payload) => {
    useChatStore.getState().handleCallIncoming(payload);
  });

  socket.on('call:accepted', (payload) => {
    useChatStore.getState().handleCallAccepted(payload);
  });

  socket.on('call:rejected', (payload) => {
    useChatStore.getState().handleCallRejected(payload);
  });

  socket.on('call:ended', (payload) => {
    useChatStore.getState().handleCallEnded(payload);
  });

  socket.on('call:signal', (payload) => {
    useChatStore.getState().handleCallSignal(payload);
  });

  socket.on('call:media-state', (payload) => {
    useChatStore.getState().handleCallMediaState(payload);
  });
}

export function emitWebRtcSignal(toId, transferId, signal) {
  if (socket.connected && toId && transferId && signal) {
    socket.emit('webrtc:signal', { toId, transferId, signal });
  }
}

export function emitCallSignal(callId, signal) {
  if (socket.connected && callId && signal) {
    socket.emit('call:signal', { callId, signal });
  }
}

/**
 * Connects (if needed) and emits `join` with the provided display name.
 */
export function connectAndJoin(name, useChatStore, avatarSeed = '') {
  clearInitialHandlers();

  const emitJoin = () => {
    socket.emit(
      'join',
      { name, ...(avatarSeed ? { avatarSeed } : {}) },
      (ack) => {
      if (ack?.ok) {
        useChatStore.getState().handleJoinSuccess(ack.user, ack.participants);
      } else {
        useChatStore.getState().handleJoinError(
          ack?.error || 'Could not join workspace.'
        );
      }
    });
  };

  if (socket.connected) {
    emitJoin();
    return;
  }

  initialConnectHandler = () => {
    clearInitialHandlers();
    emitJoin();
  };

  initialErrorHandler = () => {
    clearInitialHandlers();
    socket.disconnect();
    useChatStore
      .getState()
      .handleJoinError('Unable to reach the server. Check your connection and try again.');
  };

  socket.once('connect', initialConnectHandler);
  socket.once('connect_error', initialErrorHandler);
  socket.connect();
}

export function disconnectSocket() {
  clearInitialHandlers();
  if (socket.connected || socket.active) {
    socket.disconnect();
  }
}
