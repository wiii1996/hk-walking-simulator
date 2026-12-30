const REWARDED_DURATION_MS = 3000;
const INTERSTITIAL_DURATION_MS = 2000;
const INTERSTITIAL_COOLDOWN_MS = 30000;
const REWARDED_REVENUE_USD = 0.018;
const INTERSTITIAL_REVENUE_USD = 0.006;
const LIGHTBOX_CPC_USD = 0.025;

export function createAdSimulator({ onPause, onResume, onMetricUpdate } = {}) {
  const modalEl = document.getElementById('modal-ad');
  const statusEl = document.getElementById('ad-status');
  const countdownEl = document.getElementById('ad-countdown');
  const noteEl = document.getElementById('ad-warning-note');
  const progressEl = document.getElementById('ad-progress-bar');
  const closeBtn = document.getElementById('btn-ad-close');

  const state = {
    rewardedCount: 0,
    interstitialCount: 0,
    lightboxCount: 0,
    estimatedRevenueUsd: 0,
    lastPlacement: 'none',
    lastStatus: 'ready',
    lastInterstitialAt: 0,
  };

  let activeSession = null;

  function getCooldownRemainingMs() {
    if (!state.lastInterstitialAt) return 0;
    const elapsed = Date.now() - state.lastInterstitialAt;
    return Math.max(0, INTERSTITIAL_COOLDOWN_MS - elapsed);
  }

  function getMetrics() {
    return {
      rewardedCount: state.rewardedCount,
      interstitialCount: state.interstitialCount,
      lightboxCount: state.lightboxCount,
      estimatedRevenueUsd: Number(state.estimatedRevenueUsd.toFixed(4)),
      lastPlacement: state.lastPlacement,
      lastStatus: state.lastStatus,
      cooldownRemainingMs: getCooldownRemainingMs(),
    };
  }

  function notifyMetrics() {
    onMetricUpdate?.(getMetrics());
  }

  function hideModal() {
    if (modalEl) {
      modalEl.classList.add('hidden');
      modalEl.setAttribute('aria-hidden', 'true');
    }
    if (progressEl) {
      progressEl.style.width = '0%';
    }
  }

  function showModal({ title, note, durationMs }) {
    if (statusEl) statusEl.textContent = title;
    if (noteEl) noteEl.textContent = note;
    if (countdownEl) countdownEl.textContent = `${Math.ceil(durationMs / 1000)}s`;
    if (progressEl) progressEl.style.width = '0%';
    if (modalEl) {
      modalEl.classList.remove('hidden');
      modalEl.setAttribute('aria-hidden', 'false');
    }
  }

  function cleanupSession() {
    if (!activeSession) return;
    clearInterval(activeSession.intervalId);
    clearTimeout(activeSession.timeoutId);
    activeSession = null;
  }

  function finishSession(callback, payload) {
    cleanupSession();
    hideModal();
    try {
      onResume?.();
    } finally {
      notifyMetrics();
      callback?.(payload);
    }
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      if (!activeSession) return;
      const session = activeSession;
      if (session.type === 'rewarded') {
        state.lastStatus = 'dismissed';
        finishSession(session.onDismissed, { status: 'dismissed' });
      } else {
        state.lastStatus = 'shown';
        finishSession(session.onDone, { status: 'shown' });
      }
    });
  }

  function runTimedModal({ type, placementName, durationMs, title, note, onComplete, onEarlyClose }) {
    if (activeSession) {
      // Prevent overlapping ad modals
      cleanupSession();
    }

    state.lastPlacement = placementName || 'unknown';
    state.lastStatus = 'playing';
    notifyMetrics();
    onPause?.();

    const startedAt = Date.now();
    showModal({ title, note, durationMs });

    const session = {
      type,
      onDismissed: onEarlyClose,
      onDone: onComplete,
      intervalId: null,
      timeoutId: null,
    };

    session.intervalId = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const remainingMs = Math.max(0, durationMs - elapsed);
      const remainingSec = Math.ceil(remainingMs / 1000);
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      if (countdownEl) countdownEl.textContent = `${remainingSec}s`;
      if (progressEl) progressEl.style.width = `${pct}%`;
    }, 100);

    session.timeoutId = setTimeout(() => {
      if (countdownEl) countdownEl.textContent = '0s';
      if (progressEl) progressEl.style.width = '100%';
      onComplete?.();
    }, durationMs);

    activeSession = session;
  }

  function requestRewardedAd({ placementName = 'rewarded_slot', onRewarded, onDismissed } = {}) {
    runTimedModal({
      type: 'rewarded',
      placementName,
      durationMs: REWARDED_DURATION_MS,
      title: '模擬廣告播放中 — Google H5 Rewarded Ad',
      note: '睇完 3 秒倒數先至會攞到獎勵，提早關閉會當作放棄。',
      onEarlyClose: onDismissed,
      onComplete: () => {
        state.rewardedCount += 1;
        state.estimatedRevenueUsd += REWARDED_REVENUE_USD;
        state.lastStatus = 'rewarded';
        finishSession(onRewarded, { status: 'rewarded', revenueUsd: REWARDED_REVENUE_USD });
      },
    });
  }

  function requestInterstitialAd({ placementName = 'interstitial_slot', onDone } = {}) {
    state.lastPlacement = placementName || 'interstitial_slot';
    const remainingMs = getCooldownRemainingMs();

    if (remainingMs > 0) {
      state.lastStatus = 'frequencyCapped';
      notifyMetrics();
      const result = { status: 'frequencyCapped', cooldownRemainingMs: remainingMs };
      onDone?.(result);
      return result;
    }

    state.lastInterstitialAt = Date.now();
    state.interstitialCount += 1;
    state.estimatedRevenueUsd += INTERSTITIAL_REVENUE_USD;

    runTimedModal({
      type: 'interstitial',
      placementName,
      durationMs: INTERSTITIAL_DURATION_MS,
      title: '模擬過場廣告 — Google H5 / Poki Interstitial',
      note: '設有 30 秒頻率上限保護（data-ad-frequency-hint="30s"），可隨時關閉。',
      onComplete: () => {
        state.lastStatus = 'shown';
        finishSession(onDone, { status: 'shown', revenueUsd: INTERSTITIAL_REVENUE_USD });
      },
    });

    return { status: 'shown' };
  }

  function recordLightboxClick(lightboxId) {
    state.lightboxCount += 1;
    state.estimatedRevenueUsd += LIGHTBOX_CPC_USD;
    state.lastPlacement = `lightbox_${lightboxId || 'wall'}`;
    state.lastStatus = 'native_click';
    notifyMetrics();
    return getMetrics();
  }

  return {
    requestRewardedAd,
    requestInterstitialAd,
    recordLightboxClick,
    getMetrics,
  };
}
