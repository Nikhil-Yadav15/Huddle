/**
 * Subtle synthesized notification sounds via Web Audio API (no external audio assets).
 */

let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, frequency, startOffset, duration, volume = 0.04) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + startOffset);

  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playMessageSound() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 587.33, 0, 0.14, 0.035); // D5
    playTone(ctx, 880, 0.09, 0.18, 0.03); // A5
  } catch {
    // Ignore audio errors when autoplay is blocked
  }
}

export function playSubtlePop() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 523.25, 0, 0.09, 0.022); // C5
  } catch {
    // Ignore audio errors
  }
}

let ringInterval = null;

export function stopAllRings() {
  if (ringInterval) {
    clearInterval(ringInterval);
    ringInterval = null;
  }
}

export function startIncomingRing() {
  stopAllRings();
  const chime = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      playTone(ctx, 523.25, 0, 0.18, 0.045); // C5
      playTone(ctx, 659.25, 0.16, 0.22, 0.045); // E5
      playTone(ctx, 783.99, 0.34, 0.28, 0.04); // G5
    } catch {
      // Ignore autoplay blocks
    }
  };
  chime();
  ringInterval = setInterval(chime, 2400);
}

export function startOutgoingRing() {
  stopAllRings();
  const chime = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      playTone(ctx, 440, 0, 0.45, 0.025); // Soft A4 ringback
      playTone(ctx, 480, 0, 0.45, 0.02);
    } catch {
      // Ignore autoplay blocks
    }
  };
  chime();
  ringInterval = setInterval(chime, 2800);
}

export function playCallEndSound() {
  stopAllRings();
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 440, 0, 0.14, 0.03);
    playTone(ctx, 329.63, 0.12, 0.2, 0.028);
  } catch {
    // Ignore
  }
}

