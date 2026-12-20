/**
 * Dedicated WebRTC 1-on-1 Audio/Video call manager.
 * Zero media ever passes through Huddle's Node server.
 */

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

/**
 * Active call runtime state (kept outside Zustand so MediaStream/PC stay non-reactive).
 * @type {{
 *   callId: string,
 *   peerId: string,
 *   role: 'caller' | 'callee',
 *   pc: RTCPeerConnection,
 *   localStream: MediaStream | null,
 *   remoteStream: MediaStream,
 *   cameraTrack: MediaStreamTrack | null,
 *   screenTrack: MediaStreamTrack | null,
 *   facingMode: 'user' | 'environment',
 *   pendingCandidates: RTCIceCandidateInit[],
 *   makingOffer: boolean,
 *   closed: boolean,
 *   emitSignal: Function,
 *   onRemoteStream: Function,
 *   onConnectionState: Function,
 *   onScreenShareEnded: Function | null,
 * } | null}
 */
let current = null;

function stopStreamTracks(stream) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore stop errors
    }
  }
}

export function getLocalStream() {
  return current?.localStream || null;
}

export function getRemoteStream() {
  return current?.remoteStream || null;
}

export function getCurrentCallId() {
  return current?.callId || null;
}

export function canFlipCamera() {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)').matches
  );
}

export function canShareScreen() {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function'
  );
}

function mapMediaError(err, wantVideo) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return wantVideo
      ? 'Camera or microphone permission was denied.'
      : 'Microphone permission was denied.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return wantVideo
      ? 'No camera or microphone found on this device.'
      : 'No microphone found on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera or microphone is already in use by another app.';
  }
  return 'Could not access your microphone or camera.';
}

/**
 * Acquire local audio (and optionally video) stream.
 * If video fails due to missing camera/permission, gracefully falls back to audio-only.
 */
export async function acquireLocalMedia({ video = false, facingMode = 'user' } = {}) {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      ok: false,
      error: 'Audio/video calling is not supported in this browser.',
    };
  }

  const audioConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };

  if (video) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
        },
      });
      return { ok: true, stream, hasVideo: stream.getVideoTracks().length > 0 };
    } catch (videoErr) {
      // Fallback gracefully to audio-only if camera failed
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: false,
        });
        return {
          ok: true,
          stream: audioOnly,
          hasVideo: false,
          warning: 'Camera unavailable — joined with audio only.',
        };
      } catch (audioErr) {
        return { ok: false, error: mapMediaError(audioErr || videoErr, video) };
      }
    }
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: audioConstraints,
      video: false,
    });
    return { ok: true, stream, hasVideo: false };
  } catch (err) {
    return { ok: false, error: mapMediaError(err, false) };
  }
}

export function stopCallSession() {
  if (!current) return;
  const session = current;
  current = null;
  session.closed = true;

  if (session.screenTrack) {
    try {
      session.screenTrack.onended = null;
      session.screenTrack.stop();
    } catch {
      // Ignore
    }
  }
  if (session.cameraTrack) {
    try {
      session.cameraTrack.stop();
    } catch {
      // Ignore
    }
  }
  stopStreamTracks(session.localStream);
  stopStreamTracks(session.remoteStream);

  try {
    session.pc.onicecandidate = null;
    session.pc.ontrack = null;
    session.pc.onconnectionstatechange = null;
    session.pc.oniceconnectionstatechange = null;
    session.pc.close();
  } catch {
    // Ignore
  }
}

