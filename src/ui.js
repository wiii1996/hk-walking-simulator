import { generateShareCardCanvas, buildShareCaption, canvasToBlob } from './share_card.js';

export function createUI({ engine, adSim, audioManager, evaluateVerdict }) {
  const appEl = document.getElementById('app');

  // HUD
  const hudStageEl = document.getElementById('hud-stage');
  const hudHpFillEl = document.getElementById('hud-hp-fill');
  const hudHpValueEl = document.getElementById('hud-hp-value');
  const hudScoreStrongEl = document.querySelector('#hud-score strong');
  const muteBtn = document.getElementById('btn-mute');
  const toggleAdsBtn = document.getElementById('btn-toggle-ads');

  // Overlays
  const startOverlay = document.getElementById('overlay-start');
  const startBtn = document.getElementById('btn-start');

  const stageClearOverlay = document.getElementById('overlay-stage-clear');
  const stageClearGradeEl = document.getElementById('stage-clear-grade');
  const stageClearTitleEl = document.getElementById('stage-clear-title');
  const stageClearCommentEl = document.getElementById('stage-clear-comment');
  const nextStageBtn = document.getElementById('btn-next-stage');

  const reviveOverlay = document.getElementById('overlay-revive');
  const reviveReasonEl = document.getElementById('revive-reason');
  const watchReviveBtn = document.getElementById('btn-watch-revive');
  const skipReviveBtn = document.getElementById('btn-skip-revive');

  const resultOverlay = document.getElementById('overlay-result');
  const verdictTitleEl = document.getElementById('verdict-title');
  const verdictSubtitleEl = document.getElementById('verdict-subtitle');
  const resultScoreEl = document.getElementById('result-score');
  const washBadgeEl = document.getElementById('wash-badge');
  const washSecretEl = document.getElementById('wash-secret-comment');
  const resultAxesEl = document.getElementById('result-axes');
  const resultStagesEl = document.getElementById('result-stages');
  const resultInfractionsEl = document.getElementById('result-infractions');
  const shareCardBtn = document.getElementById('btn-share-card');
  const adWashBtn = document.getElementById('btn-ad-wash');
  const replayBtn = document.getElementById('btn-replay');

  // Lightbox Modal
  const lightboxModalEl = document.getElementById('modal-lightbox');
  const lightboxBrandEl = document.getElementById('lightbox-brand');
  const lightboxHeadlineEl = document.getElementById('lightbox-headline');
  const lightboxBodyEl = document.getElementById('lightbox-body');
  const lightboxSponsorNoteEl = document.getElementById('lightbox-sponsor-note');
  const lightboxCloseBtn = document.getElementById('btn-lightbox-close');

  // Share Card Modal
  const shareModalEl = document.getElementById('modal-share');
  const sharePreviewImg = document.getElementById('share-card-preview');
  const shareFeedbackEl = document.getElementById('share-feedback');
  const shareNativeBtn = document.getElementById('btn-share-native');
  const copyCaptionBtn = document.getElementById('btn-copy-caption');
  const shareCloseBtn = document.getElementById('btn-share-close');

  // Drawer
  const adsDrawerEl = document.getElementById('drawer-ads');
  const closeDrawerBtn = document.getElementById('btn-close-drawer');
  const metricRewardedEl = document.getElementById('metric-rewarded');
  const metricInterstitialEl = document.getElementById('metric-interstitial');
  const metricLightboxEl = document.getElementById('metric-lightbox');
  const metricRevenueEl = document.getElementById('metric-revenue');
  const metricCooldownEl = document.getElementById('metric-cooldown');
  const metricLastLineEl = document.getElementById('metric-last-line');
  const estDauInput = document.getElementById('est-dau');
  const estAdsInput = document.getElementById('est-ads-per-user');
  const estEcpmInput = document.getElementById('est-ecpm');
  const estOutputEl = document.getElementById('est-output');

  // D-Pad
  const dpadUpBtn = document.getElementById('dpad-up');
  const dpadDownBtn = document.getElementById('dpad-down');
  const dpadLeftBtn = document.getElementById('dpad-left');
  const dpadRightBtn = document.getElementById('dpad-right');
  const stopBtn = document.getElementById('btn-stop');

  let baseResultScore = 100;
  let washApplied = false;
  let lastRunResult = null;
  let lastVerdict = null;
  let lastShareCanvas = null;
  let tapReleaseTimer = null;
  let cooldownTicker = null;

  function setVisible(el, visible) {
    if (!el) return;
    el.classList.toggle('hidden', !visible);
    el.setAttribute('aria-hidden', visible ? 'false' : 'true');
  }

  function syncOverlayForState(state) {
    if (appEl) {
      appEl.dataset.state = state;
    }
    setVisible(startOverlay, state === 'idle');
    setVisible(stageClearOverlay, state === 'stage_clear');
    setVisible(reviveOverlay, state === 'revive_prompt');
    setVisible(resultOverlay, state === 'finished');
  }

  function updateHud(snap) {
    if (!snap) return;

    if (hudStageEl) {
      if (snap.state === 'idle') {
        hudStageEl.textContent = '準備出街行路';
      } else {
        const idx = (snap.stageIndex ?? 0) + 1;
        const total = snap.totalStages ?? 4;
        hudStageEl.textContent = `第 ${idx}/${total} 關：${snap.stageTitle || ''}`;
      }
    }

    const hp = Math.max(0, Math.min(100, Math.round(snap.hp ?? 100)));
    if (hudHpValueEl) {
      hudHpValueEl.textContent = String(hp);
    }
    if (hudHpFillEl) {
      hudHpFillEl.style.width = `${hp}%`;
      hudHpFillEl.classList.toggle('hp-low', hp <= 30);
      hudHpFillEl.classList.toggle('hp-mid', hp > 30 && hp <= 60);
    }

    if (hudScoreStrongEl) {
      hudScoreStrongEl.textContent = String(Math.max(0, Math.min(100, Math.round(snap.score ?? 100))));
    }
  }

  function showStageClear(info = {}) {
    const stageNum = (info.stageIndex ?? 0) + 1;
    const score = Math.round(info.stageScore ?? 100);
    const grade = info.grade || (score >= 95 ? 'S' : score >= 80 ? 'A' : score >= 60 ? 'B' : score >= 35 ? 'C' : 'F');

    if (stageClearGradeEl) stageClearGradeEl.textContent = grade;
    if (stageClearTitleEl) stageClearTitleEl.textContent = `第 ${stageNum} 關完成：${info.stageTitle || info.title || ''}`;
    if (stageClearCommentEl) {
      stageClearCommentEl.textContent = info.comment || (score >= 90 ? '行路夠晒醒目，繼續保持！' : '仲有少少論盡，下一關睇路呀！');
    }
    syncOverlayForState('stage_clear');
  }

  function showRevivePrompt(snap = {}) {
    const infCount = Array.isArray(snap.infractions) ? snap.infractions.length : 0;
    if (reviveReasonEl) {
      reviveReasonEl.textContent =
        infCount > 0
          ? `你已經累積 ${infCount} 次行路黑歷史，路人耐性徹底歸零！睇 3 秒廣告可回 +50 HP 續命，或者厚面皮繼續硬行。`
          : '路人耐性徹底歸零！睇 3 秒廣告可回 +50 HP 續命，或者厚面皮繼續硬行。';
    }
    syncOverlayForState('revive_prompt');
  }

  function renderResultCard(runResult = {}) {
    const verdict = evaluateVerdict(runResult);
    lastRunResult = runResult;
    lastVerdict = verdict;
    baseResultScore = Math.max(0, Math.min(100, Math.round(verdict.score ?? runResult.score ?? 0)));
    washApplied = false;

    if (verdictTitleEl) verdictTitleEl.textContent = verdict.title || '「行路行得強差人意」';
    if (verdictSubtitleEl) verdictSubtitleEl.textContent = verdict.subtitle || '';
    if (resultScoreEl) resultScoreEl.textContent = `${baseResultScore} / 100`;

    setVisible(washBadgeEl, false);
    setVisible(washSecretEl, false);
    if (adWashBtn) {
      adWashBtn.disabled = false;
      adWashBtn.textContent = '📺 睇廣告「公關洗底」';
    }

    // 4-axis breakdown
    if (resultAxesEl) {
      resultAxesEl.replaceChildren();
      const axesList = Array.isArray(verdict.axes)
        ? verdict.axes
        : Object.entries(verdict.axes || {}).map(([label, value]) => ({ label, value }));

      for (const axis of axesList) {
        const val = Math.max(0, Math.min(100, Math.round(axis.value ?? 0)));
        const row = document.createElement('div');
        row.className = 'axis-row';

        const labelEl = document.createElement('span');
        labelEl.textContent = axis.label;

        const trackEl = document.createElement('div');
        trackEl.className = 'axis-bar-track';
        const fillEl = document.createElement('div');
        fillEl.className = 'axis-bar-fill';
        fillEl.style.width = `${val}%`;
        trackEl.appendChild(fillEl);

        const valEl = document.createElement('span');
        valEl.className = 'axis-val';
        valEl.textContent = String(val);

        row.append(labelEl, trackEl, valEl);
        resultAxesEl.appendChild(row);
      }
    }

    // Per-stage summary
    if (resultStagesEl) {
      resultStagesEl.replaceChildren();
      const grades = Array.isArray(verdict.stageGrades) ? verdict.stageGrades : [];
      for (let i = 0; i < grades.length; i++) {
        const sg = grades[i];
        const li = document.createElement('li');
        li.className = 'stage-summary-item';

        const textWrap = document.createElement('span');
        textWrap.textContent = `${i + 1}. ${sg.title}（${sg.score}分）— ${sg.comment}`;

        const gradePill = document.createElement('span');
        gradePill.className = 'stage-grade-pill';
        gradePill.textContent = sg.grade;

        li.append(textWrap, gradePill);
        resultStagesEl.appendChild(li);
      }
    }

    // Original infractions (never hidden after ad wash)
    if (resultInfractionsEl) {
      resultInfractionsEl.replaceChildren();
      const infractions = Array.isArray(runResult.infractions) ? runResult.infractions : [];
      if (infractions.length === 0) {
        const cleanTag = document.createElement('span');
        cleanTag.className = 'infraction-tag infraction-clean';
        cleanTag.textContent = '✨ 全場零犯規・街坊一致好評';
        resultInfractionsEl.appendChild(cleanTag);
      } else {
        const counts = new Map();
        for (const item of infractions) {
          const msg = typeof item === 'string' ? item : item.message || item.tag || '行路違規';
          counts.set(msg, (counts.get(msg) || 0) + 1);
        }
        for (const [msg, count] of counts.entries()) {
          const tag = document.createElement('span');
          tag.className = 'infraction-tag';
          tag.textContent = count > 1 ? `${msg} ×${count}` : msg;
          resultInfractionsEl.appendChild(tag);
        }
      }
    }

    syncOverlayForState('finished');
  }

  function applyPrWashReward() {
    if (washApplied) return;
    washApplied = true;
    const boosted = Math.min(100, baseResultScore + 15);
    if (resultScoreEl) {
      resultScoreEl.textContent = `${boosted} / 100（原分 ${baseResultScore}）`;
    }
    if (washBadgeEl) {
      washBadgeEl.textContent = '公關洗底獎勵 (+15 表面分)';
      setVisible(washBadgeEl, true);
    }
    if (washSecretEl) {
      washSecretEl.textContent =
        baseResultScore >= 90
          ? '街坊秘密評語：本身已經夠模範仲要睇廣告刷口碑，呢啲叫香港式完美主義！'
          : '街坊秘密評語：「雖然表面加咗 15 分公關分，但頭先地鐵閘口同大馬路啲閉路電視仲留底㗎。」';
      setVisible(washSecretEl, true);
    }
    if (adWashBtn) {
      adWashBtn.disabled = true;
      adWashBtn.textContent = '✅ 已完成公關洗底';
    }
  }

  function openLightboxModal(box) {
    if (!box) return;
    if (lightboxBrandEl) lightboxBrandEl.textContent = box.brand || '站內贊助商';
    if (lightboxHeadlineEl) lightboxHeadlineEl.textContent = box.headline || '';
    if (lightboxBodyEl) lightboxBodyEl.textContent = box.body || '';
    if (lightboxSponsorNoteEl) {
      lightboxSponsorNoteEl.textContent = box.sponsorTag || '站內燈箱位・Native CPC 示範';
    }
    adSim.recordLightboxClick?.(box.id);
    setVisible(lightboxModalEl, true);
  }

  function closeLightboxModal() {
    setVisible(lightboxModalEl, false);
    engine.resume();
  }

  function openShareModal() {
    const verdict = lastVerdict || evaluateVerdict(lastRunResult || {});
    const runResult = lastRunResult || {};
    const displayScore = washApplied ? Math.min(100, baseResultScore + 15) : baseResultScore;
    lastShareCanvas = generateShareCardCanvas({
      verdict,
      runResult,
      displayScore,
      baseScore: baseResultScore,
      washApplied,
    });
    if (sharePreviewImg && lastShareCanvas) {
      sharePreviewImg.src = lastShareCanvas.toDataURL('image/png');
    }
    if (shareFeedbackEl) shareFeedbackEl.textContent = '';
    setVisible(shareModalEl, true);
  }

  async function handleNativeShareOrDownload() {
    if (!lastShareCanvas) return;
    const verdict = lastVerdict || {};
    const displayScore = washApplied ? Math.min(100, baseResultScore + 15) : baseResultScore;
    const caption = buildShareCaption(verdict, { displayScore, washApplied });
    const blob = await canvasToBlob(lastShareCanvas);
    if (!blob) {
      if (shareFeedbackEl) shareFeedbackEl.textContent = '圖片生成失敗，請長按預覽圖儲存。';
      return;
    }
    const file = new File([blob], 'hk-walking-scorecard.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] }) && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          files: [file],
          title: '香港行路模擬器戰績卡',
          text: caption,
        });
        if (shareFeedbackEl) shareFeedbackEl.textContent = '✅ 已開啟系統分享面板！';
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    // Desktop / fallback download
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'hk-walking-scorecard.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (shareFeedbackEl) shareFeedbackEl.textContent = '✅ 已下載 PNG 戰績卡！';
  }

  async function handleCopyCaption() {
    const verdict = lastVerdict || {};
    const displayScore = washApplied ? Math.min(100, baseResultScore + 15) : baseResultScore;
    const caption = buildShareCaption(verdict, { displayScore, washApplied });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(caption);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      if (shareFeedbackEl) shareFeedbackEl.textContent = '✅ 已複製 Threads / IG 文案！';
    } catch {
      const ta = document.createElement('textarea');
      ta.value = caption;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        if (shareFeedbackEl) shareFeedbackEl.textContent = '✅ 已複製 Threads / IG 文案！';
      } catch {
        if (shareFeedbackEl) shareFeedbackEl.textContent = '無法自動複製，請手動截圖分享。';
      }
      ta.remove();
    }
  }

  function renderAdMetrics(metrics = adSim.getMetrics()) {
    if (metricRewardedEl) metricRewardedEl.textContent = String(metrics.rewardedCount ?? 0);
    if (metricInterstitialEl) metricInterstitialEl.textContent = String(metrics.interstitialCount ?? 0);
    if (metricLightboxEl) metricLightboxEl.textContent = String(metrics.lightboxCount ?? 0);
    if (metricRevenueEl) metricRevenueEl.textContent = `$${(metrics.estimatedRevenueUsd ?? 0).toFixed(3)}`;
    if (metricCooldownEl) {
      const sec = Math.ceil((metrics.cooldownRemainingMs ?? 0) / 1000);
      metricCooldownEl.textContent = sec > 0 ? `${sec}s` : '就緒';
    }
    if (metricLastLineEl) {
      metricLastLineEl.textContent = `最近觸發：${metrics.lastPlacement || 'none'}（${metrics.lastStatus || 'ready'}）`;
    }
  }

  function updateRevenueEstimate() {
    if (!estOutputEl) return;
    const dau = Math.max(0, Number(estDauInput?.value) || 0);
    const adsPerUser = Math.max(0, Number(estAdsInput?.value) || 0);
    const ecpm = Math.max(0, Number(estEcpmInput?.value) || 0);

    const dailyUsd = ((dau * adsPerUser) / 1000) * ecpm;
    const monthlyHkd = Math.round(dailyUsd * 30 * 7.8);
    estOutputEl.textContent = `估算每日約 $${dailyUsd.toFixed(2)} USD（每月約 HK$${monthlyHkd.toLocaleString('en-US')}｜靜態託管成本 $0）`;
  }

  function toggleAdsDrawer(forceOpen) {
    if (!adsDrawerEl) return;
    const isHidden = adsDrawerEl.classList.contains('hidden');
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : isHidden;

    setVisible(adsDrawerEl, shouldOpen);
    if (toggleAdsBtn) {
      toggleAdsBtn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    }

    if (shouldOpen) {
      renderAdMetrics();
      updateRevenueEstimate();
      if (!cooldownTicker) {
        cooldownTicker = setInterval(() => {
          if (!adsDrawerEl.classList.contains('hidden')) {
            renderAdMetrics();
          }
        }, 500);
      }
    } else if (cooldownTicker) {
      clearInterval(cooldownTicker);
      cooldownTicker = null;
    }
  }

  function clearTapTimer() {
    if (tapReleaseTimer) {
      clearTimeout(tapReleaseTimer);
      tapReleaseTimer = null;
    }
  }

  function bindDpadButton(btn, dx, dy) {
    if (!btn) return;
    let pressedAt = 0;

    const activate = (e) => {
      e.preventDefault();
      clearTapTimer();
      pressedAt = performance.now();
      btn.classList.add('is-active');
      engine.setVirtualInput(dx, dy);
    };

    const release = () => {
      btn.classList.remove('is-active');
      const heldMs = performance.now() - pressedAt;
      if (heldMs < 120) {
        // Ensure quick click/tap still registers movement across animation frames
        clearTapTimer();
        tapReleaseTimer = setTimeout(() => {
          tapReleaseTimer = null;
          engine.setVirtualInput(0, 0);
        }, Math.max(40, 140 - heldMs));
      } else {
        clearTapTimer();
        engine.setVirtualInput(0, 0);
      }
    };

    btn.addEventListener('pointerdown', activate);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', () => {
      btn.classList.remove('is-active');
      clearTapTimer();
      engine.setVirtualInput(0, 0);
    });
    btn.addEventListener('mouseleave', () => {
      if (btn.classList.contains('is-active')) {
        release();
      }
    });
  }

  // Wire buttons
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      engine.startRun();
    });
  }

  if (nextStageBtn) {
    nextStageBtn.addEventListener('click', () => {
      engine.advanceStageNow();
    });
  }

  if (watchReviveBtn) {
    watchReviveBtn.addEventListener('click', () => {
      adSim.requestRewardedAd({
        placementName: 'revive_hp',
        onRewarded: () => {
          audioManager?.playAdChime?.();
          engine.reviveWithAdReward();
        },
        onDismissed: () => {
          // Stay on revive_prompt so user can retry or skip
        },
      });
    });
  }

  if (skipReviveBtn) {
    skipReviveBtn.addEventListener('click', () => {
      engine.skipReviveAndContinue();
    });
  }

  if (adWashBtn) {
    adWashBtn.addEventListener('click', () => {
      adSim.requestRewardedAd({
        placementName: 'result_pr_wash',
        onRewarded: () => {
          audioManager?.playAdChime?.();
          applyPrWashReward();
        },
      });
    });
  }

  if (shareCardBtn) {
    shareCardBtn.addEventListener('click', openShareModal);
  }

  if (lightboxCloseBtn) {
    lightboxCloseBtn.addEventListener('click', closeLightboxModal);
  }

  if (shareCloseBtn) {
    shareCloseBtn.addEventListener('click', () => setVisible(shareModalEl, false));
  }

  if (shareNativeBtn) {
    shareNativeBtn.addEventListener('click', () => {
      void handleNativeShareOrDownload();
    });
  }

  if (copyCaptionBtn) {
    copyCaptionBtn.addEventListener('click', () => {
      void handleCopyCaption();
    });
  }

  if (replayBtn) {
    replayBtn.addEventListener('click', () => {
      adSim.requestInterstitialAd({
        placementName: 'replay_interstitial',
        onDone: () => {
          engine.startRun();
        },
      });
    });
  }

  if (muteBtn && audioManager) {
    muteBtn.addEventListener('click', () => {
      const nextMuted = !audioManager.isMuted();
      audioManager.setMuted(nextMuted);
      muteBtn.setAttribute('aria-pressed', nextMuted ? 'true' : 'false');
      muteBtn.textContent = nextMuted ? '🔇 靜音' : '🔊 聲';
    });
  }

  if (toggleAdsBtn) {
    toggleAdsBtn.addEventListener('click', () => toggleAdsDrawer());
  }

  if (closeDrawerBtn) {
    closeDrawerBtn.addEventListener('click', () => toggleAdsDrawer(false));
  }

  for (const inputEl of [estDauInput, estAdsInput, estEcpmInput]) {
    inputEl?.addEventListener('input', updateRevenueEstimate);
  }

  // Bind D-pad
  bindDpadButton(dpadUpBtn, 0, -1);
  bindDpadButton(dpadDownBtn, 0, 1);
  bindDpadButton(dpadLeftBtn, -1, 0);
  bindDpadButton(dpadRightBtn, 1, 0);

  if (stopBtn) {
    const stopNow = (e) => {
      e.preventDefault();
      clearTapTimer();
      for (const b of [dpadUpBtn, dpadDownBtn, dpadLeftBtn, dpadRightBtn]) {
        b?.classList.remove('is-active');
      }
      engine.setVirtualInput(0, 0);
    };
    stopBtn.addEventListener('pointerdown', stopNow);
    stopBtn.addEventListener('click', stopNow);
  }

  window.addEventListener('blur', () => {
    clearTapTimer();
    for (const b of [dpadUpBtn, dpadDownBtn, dpadLeftBtn, dpadRightBtn]) {
      b?.classList.remove('is-active');
    }
    engine.setVirtualInput(0, 0);
  });

  // Initial UI render
  renderAdMetrics();
  updateRevenueEstimate();
  syncOverlayForState('idle');

  return {
    syncOverlayForState,
    updateHud,
    showStageClear,
    showRevivePrompt,
    renderResultCard,
    renderAdMetrics,
    openLightboxModal,
  };
}
