/**
 * Zero-asset Web Audio API synthesizer for Hong Kong Walking Simulator.
 * Gracefully no-ops if AudioContext is missing, blocked, or suspended.
 */

export function createAudioManager() {
  let ctx = null;
  let muted = false;
  let lastStepAt = 0;

  function getContext() {
    if (muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (ctx && ctx.state === 'suspended') {
      try {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore autoplay restriction failures
      }
    }
    return ctx;
  }

  function playTone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    duration = 0.12,
    gain = 0.08,
    delay = 0,
  }) {
    const audioCtx = getContext();
    if (!audioCtx || audioCtx.state === 'closed') return;

    try {
      const now = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const amp = audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }

      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(gain, now + Math.min(0.015, duration * 0.25));
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(amp);
      amp.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Never throw in restricted environments
    }
  }

  function playStep() {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - lastStepAt < 220) return;
    lastStepAt = nowMs;

    playTone({
      freq: 170,
      endFreq: 95,
      type: 'triangle',
      duration: 0.045,
      gain: 0.03,
    });
  }

  function playWarning() {
    playTone({ freq: 740, endFreq: 660, type: 'square', duration: 0.09, gain: 0.045, delay: 0 });
    playTone({ freq: 740, endFreq: 620, type: 'square', duration: 0.11, gain: 0.045, delay: 0.11 });
  }

  function playBump() {
    playTone({ freq: 150, endFreq: 52, type: 'sawtooth', duration: 0.16, gain: 0.09, delay: 0 });
    playTone({ freq: 95, endFreq: 45, type: 'triangle', duration: 0.18, gain: 0.08, delay: 0.02 });
  }

  function playSuccess() {
    // Crisp MTR-inspired ascending 3-note chime
    playTone({ freq: 523.25, type: 'sine', duration: 0.13, gain: 0.065, delay: 0 });
    playTone({ freq: 659.25, type: 'sine', duration: 0.13, gain: 0.065, delay: 0.09 });
    playTone({ freq: 783.99, type: 'triangle', duration: 0.24, gain: 0.075, delay: 0.18 });
  }

  function playAdChime() {
    // Cheerful rewarded jingle
    playTone({ freq: 587.33, type: 'triangle', duration: 0.11, gain: 0.06, delay: 0 });
    playTone({ freq: 783.99, type: 'triangle', duration: 0.11, gain: 0.06, delay: 0.09 });
    playTone({ freq: 987.77, type: 'sine', duration: 0.14, gain: 0.065, delay: 0.18 });
    playTone({ freq: 1174.66, type: 'sine', duration: 0.28, gain: 0.075, delay: 0.28 });
  }

  function setMuted(value) {
    muted = Boolean(value);
  }

  function isMuted() {
    return muted;
  }

  return {
    playStep,
    playWarning,
    playBump,
    playSuccess,
    playAdChime,
    setMuted,
    isMuted,
  };
}