export function createCallSession({
  callId,
  peerId,
  role,
  localStream,
  facingMode = 'user',
  emitSignal,
  onRemoteStream,
  onConnectionState,
  onScreenShareEnded,
}) {
  stopCallSession();

  if (typeof RTCPeerConnection === 'undefined') {
    onConnectionState?.('failed', 'WebRTC is not supported in this browser.');
    return null;
  }

  const pc = new RTCPeerConnection({ iceServers: getIceServers() });
  const remoteStream = new MediaStream();
  const cameraTrack = localStream?.getVideoTracks?.()[0] || null;

  const session = {
    callId,
    peerId,
    role,
    pc,
    localStream,
    remoteStream,
    cameraTrack,
    screenTrack: null,
    facingMode,
    pendingCandidates: [],
    makingOffer: false,
    closed: false,
    emitSignal,
    onRemoteStream,
    onConnectionState,
    onScreenShareEnded: onScreenShareEnded || null,
  };

  current = session;

  if (localStream) {
    for (const track of localStream.getTracks()) {
      pc.addTrack(track, localStream);
    }
  }

  pc.ontrack = (event) => {
    if (session.closed) return;
    const existing = remoteStream.getTracks();
    const incomingTracks =
      event.streams && event.streams[0]
        ? event.streams[0].getTracks()
        : event.track
          ? [event.track]
          : [];

    let changed = false;
    for (const track of incomingTracks) {
      if (!existing.some((t) => t.id === track.id)) {
        remoteStream.addTrack(track);
        changed = true;
      }
    }

    // Clone MediaStream reference so browsers re-bind srcObject and immediately
    // decode newly added video tracks (Safari / mobile Chrome quirk).
    if (changed) {
      session.remoteStream = new MediaStream(remoteStream.getTracks());
    }
    onRemoteStream?.(session.remoteStream);
  };

  pc.onicecandidate = (event) => {
    if (session.closed || !event.candidate) return;
    emitSignal(callId, {
      candidate: event.candidate.toJSON
        ? event.candidate.toJSON()
        : event.candidate,
    });
  };

  const reportState = () => {
    if (session.closed) return;
    const state = pc.connectionState || pc.iceConnectionState;
    if (state === 'connected' || state === 'completed') {
      onConnectionState?.('connected');
    } else if (state === 'connecting' || state === 'checking') {
      onConnectionState?.('connecting');
    } else if (state === 'disconnected') {
      onConnectionState?.('reconnecting');
    } else if (state === 'failed') {
      onConnectionState?.(
        'failed',
        'Direct P2P call failed (firewall or strict NAT may have blocked it).'
      );
    }
  };

  pc.onconnectionstatechange = reportState;
  pc.oniceconnectionstatechange = reportState;

  return session;
}

export async function createAndSendCallOffer(callId) {
  const session = current;
  if (!session || session.closed || session.callId !== callId) return;

  try {
    session.makingOffer = true;
    const offer = await session.pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: true,
    });
    if (session.closed) return;
    await session.pc.setLocalDescription(offer);
    session.emitSignal(callId, { sdp: session.pc.localDescription });
  } catch {
    if (!session.closed) {
      session.onConnectionState?.('failed', 'Could not start WebRTC negotiation.');
    }
  } finally {
    if (session) session.makingOffer = false;
  }
}

export async function handleIncomingCallSignal(callId, signal) {
  const session = current;
  if (!session || session.closed || session.callId !== callId || !signal) return;

  const { pc } = session;
  try {
    if (signal.sdp) {
      const desc = new RTCSessionDescription(signal.sdp);

      // Handle polite glare cleanly during mid-call renegotiation (e.g., audio -> video)
      const isPolite = session.role === 'callee';
      const offerCollision =
        desc.type === 'offer' &&
        (session.makingOffer || pc.signalingState !== 'stable');
      if (offerCollision && !isPolite) {
        return;
      }

      await pc.setRemoteDescription(desc);
      if (session.closed) return;

      while (session.pendingCandidates.length > 0) {
        const candidate = session.pendingCandidates.shift();
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale candidate
        }
      }

      if (desc.type === 'offer') {
        const answer = await pc.createAnswer();
        if (session.closed) return;
        await pc.setLocalDescription(answer);
        session.emitSignal(callId, { sdp: pc.localDescription });
      }
    } else if ('candidate' in signal && signal.candidate) {
      if (pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      } else {
        session.pendingCandidates.push(signal.candidate);
      }
    }
  } catch {
    if (!session.closed && pc.connectionState === 'failed') {
      session.onConnectionState?.('failed', 'WebRTC call negotiation failed.');
    }
  }
}

