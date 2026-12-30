/**
 * Core Game Engine & State Machine for 《香港行路模擬器》.
 */
import { ARENA, SCENARIOS, evaluateVerdict } from './scenarios.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function createGameEngine(canvas, callbacks = {}, options = {}) {
  const ctx = canvas ? canvas.getContext('2d') : null;
  const audioManager = options.audioManager || null;

  const cb = {
    onStateChange: typeof callbacks.onStateChange === 'function' ? callbacks.onStateChange : () => {},
    onHudUpdate: typeof callbacks.onHudUpdate === 'function' ? callbacks.onHudUpdate : () => {},
    onStageClear: typeof callbacks.onStageClear === 'function' ? callbacks.onStageClear : () => {},
    onRevivePrompt: typeof callbacks.onRevivePrompt === 'function' ? callbacks.onRevivePrompt : () => {},
    onFinish: typeof callbacks.onFinish === 'function' ? callbacks.onFinish : () => {},
    onLightboxClick: typeof callbacks.onLightboxClick === 'function' ? callbacks.onLightboxClick : () => {},
  };

  let state = 'idle'; // 'idle' | 'playing' | 'stage_clear' | 'revive_prompt' | 'finished'
  let paused = false;
  let stageIndex = 0;
  let hp = 100;
  let score = 100;
  let reviveUsed = false;
  let reviveUsedOnStage = false;
  let shamelessContinue = false;
  let infractions = [];
  let stageResults = [];
  let lastStageDetails = {};
  let callouts = [];

  let player = {
    x: SCENARIOS[0].spawn.x,
    y: SCENARIOS[0].spawn.y,
    vx: 0,
    vy: 0,
    invulnTimer: 0,
    hurtFlash: 0,
  };

  let runtime = SCENARIOS[0].createRuntime();
  let simTime = 0;
  let lastFrameAt = 0;
  let rafId = null;
  let stageClearTimer = null;
  let destroyed = false;

  // Three strictly isolated input channels
  const keysDown = new Set();
  const keyboardInput = { x: 0, y: 0 };
  const pointerInput = { x: 0, y: 0 };
  const virtualInput = { x: 0, y: 0 };
  let activePointerId = null;
  let lastPointerLogical = null;
  let pendingLightbox = null;

  function findLightboxAt(lx, ly) {
    const scenario = SCENARIOS[stageIndex];
    const boxes = Array.isArray(scenario?.lightboxes) ? scenario.lightboxes : [];
    for (const box of boxes) {
      if (lx >= box.x && lx <= box.x + box.w && ly >= box.y && ly <= box.y + box.h) {
        return box;
      }
    }
    return null;
  }

  function playSound(kind) {
    if (!audioManager) return;
    try {
      if (kind === 'step') audioManager.playStep();
      else if (kind === 'warning') audioManager.playWarning();
      else if (kind === 'bump') audioManager.playBump();
      else if (kind === 'octopus') audioManager.playOctopusBeep?.();
      else if (kind === 'door') audioManager.playDoorBeep?.();
      else if (kind === 'lightbox') audioManager.playLightboxPop?.();
      else if (kind === 'success') audioManager.playSuccess();
      else if (kind === 'ad') audioManager.playAdChime();
    } catch {
      // Never allow audio issues to crash simulation
    }
  }

  function getSnapshot() {
    const scenario = SCENARIOS[stageIndex] || SCENARIOS[0];
    return {
      state,
      paused,
      stageIndex,
      totalStages: SCENARIOS.length,
      stageId: scenario.id,
      stageTitle: scenario.title,
      hp: Math.round(hp),
      score: Math.round(score),
      infractions: infractions.map((inf) => ({ ...inf })),
      player: {
        x: Math.round(player.x * 100) / 100,
        y: Math.round(player.y * 100) / 100,
      },
      reviveUsed,
    };
  }

  function emitHud() {
    cb.onHudUpdate(getSnapshot());
  }

  function setState(nextState) {
    if (state === nextState) return;
    state = nextState;
    const snap = getSnapshot();
    cb.onStateChange(snap);
    cb.onHudUpdate(snap);
  }

  function clearStageAdvanceTimer() {
    if (stageClearTimer !== null) {
      clearTimeout(stageClearTimer);
      stageClearTimer = null;
    }
  }

  function recomputeKeyboardVector() {
    let kx = 0;
    let ky = 0;
    if (keysDown.has('ArrowLeft') || keysDown.has('KeyA')) kx -= 1;
    if (keysDown.has('ArrowRight') || keysDown.has('KeyD')) kx += 1;
    if (keysDown.has('ArrowUp') || keysDown.has('KeyW')) ky -= 1;
    if (keysDown.has('ArrowDown') || keysDown.has('KeyS')) ky += 1;
    keyboardInput.x = kx;
    keyboardInput.y = ky;
  }

  function updatePointerVectorFromLogical(lx, ly) {
    const dx = lx - player.x;
    const dy = ly - player.y;
    const len = Math.hypot(dx, dy);
    if (len < 12) {
      pointerInput.x = 0;
      pointerInput.y = 0;
    } else {
      pointerInput.x = dx / len;
      pointerInput.y = dy / len;
    }
  }

  function clientToLogical(clientX, clientY) {
    if (!canvas) return { x: player.x, y: player.y };
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: player.x, y: player.y };
    return {
      x: ((clientX - rect.left) / rect.width) * ARENA.W,
      y: ((clientY - rect.top) / rect.height) * ARENA.H,
    };
  }

  function getCombinedInput() {
    let ix = keyboardInput.x + pointerInput.x + virtualInput.x;
    let iy = keyboardInput.y + pointerInput.y + virtualInput.y;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }
    return { x: ix, y: iy };
  }

  function spawnCallout(x, y, text, good = false) {
    callouts.push({
      x,
      y,
      text,
      good,
      ttl: 1.35,
    });
    if (callouts.length > 8) {
      callouts.shift();
    }
  }

  function recordInfraction({ stageId, hpPenalty = 0, scorePenalty = 0, tag = 'infraction', message = '' }) {
    if (player.invulnTimer > 0 && hpPenalty > 0) return;

    const prevHp = hp;
    if (reviveUsedOnStage) {
      // Already revived or skipped on this stage: floor HP at 1 so player cannot be hard-locked
      hp = Math.max(1, hp - hpPenalty);
    } else {
      hp = Math.max(0, hp - hpPenalty);
    }

    score = clamp(score - scorePenalty, 0, 100);
    infractions.push({
      stageId,
      tag,
      message,
      hpPenalty,
      scorePenalty,
      time: Number(simTime.toFixed(2)),
    });

    if (prevHp > 0 && hp <= 0 && !reviveUsedOnStage && state === 'playing') {
      paused = false;
      setState('revive_prompt');
      cb.onRevivePrompt(getSnapshot());
    } else {
      emitHud();
    }
  }

  const scenarioApi = {
    recordInfraction,
    spawnCallout,
    flashHurt() {
      player.hurtFlash = 0.35;
    },
    playSound,
  };

  function gradeFromScore(stageScore) {
    if (stageScore >= 95) return 'S';
    if (stageScore >= 80) return 'A';
    if (stageScore >= 60) return 'B';
    if (stageScore >= 35) return 'C';
    return 'F';
  }

  function completeCurrentStage() {
    const scenario = SCENARIOS[stageIndex];
    const stageScore = clamp(Math.round(runtime.stageScore), 0, 100);
    const stageEntry = {
      stageId: scenario.id,
      title: scenario.title,
      stageScore,
      infractions: runtime.stageInfractions,
      grade: gradeFromScore(stageScore),
      details: { ...lastStageDetails },
    };
    stageResults.push(stageEntry);
    playSound('success');

    if (stageIndex >= SCENARIOS.length - 1) {
      const runResult = {
        score: clamp(Math.round(score), 0, 100),
        hp: Math.round(hp),
        reviveUsed,
        shamelessContinue,
        infractions: infractions.map((inf) => ({ ...inf })),
        stageResults: stageResults.map((sr) => ({ ...sr })),
      };
      const verdict = evaluateVerdict(runResult);
      setState('finished');
      cb.onFinish({
        ...runResult,
        verdict,
      });
      return;
    }

    setState('stage_clear');
    cb.onStageClear({
      stageIndex,
      totalStages: SCENARIOS.length,
      ...stageEntry,
    });

    clearStageAdvanceTimer();
    stageClearTimer = setTimeout(() => {
      stageClearTimer = null;
      if (!destroyed && state === 'stage_clear') {
        advanceStageNow();
      }
    }, 600);
  }

  function updateSimulation(dt) {
    simTime += dt;

    if (player.invulnTimer > 0) {
      player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    }
    if (player.hurtFlash > 0) {
      player.hurtFlash = Math.max(0, player.hurtFlash - dt);
    }

    if (activePointerId !== null && lastPointerLogical) {
      updatePointerVectorFromLogical(lastPointerLogical.x, lastPointerLogical.y);
    }

    const input = getCombinedInput();
    player.vx = input.x * ARENA.PLAYER_SPEED;
    player.vy = input.y * ARENA.PLAYER_SPEED;

    const scenario = SCENARIOS[stageIndex];
    const minX = scenario.bounds?.xMin ?? ARENA.X_MIN;
    const maxX = scenario.bounds?.xMax ?? ARENA.X_MAX;
    player.x = clamp(player.x + player.vx * dt, minX, maxX);
    player.y = clamp(player.y + player.vy * dt, ARENA.GOAL_Y - 10, ARENA.H - 28);

    if (Math.hypot(player.vx, player.vy) > 40) {
      playSound('step');
    }

    // Update floating callouts
    for (let i = callouts.length - 1; i >= 0; i--) {
      callouts[i].y -= 22 * dt;
      callouts[i].ttl -= dt;
      if (callouts[i].ttl <= 0) {
        callouts.splice(i, 1);
      }
    }

    lastStageDetails = scenario.update(runtime, player, dt, simTime, scenarioApi) || {};

    if (state === 'playing' && player.y <= ARENA.GOAL_Y) {
      completeCurrentStage();
    }
  }

  function renderFrame() {
    if (!ctx) return;
    const scenario = SCENARIOS[stageIndex] || SCENARIOS[0];
    ctx.clearRect(0, 0, ARENA.W, ARENA.H);
    scenario.render(ctx, runtime, player, simTime, callouts);
  }

  function frameLoop(now) {
    if (destroyed) return;

    if (!lastFrameAt) lastFrameAt = now;
    const rawDt = Math.max(0, (now - lastFrameAt) / 1000);
    lastFrameAt = now;
    const dt = Math.min(rawDt, 0.05);

    if (state === 'playing' && !paused) {
      updateSimulation(dt);
    }

    renderFrame();
    rafId = requestAnimationFrame(frameLoop);
  }

  // Event listeners
  function onKeyDown(e) {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      if (state === 'playing') {
        e.preventDefault();
      }
      keysDown.add(e.code);
      recomputeKeyboardVector();
    } else if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD') {
      keysDown.add(e.code);
      recomputeKeyboardVector();
    } else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && state === 'stage_clear') {
      e.preventDefault();
      advanceStageNow();
    }
  }

  function onKeyUp(e) {
    if (keysDown.has(e.code)) {
      keysDown.delete(e.code);
      recomputeKeyboardVector();
    }
  }

  function onPointerDown(e) {
    if (state !== 'playing' || paused) return;
    const pt = clientToLogical(e.clientX, e.clientY);
    const hit = findLightboxAt(pt.x, pt.y);
    pendingLightbox = hit
      ? { box: hit, pointerId: e.pointerId, x: pt.x, y: pt.y, at: performance.now() }
      : null;

    activePointerId = e.pointerId;
    lastPointerLogical = pt;
    updatePointerVectorFromLogical(pt.x, pt.y);
    if (canvas && typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore unsupported synthetic pointer capture
      }
    }
  }

  function onPointerMove(e) {
    if (activePointerId !== e.pointerId) return;
    lastPointerLogical = clientToLogical(e.clientX, e.clientY);
    updatePointerVectorFromLogical(lastPointerLogical.x, lastPointerLogical.y);
  }

  function onPointerUpOrCancel(e) {
    const tap = pendingLightbox && pendingLightbox.pointerId === e.pointerId ? pendingLightbox : null;
    if (pendingLightbox && pendingLightbox.pointerId === e.pointerId) {
      pendingLightbox = null;
    }

    if (activePointerId !== e.pointerId) return;
    activePointerId = null;
    lastPointerLogical = null;
    pointerInput.x = 0;
    pointerInput.y = 0;

    if (tap && e.type === 'pointerup' && state === 'playing' && !paused) {
      const pt = clientToLogical(e.clientX, e.clientY);
      const elapsed = performance.now() - tap.at;
      const moved = Math.hypot(pt.x - tap.x, pt.y - tap.y);
      if (elapsed < 320 && moved < 16) {
        playSound('lightbox');
        pause();
        cb.onLightboxClick(tap.box);
      }
    }
  }

  function onWindowBlur() {
    keysDown.clear();
    recomputeKeyboardVector();
    activePointerId = null;
    lastPointerLogical = null;
    pendingLightbox = null;
    pointerInput.x = 0;
    pointerInput.y = 0;
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
  }
  if (canvas) {
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUpOrCancel);
    canvas.addEventListener('pointercancel', onPointerUpOrCancel);
  }

  // Public API
  function startStage(index) {
    clearStageAdvanceTimer();
    const clampedIdx = clamp(Math.floor(index), 0, SCENARIOS.length - 1);
    stageIndex = clampedIdx;
    const scenario = SCENARIOS[stageIndex];

    player = {
      x: scenario.spawn.x,
      y: scenario.spawn.y,
      vx: 0,
      vy: 0,
      invulnTimer: 0,
      hurtFlash: 0,
    };
    runtime = scenario.createRuntime();
    lastStageDetails = {};
    reviveUsedOnStage = false;
    callouts = [];
    paused = false;

    // Clear stale pointer/touch drag from the previous stage so spawn is never yanked sideways
    activePointerId = null;
    lastPointerLogical = null;
    pendingLightbox = null;
    pointerInput.x = 0;
    pointerInput.y = 0;

    state = 'playing';
    const snap = getSnapshot();
    cb.onStateChange(snap);
    cb.onHudUpdate(snap);
    renderFrame();
  }

  function startRun() {
    clearStageAdvanceTimer();
    hp = 100;
    score = 100;
    reviveUsed = false;
    reviveUsedOnStage = false;
    shamelessContinue = false;
    infractions = [];
    stageResults = [];
    simTime = 0;
    startStage(0);
  }

  function pause() {
    if (state !== 'playing') return;
    paused = true;
    emitHud();
  }

  function resume() {
    if (state !== 'playing') return;
    paused = false;
    lastFrameAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    emitHud();
  }

  function reviveWithAdReward() {
    if (state !== 'revive_prompt') return;
    hp = clamp(hp + 50, 1, 100);
    reviveUsed = true;
    reviveUsedOnStage = true;
    player.invulnTimer = 1.5;
    paused = false;
    playSound('ad');
    spawnCallout(player.x, player.y - 36, '廣告續命 +50 HP！今次睇路呀！', true);
    setState('playing');
  }

  function skipReviveAndContinue() {
    if (state !== 'revive_prompt') return;
    hp = Math.max(1, hp);
    reviveUsedOnStage = true;
    shamelessContinue = true;
    player.invulnTimer = 1.2;
    paused = false;
    const scenario = SCENARIOS[stageIndex];
    infractions.push({
      stageId: scenario.id,
      tag: 'shamelessContinue',
      message: '曾破產負評續行',
      hpPenalty: 0,
      scorePenalty: 0,
      time: Number(simTime.toFixed(2)),
    });
    spawnCallout(player.x, player.y - 36, '厚面皮繼續行！負評已記低！', false);
    setState('playing');
  }

  function advanceStageNow() {
    if (state !== 'stage_clear') return;
    clearStageAdvanceTimer();
    if (stageIndex < SCENARIOS.length - 1) {
      startStage(stageIndex + 1);
    }
  }

  function setVirtualInput(ix = 0, iy = 0) {
    const nx = Number.isFinite(ix) ? clamp(ix, -1, 1) : 0;
    const ny = Number.isFinite(iy) ? clamp(iy, -1, 1) : 0;
    virtualInput.x = nx;
    virtualInput.y = ny;
  }

  function destroy() {
    destroyed = true;
    clearStageAdvanceTimer();
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    }
    if (canvas) {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUpOrCancel);
      canvas.removeEventListener('pointercancel', onPointerUpOrCancel);
    }
  }

  // Start rendering loop immediately so idle canvas displays Stage 1 scene preview cleanly
  renderFrame();
  if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(frameLoop);
  }

  return {
    startRun,
    startStage,
    pause,
    resume,
    reviveWithAdReward,
    skipReviveAndContinue,
    advanceStageNow,
    setVirtualInput,
    getSnapshot,
    destroy,
  };
}
