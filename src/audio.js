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

  function playOctopusBeep() {
    // Crisp iconic HK Octopus card reader "doot!"
    playTone({ freq: 2040, type: 'sine', duration: 0.095, gain: 0.075, delay: 0 });
    playTone({ freq: 4080, type: 'sine', duration: 0.045, gain: 0.02, delay: 0 });
  }

  function playDoorBeep() {
    // Iconic HK MTR closing-door warning: 3 rapid crisp pulses
    for (let i = 0; i < 3; i++) {
      const delay = i * 0.11;
      playTone({ freq: 1480, type: 'triangle', duration: 0.075, gain: 0.06, delay });
      playTone({ freq: 2960, type: 'sine', duration: 0.065, gain: 0.018, delay });
    }
  }

  function playLightboxPop() {
    playTone({ freq: 620, endFreq: 960, type: 'sine', duration: 0.065, gain: 0.05, delay: 0 });
  }

  function playSuccess() {
    // Warm 4-note MTR interchange chime (C5 -> E5 -> G5 -> C6)
    playTone({ freq: 523.25, type: 'sine', duration: 0.13, gain: 0.065, delay: 0 });
    playTone({ freq: 659.25, type: 'sine', duration: 0.13, gain: 0.065, delay: 0.085 });
    playTone({ freq: 783.99, type: 'triangle', duration: 0.15, gain: 0.07, delay: 0.17 });
    playTone({ freq: 1046.5, type: 'sine', duration: 0.28, gain: 0.08, delay: 0.255 });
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
    playOctopusBeep,
    playDoorBeep,
    playLightboxPop,
    playSuccess,
    playAdChime,
    setMuted,
    isMuted,
  };
}