export function setLocalMicEnabled(enabled) {
  if (!current?.localStream) return false;
  const audioTracks = current.localStream.getAudioTracks();
  for (const track of audioTracks) {
    track.enabled = Boolean(enabled);
  }
  return audioTracks.length > 0 && Boolean(enabled);
}

export async function setLocalCameraEnabled(enabled) {
  const session = current;
  if (!session || session.closed || !session.localStream) {
    return { ok: false, enabled: false };
  }

  // If screen sharing is active, leave camera state to stopScreenShare
  if (session.screenTrack) {
    if (session.cameraTrack) {
      session.cameraTrack.enabled = Boolean(enabled);
    }
    return { ok: true, enabled: Boolean(enabled) };
  }

  if (session.cameraTrack) {
    session.cameraTrack.enabled = Boolean(enabled);
    return { ok: true, enabled: Boolean(enabled) };
  }

  if (!enabled) {
    return { ok: true, enabled: false };
  }

  // Audio-only call upgrading to video: grab camera and renegotiate cleanly
  try {
    const camStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: session.facingMode },
        width: { ideal: 1280, max: 1920 },
        height: { ideal: 720, max: 1080 },
      },
      audio: false,
    });
    const newTrack = camStream.getVideoTracks()[0];
    if (!newTrack) {
      return { ok: false, enabled: false, error: 'No camera found.' };
    }
    if (session.closed) {
      newTrack.stop();
      return { ok: false, enabled: false };
    }

    session.cameraTrack = newTrack;
    session.localStream.addTrack(newTrack);

    const videoSender = session.pc
      .getSenders()
      .find((s) => s.track?.kind === 'video');
    if (videoSender) {
      await videoSender.replaceTrack(newTrack);
    } else {
      session.pc.addTrack(newTrack, session.localStream);
      await createAndSendCallOffer(session.callId);
    }
    return { ok: true, enabled: true, streamUpdated: true };
  } catch (err) {
    return { ok: false, enabled: false, error: mapMediaError(err, true) };
  }
}

async function openCameraTrack({ facingMode, deviceId }) {
  const baseVideo = {
    width: { ideal: 1280, max: 1920 },
    height: { ideal: 720, max: 1080 },
  };

  if (deviceId) {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { ...baseVideo, deviceId: { exact: deviceId } },
      audio: false,
    });
    return stream.getVideoTracks()[0] || null;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { ...baseVideo, facingMode: { exact: facingMode } },
      audio: false,
    });
    return stream.getVideoTracks()[0] || null;
  } catch {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { ...baseVideo, facingMode: { ideal: facingMode } },
      audio: false,
    });
    return stream.getVideoTracks()[0] || null;
  }
}

