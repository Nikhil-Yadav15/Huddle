export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const CHUNK_SIZE = 32 * 1024; // 32 KB
const BUFFER_HIGH_WATER = 1024 * 1024; // 1 MB
const BUFFER_LOW_THRESHOLD = 256 * 1024; // 256 KB
const HANDSHAKE_TIMEOUT_MS = 15000;
const PROGRESS_THROTTLE_MS = 85;

export const SAFE_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const SAFE_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
]);

export function normalizeMimeType(mimeType) {
  if (typeof mimeType !== 'string') return 'application/octet-stream';
  return mimeType.split(';')[0].trim().toLowerCase() || 'application/octet-stream';
}

export function isSafeAudioMimeType(mimeType) {
  return SAFE_AUDIO_MIME_TYPES.has(normalizeMimeType(mimeType));
}

export function createSafeImagePreviewUrl(file) {
  if (!file) return null;
  const baseMime = normalizeMimeType(file.type);
  if (!SAFE_IMAGE_MIME_TYPES.has(baseMime) && !SAFE_AUDIO_MIME_TYPES.has(baseMime)) {
    return null;
  }
  try {
    return URL.createObjectURL(file);
  } catch {
    return null;
  }
}

/** @type {Map<string, File>} */
const outgoingFiles = new Map();
/** @type {Map<string, object>} */
const activeSessions = new Map();

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB`;
}

export function formatSpeed(bps) {
  if (!Number.isFinite(bps) || bps <= 0) return '';
  return `${formatBytes(bps)}/s`;
}

function getIceServers() {
  const servers = [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
      ],
    },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL;
  if (typeof turnUrl === 'string' && turnUrl.trim()) {
    const entry = { urls: turnUrl.trim() };
    if (import.meta.env.VITE_TURN_USERNAME) {
      entry.username = import.meta.env.VITE_TURN_USERNAME;
    }
    if (import.meta.env.VITE_TURN_CREDENTIAL) {
      entry.credential = import.meta.env.VITE_TURN_CREDENTIAL;
    }
    servers.push(entry);
  }
  return servers;
}

async function computeSha256Hex(bufferOrBlob) {
  if (!globalThis.crypto?.subtle) return null;
  const buf =
    bufferOrBlob instanceof ArrayBuffer
      ? bufferOrBlob
      : await bufferOrBlob.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function registerOutgoingFile(transferId, file) {
  outgoingFiles.set(transferId, file);
}

export function getOutgoingFile(transferId) {
  return outgoingFiles.get(transferId) || null;
}

export function removeOutgoingFile(transferId) {
  outgoingFiles.delete(transferId);
}

function cleanupSession(transferId) {
  const session = activeSessions.get(transferId);
  if (!session) return;

  session.closed = true;
  if (session.handshakeTimer) {
    clearTimeout(session.handshakeTimer);
    session.handshakeTimer = null;
  }
  if (session.dc) {
    try {
      session.dc.onopen = null;
      session.dc.onmessage = null;
      session.dc.onerror = null;
      session.dc.onclose = null;
      session.dc.onbufferedamountlow = null;
      if (session.dc.readyState !== 'closed') {
        session.dc.close();
      }
    } catch {
      // Ignore cleanup errors
    }
  }
  if (session.pc) {
    try {
      session.pc.onicecandidate = null;
      session.pc.ondatachannel = null;
      session.pc.onconnectionstatechange = null;
      session.pc.oniceconnectionstatechange = null;
      session.pc.close();
    } catch {
      // Ignore cleanup errors
    }
  }
  activeSessions.delete(transferId);
}

export function abortTransferSession(transferId) {
  cleanupSession(transferId);
  outgoingFiles.delete(transferId);
}

export function abortTransfersForChat(chatId) {
  for (const [transferId, session] of activeSessions.entries()) {
    if (session.chatId === chatId) {
      cleanupSession(transferId);
      outgoingFiles.delete(transferId);
    }
  }
}

export function abortAllTransferSessions() {
  for (const transferId of Array.from(activeSessions.keys())) {
    cleanupSession(transferId);
  }
  outgoingFiles.clear();
}

function waitForBufferedAmountLow(dc, session) {
  return new Promise((resolve) => {
    if (
      session.closed ||
      dc.readyState !== 'open' ||
      dc.bufferedAmount <= BUFFER_LOW_THRESHOLD
    ) {
      resolve();
      return;
    }
    const onLow = () => {
      dc.removeEventListener('bufferedamountlow', onLow);
      dc.removeEventListener('close', onClose);
      resolve();
    };
    const onClose = () => {
      dc.removeEventListener('bufferedamountlow', onLow);
      dc.removeEventListener('close', onClose);
      resolve();
    };
    dc.addEventListener('bufferedamountlow', onLow);
    dc.addEventListener('close', onClose);
  });
}

function createPeerSessionBase({
  transferId,
  peerId,
  chatId,
  role,
  emitSignal,
  onStatus,
}) {
  if (typeof RTCPeerConnection === 'undefined') {
    onStatus({
      status: 'failed',
      error: 'WebRTC is not supported in this browser.',
    });
    return null;
  }

  cleanupSession(transferId);

  const pc = new RTCPeerConnection({ iceServers: getIceServers() });
  const session = {
    transferId,
    peerId,
    chatId,
    role,
    pc,
    dc: null,
    closed: false,
    pendingCandidates: [],
    handshakeTimer: null,
  };

  activeSessions.set(transferId, session);

  session.handshakeTimer = setTimeout(() => {
    if (session.closed) return;
    cleanupSession(transferId);
    outgoingFiles.delete(transferId);
    onStatus({
      status: 'failed',
      error:
        'Direct P2P connection timed out (firewall or NAT may have blocked it).',
    });
  }, HANDSHAKE_TIMEOUT_MS);

  pc.onicecandidate = (event) => {
    if (session.closed || !event.candidate) return;
    emitSignal(peerId, transferId, {
      candidate: event.candidate.toJSON
        ? event.candidate.toJSON()
        : event.candidate,
    });
  };

  const handleFailure = () => {
    if (session.closed) return;
    cleanupSession(transferId);
    outgoingFiles.delete(transferId);
    onStatus({
      status: 'failed',
      error: 'Direct P2P connection failed (network or firewall blocked).',
    });
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') {
      handleFailure();
    }
  };

  pc.oniceconnectionstatechange = () => {
    if (pc.iceConnectionState === 'failed') {
      handleFailure();
    }
  };

  return session;
}

export async function startOutgoingTransfer({
  transferId,
  peerId,
  chatId,
  emitSignal,
  onStatus,
}) {
  const file = outgoingFiles.get(transferId);
  if (!file) {
    onStatus({ status: 'failed', error: 'Original file is no longer available.' });
    return;
  }

  const session = createPeerSessionBase({
    transferId,
    peerId,
    chatId,
    role: 'sender',
    emitSignal,
    onStatus,
  });
  if (!session) return;

  const { pc } = session;
  const dc = pc.createDataChannel('huddle-file', { ordered: true });
  dc.binaryType = 'arraybuffer';
  dc.bufferedAmountLowThreshold = BUFFER_LOW_THRESHOLD;
  session.dc = dc;

  let senderAcked = false;

  dc.onmessage = (event) => {
    if (session.closed || typeof event.data !== 'string') return;
    try {
      const msg = JSON.parse(event.data);
      if (msg?.type === 'ack') {
        senderAcked = true;
        cleanupSession(transferId);
        outgoingFiles.delete(transferId);
        onStatus({
          status: 'completed',
          progress: 100,
          bytesTransferred: file.size,
          bytesRemaining: 0,
          speedBps: 0,
          verified: Boolean(msg.verified),
        });
      } else if (msg?.type === 'abort') {
        cleanupSession(transferId);
        outgoingFiles.delete(transferId);
        onStatus({
          status: 'failed',
          error: msg.error || 'Transfer aborted by recipient.',
        });
      }
    } catch {
      // Ignore malformed control payloads
    }
  };

  dc.onerror = () => {
    if (session.closed || senderAcked) return;
    cleanupSession(transferId);
    outgoingFiles.delete(transferId);
    onStatus({ status: 'failed', error: 'Peer data channel error.' });
  };

  dc.onclose = () => {
    if (session.closed || senderAcked) return;
    cleanupSession(transferId);
    outgoingFiles.delete(transferId);
    onStatus({ status: 'failed', error: 'Connection closed before completion.' });
  };

  dc.onopen = async () => {
    if (session.closed) return;
    if (session.handshakeTimer) {
      clearTimeout(session.handshakeTimer);
      session.handshakeTimer = null;
    }

    const totalSize = file.size;
    const startedAt = Date.now();
    let lastEmitAt = 0;

    onStatus({
      status: 'transferring',
      progress: 0,
      bytesTransferred: 0,
      bytesRemaining: totalSize,
      speedBps: 0,
    });

    try {
      let offset = 0;
      while (offset < totalSize) {
        if (session.closed || dc.readyState !== 'open') return;

        if (dc.bufferedAmount > BUFFER_HIGH_WATER) {
          await waitForBufferedAmountLow(dc, session);
          if (session.closed || dc.readyState !== 'open') return;
        }

        const end = Math.min(offset + CHUNK_SIZE, totalSize);
        const chunkBuffer = await file.slice(offset, end).arrayBuffer();
        if (session.closed || dc.readyState !== 'open') return;

        dc.send(chunkBuffer);
        offset = end;

        const now = Date.now();
        if (now - lastEmitAt >= PROGRESS_THROTTLE_MS || offset >= totalSize) {
          lastEmitAt = now;
          const transmitted = Math.max(
            0,
            Math.min(totalSize, offset - dc.bufferedAmount)
          );
          const elapsedSec = Math.max(0.1, (now - startedAt) / 1000);
          const speedBps = transmitted / elapsedSec;
          onStatus({
            status: 'transferring',
            progress: Math.min(99, Math.round((transmitted / totalSize) * 100)),
            bytesTransferred: transmitted,
            bytesRemaining: Math.max(0, totalSize - transmitted),
            speedBps,
          });
        }
      }

      // Wait for SCTP buffer to drain so progress reflects sent data before EOF
      while (!session.closed && dc.readyState === 'open' && dc.bufferedAmount > 0) {
        const transmitted = Math.max(
          0,
          Math.min(totalSize, totalSize - dc.bufferedAmount)
        );
        const elapsedSec = Math.max(0.1, (Date.now() - startedAt) / 1000);
        onStatus({
          status: 'transferring',
          progress: Math.min(99, Math.round((transmitted / totalSize) * 100)),
          bytesTransferred: transmitted,
          bytesRemaining: Math.max(0, totalSize - transmitted),
          speedBps: transmitted / elapsedSec,
        });
        await new Promise((r) => setTimeout(r, 60));
      }

      if (session.closed || dc.readyState !== 'open') return;

      const sha256 = await computeSha256Hex(file);
      if (session.closed || dc.readyState !== 'open') return;

      dc.send(JSON.stringify({ type: 'eof', sha256 }));
    } catch {
      if (session.closed) return;
      cleanupSession(transferId);
      outgoingFiles.delete(transferId);
      onStatus({ status: 'failed', error: 'Failed while reading or sending file.' });
    }
  };

  try {
    const offer = await pc.createOffer();
    if (session.closed) return;
    await pc.setLocalDescription(offer);
    emitSignal(peerId, transferId, { sdp: pc.localDescription });
  } catch {
    if (session.closed) return;
    cleanupSession(transferId);
    outgoingFiles.delete(transferId);
    onStatus({ status: 'failed', error: 'Could not initialize WebRTC offer.' });
  }
}

export function prepareIncomingTransfer({
  transferId,
  peerId,
  chatId,
  name,
  size,
  mimeType,
  emitSignal,
  onStatus,
}) {
  if (!Number.isInteger(size) || size < 1 || size > MAX_FILE_SIZE_BYTES) {
    onStatus({
      status: 'failed',
      error: 'Incoming file exceeds the 10 MB limit.',
    });
    return;
  }

  const session = createPeerSessionBase({
    transferId,
    peerId,
    chatId,
    role: 'receiver',
    emitSignal,
    onStatus,
  });
  if (!session) return;

  const { pc } = session;
  const chunks = [];
  let receivedBytes = 0;
  let completed = false;
  const startedAt = Date.now();
  let lastEmitAt = 0;

  pc.ondatachannel = (event) => {
    const dc = event.channel;
    dc.binaryType = 'arraybuffer';
    session.dc = dc;

    dc.onopen = () => {
      if (session.closed) return;
      if (session.handshakeTimer) {
        clearTimeout(session.handshakeTimer);
        session.handshakeTimer = null;
      }
      onStatus({
        status: 'transferring',
        progress: 0,
        bytesTransferred: 0,
        bytesRemaining: size,
        speedBps: 0,
      });
    };

    dc.onmessage = async (msgEvent) => {
      if (session.closed || completed) return;

      if (typeof msgEvent.data === 'string') {
        try {
          const ctrl = JSON.parse(msgEvent.data);
          if (ctrl?.type !== 'eof') return;

          if (receivedBytes !== size) {
            dc.send(
              JSON.stringify({ type: 'abort', error: 'Incomplete file received.' })
            );
            cleanupSession(transferId);
            onStatus({
              status: 'failed',
              error: 'Incomplete file received from peer.',
            });
            return;
          }

          const normalizedMime = normalizeMimeType(mimeType);
          const safeMime =
            SAFE_IMAGE_MIME_TYPES.has(normalizedMime) ||
            SAFE_AUDIO_MIME_TYPES.has(normalizedMime)
              ? normalizedMime
              : 'application/octet-stream';
          const blob = new Blob(chunks, { type: safeMime });
          let verified = true;

          if (ctrl.sha256 && globalThis.crypto?.subtle) {
            const actualHash = await computeSha256Hex(blob);
            if (actualHash && actualHash !== ctrl.sha256) {
              verified = false;
              dc.send(
                JSON.stringify({
                  type: 'abort',
                  error: 'File checksum verification failed.',
                })
              );
              cleanupSession(transferId);
              onStatus({
                status: 'failed',
                error: 'File integrity check failed.',
              });
              return;
            }
          }

          completed = true;
          try {
            dc.send(JSON.stringify({ type: 'ack', verified }));
          } catch {
            // Best-effort ack
          }

          const blobUrl = URL.createObjectURL(blob);
          onStatus({
            status: 'completed',
            progress: 100,
            bytesTransferred: size,
            bytesRemaining: 0,
            speedBps: 0,
            blobUrl,
            verified,
            safeName: name,
          });

          setTimeout(() => cleanupSession(transferId), 200);
        } catch {
          cleanupSession(transferId);
          onStatus({ status: 'failed', error: 'Invalid file completion frame.' });
        }
        return;
      }

      const byteLength =
        msgEvent.data instanceof ArrayBuffer
          ? msgEvent.data.byteLength
          : msgEvent.data?.byteLength || 0;

      if (
        receivedBytes + byteLength > size ||
        receivedBytes + byteLength > MAX_FILE_SIZE_BYTES
      ) {
        try {
          dc.send(
            JSON.stringify({ type: 'abort', error: 'File exceeded 10 MB limit.' })
          );
        } catch {
          // Ignore send errors on abort
        }
        cleanupSession(transferId);
        onStatus({
          status: 'failed',
          error: 'Received bytes exceeded declared file size.',
        });
        return;
      }

      chunks.push(msgEvent.data);
      receivedBytes += byteLength;

      const now = Date.now();
      if (now - lastEmitAt >= PROGRESS_THROTTLE_MS || receivedBytes >= size) {
        lastEmitAt = now;
        const elapsedSec = Math.max(0.1, (now - startedAt) / 1000);
        onStatus({
          status: 'transferring',
          progress: Math.min(99, Math.round((receivedBytes / size) * 100)),
          bytesTransferred: receivedBytes,
          bytesRemaining: Math.max(0, size - receivedBytes),
          speedBps: receivedBytes / elapsedSec,
        });
      }
    };

    dc.onerror = () => {
      if (session.closed || completed) return;
      cleanupSession(transferId);
      onStatus({ status: 'failed', error: 'Peer data channel error.' });
    };

    dc.onclose = () => {
      if (session.closed || completed) return;
      cleanupSession(transferId);
      onStatus({
        status: 'failed',
        error: 'Sender closed the connection before completion.',
      });
    };
  };
}

export async function handleIncomingWebRtcSignal({
  transferId,
  peerId,
  signal,
  emitSignal,
  onStatus,
}) {
  const session = activeSessions.get(transferId);
  if (!session || session.closed || session.peerId !== peerId) return;

  const { pc } = session;
  try {
    if (signal.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      if (session.closed) return;

      while (session.pendingCandidates.length > 0) {
        const candidate = session.pendingCandidates.shift();
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      }

      if (signal.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        if (session.closed) return;
        await pc.setLocalDescription(answer);
        emitSignal(peerId, transferId, { sdp: pc.localDescription });
      }
    } else if ('candidate' in signal && signal.candidate) {
      if (pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      } else {
        session.pendingCandidates.push(signal.candidate);
      }
    }
  } catch {
    if (session.closed) return;
    cleanupSession(transferId);
    outgoingFiles.delete(transferId);
    onStatus({
      status: 'failed',
      error: 'WebRTC negotiation failed.',
    });
  }
}