export async function flipLocalCamera() {
  const session = current;
  if (!session || session.closed || !session.cameraTrack || session.screenTrack) {
    return { ok: false };
  }

  const prevFacing = session.facingMode;
  const nextFacing = prevFacing === 'user' ? 'environment' : 'user';
  const oldTrack = session.cameraTrack;
  const oldDeviceId = oldTrack.getSettings?.()?.deviceId || null;

  const videoSender = session.pc
    .getSenders()
    .find((s) => s.track === oldTrack || s.track?.kind === 'video');

  // Inspect available cameras before releasing the active track
  let altDeviceId = null;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices?.();
    const videoInputs = (devices || []).filter((d) => d.kind === 'videoinput');
    if (videoInputs.length === 1) {
      return { ok: false, error: 'Only one camera detected on this device.' };
    }
    if (videoInputs.length > 1) {
      const labelMatcher =
        nextFacing === 'environment'
          ? /back|rear|environment/i
          : /front|user|face/i;
      const byLabel = videoInputs.find(
        (d) => d.deviceId !== oldDeviceId && labelMatcher.test(d.label || '')
      );
      const anyOther = videoInputs.find((d) => d.deviceId !== oldDeviceId);
      altDeviceId = (byLabel || anyOther)?.deviceId || null;
    }
  } catch {
    // Proceed with facingMode constraints
  }

  // IMPORTANT: Release current hardware camera lock BEFORE opening the other lens
  // (required by iOS Safari and many Android Chrome devices).
  try {
    session.localStream.removeTrack(oldTrack);
    oldTrack.stop();
  } catch {
    // Ignore stop errors
  }

  let nextTrack = null;
  try {
    // Prefer explicit opposite facingMode first, then alternate deviceId
    try {
      nextTrack = await openCameraTrack({ facingMode: nextFacing });
      // If browser silently gave us the exact same deviceId, try the alternate lens
      if (
        nextTrack &&
        altDeviceId &&
        nextTrack.getSettings?.()?.deviceId === oldDeviceId
      ) {
        nextTrack.stop();
        nextTrack = await openCameraTrack({ deviceId: altDeviceId });
      }
    } catch {
      if (altDeviceId) {
        nextTrack = await openCameraTrack({ deviceId: altDeviceId });
      } else {
        throw new Error('No alternate camera available');
      }
    }

    if (!nextTrack) {
      throw new Error('Could not acquire alternate camera');
    }
    if (session.closed) {
      nextTrack.stop();
      return { ok: false };
    }

    if (videoSender) {
      await videoSender.replaceTrack(nextTrack);
    } else {
      session.pc.addTrack(nextTrack, session.localStream);
      await createAndSendCallOffer(session.callId);
    }

    session.localStream.addTrack(nextTrack);
    session.cameraTrack = nextTrack;
    const reportedFacing = nextTrack.getSettings?.()?.facingMode;
    session.facingMode =
      reportedFacing === 'user' || reportedFacing === 'environment'
        ? reportedFacing
        : nextFacing;

    return { ok: true, facingMode: session.facingMode };
  } catch {
    // Recover previous camera so the user isn't left with a blank feed
    try {
      const recovered = await openCameraTrack({
        facingMode: prevFacing,
        deviceId: oldDeviceId,
      });
      if (recovered && !session.closed) {
        if (videoSender) {
          await videoSender.replaceTrack(recovered);
        }
        session.localStream.addTrack(recovered);
        session.cameraTrack = recovered;
      }
    } catch {
      // Recovery best-effort
    }
    return { ok: false, error: 'Could not switch camera on this device.' };
  }
}

export async function stopScreenShare() {
  const session = current;
  if (!session || !session.screenTrack) return false;

  const screenTrack = session.screenTrack;
  session.screenTrack = null;
  screenTrack.onended = null;
  try {
    screenTrack.stop();
  } catch {
    // Ignore
  }

  const videoSender = session.pc
    .getSenders()
    .find((s) => s.track === screenTrack || s.track?.kind === 'video');

  if (session.cameraTrack && videoSender) {
    await videoSender.replaceTrack(session.cameraTrack);
  } else if (videoSender) {
    await videoSender.replaceTrack(null);
  }

  session.onScreenShareEnded?.();
  return true;
}

export async function startScreenShare() {
  const session = current;
  if (!session || session.closed || !canShareScreen()) {
    return { ok: false, error: 'Screen sharing is not supported in this browser.' };
  }

  try {
    const displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false,
    });
    const screenTrack = displayStream.getVideoTracks()[0];
    if (!screenTrack) return { ok: false };
    if (session.closed) {
      screenTrack.stop();
      return { ok: false };
    }

    session.screenTrack = screenTrack;
    screenTrack.onended = () => {
      stopScreenShare();
    };

    const videoSender = session.pc
      .getSenders()
      .find((s) => s.track?.kind === 'video');
    if (videoSender) {
      await videoSender.replaceTrack(screenTrack);
    } else {
      session.pc.addTrack(screenTrack, session.localStream || displayStream);
      await createAndSendCallOffer(session.callId);
    }
    return { ok: true, screenStream: displayStream };
  } catch (err) {
    const name = err?.name || '';
    if (name === 'NotSupportedError' || name === 'TypeError') {
      return {
        ok: false,
        error: 'Screen sharing is not supported on this device or browser.',
      };
    }
    // User cancelled picker or denied permission
    return { ok: false };
  }
}

