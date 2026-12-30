/**
 * 4 Hong Kong Street Walking Scenarios + Satirical 2D Canvas Renderer + 《閱讀空氣》 Verdict Evaluator.
 */

export const ARENA = {
  W: 480,
  H: 640,
  GOAL_Y: 70,
  PLAYER_SPEED: 200,
  PLAYER_RADIUS: 16,
  X_MIN: 40,
  X_MAX: 440,
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSpeechBubble(ctx, x, y, text, bg = '#ffffff', border = '#1e293b', textColor = '#0f172a') {
  ctx.save();
  ctx.font = 'bold 12px "Noto Sans HK", "PingFang HK", "Microsoft JhengHei", sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 8;
  const bw = Math.min(230, metrics.width + padX * 2);
  const bh = 24;
  const bx = clamp(x - bw / 2, 10, ARENA.W - bw - 10);
  const by = clamp(y - bh - 8, 8, ARENA.H - bh - 8);

  roundRectPath(ctx, bx, by, bw, bh, 8);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = border;
  ctx.stroke();

  // Bubble pointer
  const tipX = clamp(x, bx + 10, bx + bw - 10);
  ctx.beginPath();
  ctx.moveTo(tipX - 5, by + bh);
  ctx.lineTo(tipX, by + bh + 6);
  ctx.lineTo(tipX + 5, by + bh);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5, bw - 8);
  ctx.restore();
}

function drawPedestrian(ctx, npc, time) {
  const {
    x,
    y,
    radius = 15,
    shirt = '#64748b',
    hair = '#1e293b',
    facing = 1, // 1 = down, -1 = up
    walking = true,
    phone = false,
    backpack = false,
    label = '',
    angry = false,
  } = npc;

  const stride = walking ? Math.sin(time * 9 + x * 0.1) * 4 : 0;
  const bob = walking ? Math.abs(Math.cos(time * 9 + x * 0.1)) * 1.8 : 0;

  ctx.save();
  ctx.translate(x, y - bob);

  // Drop shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, radius + 3, radius * 0.85, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Feet / stride
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(-5, radius - 1 + stride * 0.5, 4, 3, 0, 0, Math.PI * 2);
  ctx.ellipse(5, radius - 1 - stride * 0.5, 4, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Optional backpack (facing up)
  if (backpack) {
    roundRectPath(ctx, -10, -4, 20, 14, 5);
    ctx.fillStyle = '#334155';
    ctx.fill();
  }

  // Torso / shoulders
  roundRectPath(ctx, -13, -7, 26, 20, 9);
  ctx.fillStyle = shirt;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = angry ? '#ef4444' : '#0f172a';
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.arc(0, -10, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fde68a';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#0f172a';
  ctx.stroke();

  // Hair cap
  ctx.beginPath();
  if (facing < 0) {
    ctx.arc(0, -10, 9.5, 0, Math.PI * 2);
  } else {
    ctx.arc(0, -12, 9.5, Math.PI, Math.PI * 2);
  }
  ctx.fillStyle = hair;
  ctx.fill();

  // Eyes when facing down
  if (facing >= 0) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-3.2, -9, 1.3, 0, Math.PI * 2);
    ctx.arc(3.2, -9, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smartphone glow if distracted phone zombie
  if (phone) {
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, 7, -1, 7, 10, 2);
    ctx.fill();
    ctx.stroke();
  }

  // Angry vein mark
  if (angry) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(9, -18);
    ctx.lineTo(13, -15);
    ctx.moveTo(13, -18);
    ctx.lineTo(9, -15);
    ctx.stroke();
  }

  ctx.restore();

  if (label) {
    drawSpeechBubble(
      ctx,
      x,
      y - 26,
      label,
      angry ? '#fef2f2' : '#ffffff',
      angry ? '#dc2626' : '#334155',
      angry ? '#991b1b' : '#0f172a'
    );
  }
}

function isInSafeZone(safeZone, player) {
  if (!safeZone) return false;
  return (
    player.x >= safeZone.xMin &&
    player.x <= safeZone.xMax &&
    player.y >= safeZone.yMin &&
    player.y <= safeZone.yMax
  );
}

function drawSafeStartZone(ctx, safeZone, active = false) {
  if (!safeZone) return;
  const w = safeZone.xMax - safeZone.xMin;
  const h = safeZone.yMax - safeZone.yMin;
  ctx.save();
  ctx.fillStyle = active ? 'rgba(148, 163, 184, 0.42)' : 'rgba(148, 163, 184, 0.28)';
  ctx.fillRect(safeZone.xMin, safeZone.yMin, w, h);

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(safeZone.xMin, safeZone.yMin);
  ctx.lineTo(safeZone.xMax, safeZone.yMin);
  ctx.stroke();
  ctx.setLineDash([]);

  const pillW = Math.min(w - 16, 190);
  const pillH = 22;
  const pillX = safeZone.xMin + (w - pillW) / 2;
  const pillY = safeZone.yMax - pillH - 10;
  roundRectPath(ctx, pillX, pillY, pillW, pillH, 11);
  ctx.fillStyle = 'rgba(71, 85, 105, 0.9)';
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 11.5px "Noto Sans HK", "PingFang HK", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🛡️ 灰色安全起點（無敵）', pillX + pillW / 2, pillY + pillH / 2 + 0.5, pillW - 12);
  ctx.restore();
}

function drawPlayer(ctx, player, time, inSafeZone = false) {
  const { x, y, vx, vy, invulnTimer, hurtFlash } = player;
  const moving = Math.hypot(vx, vy) > 10;
  const stride = moving ? Math.sin(time * 12) * 4.5 : 0;
  const bob = moving ? Math.abs(Math.cos(time * 12)) * 2 : 0;

  if (invulnTimer > 0 && Math.floor(time * 16) % 2 === 0) {
    ctx.save();
    ctx.globalAlpha = 0.55;
  } else {
    ctx.save();
  }

  ctx.translate(x, y - bob);

  // Player ring highlight
  ctx.beginPath();
  ctx.arc(0, 2, 21, 0, Math.PI * 2);
  ctx.fillStyle = inSafeZone
    ? 'rgba(148, 163, 184, 0.34)'
    : hurtFlash > 0
      ? 'rgba(239, 68, 68, 0.32)'
      : 'rgba(16, 185, 129, 0.22)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = inSafeZone ? '#475569' : hurtFlash > 0 ? '#ef4444' : '#10b981';
  ctx.stroke();

  // Feet
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(-5, 15 + stride * 0.5, 4.5, 3.2, 0, 0, Math.PI * 2);
  ctx.ellipse(5, 15 - stride * 0.5, 4.5, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hoodie body
  roundRectPath(ctx, -14, -7, 28, 21, 9);
  ctx.fillStyle = hurtFlash > 0 ? '#f87171' : '#059669';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#022c22';
  ctx.stroke();

  // Backpack strap accent
  ctx.fillStyle = '#34d399';
  ctx.fillRect(-9, -4, 4, 15);
  ctx.fillRect(5, -4, 4, 15);

  // Head
  ctx.beginPath();
  ctx.arc(0, -11, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#fef08a';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#022c22';
  ctx.stroke();

  // Hair / back of head (heading upward)
  ctx.beginPath();
  ctx.arc(0, -12, 9.8, Math.PI * 0.9, Math.PI * 2.1);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  // "你" badge above head
  ctx.font = 'bold 11px "Noto Sans HK", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = inSafeZone ? '#334155' : '#022c22';
  ctx.fillText(inSafeZone ? '你 (無敵)' : '你', 0, -25);

  ctx.restore();
}

function drawGoalBanner(ctx, text = '出口 EXIT ↑', exitCode = 'A1', lineColor = '#059669') {
  drawMtrGoalBanner(ctx, exitCode, text, lineColor);
}

function drawMtrGoalBanner(ctx, exitCode = 'A1', text = '出口 EXIT ↑', lineColor = '#059669') {
  ctx.save();
  // Authentic HK MTR dark-navy overhead exit header
  const grad = ctx.createLinearGradient(0, 0, 0, ARENA.GOAL_Y);
  grad.addColorStop(0, '#07192b');
  grad.addColorStop(1, '#0b2239');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, ARENA.W, ARENA.GOAL_Y);

  // Station line accent bar along top
  ctx.fillStyle = lineColor;
  ctx.fillRect(0, 0, ARENA.W, 7);

  // Yellow dashed exit threshold line
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(20, ARENA.GOAL_Y);
  ctx.lineTo(ARENA.W - 20, ARENA.GOAL_Y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Exit sign container
  const signW = 246;
  const signH = 40;
  const sx = ARENA.W / 2 - signW / 2;
  const sy = 16;
  roundRectPath(ctx, sx, sy, signW, signH, 6);
  ctx.fillStyle = '#0f2d4a';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  // Yellow MTR exit code box (e.g. A1, B2, C1, D1)
  roundRectPath(ctx, sx + 5, sy + 5, 44, 30, 4);
  ctx.fillStyle = '#facc15';
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 16px "Noto Sans HK", "PingFang HK", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(exitCode, sx + 27, sy + 21);

  // Crisp white Cantonese exit label
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px "Noto Sans HK", "PingFang HK", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, sx + 49 + (signW - 54) / 2, sy + 21, signW - 60);
  ctx.restore();
}

function drawMosaicWall(ctx, x, y, w, h, colors, stationLabel = '') {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const tile = 10;
  const rows = Math.ceil(h / tile);
  const cols = Math.ceil(w / tile);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = colors[(r * 31 + c * 17) % colors.length];
      ctx.fillRect(x + c * tile, y + r * tile, tile - 1, tile - 1);
    }
  }

  // Subtle ceramic grout veil
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fillRect(x, y, w, h);

  // Optional vertical white MTR station calligraphy pill
  if (stationLabel && w >= 24) {
    const pillW = Math.min(20, w - 4);
    const chars = Array.from(stationLabel);
    const pillH = chars.length * 16 + 14;
    const px = x + (w - pillW) / 2;
    const py = y + Math.min(240, h * 0.42);
    roundRectPath(ctx, px, py, pillW, pillH, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.stroke();

    ctx.fillStyle = colors[0] || '#0f172a';
    ctx.font = '900 11px "Noto Sans HK", "PingFang HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, px + pillW / 2, py + 14 + idx * 15);
    });
  }
  ctx.restore();

  // Brushed-steel edge rail
  ctx.save();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (x === 0) {
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w, y + h);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + h);
  }
  ctx.stroke();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawTactileStrip(ctx, x, y, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.fillRect(x, y, 6, h);
  ctx.fillStyle = 'rgba(161, 98, 7, 0.45)';
  for (let py = y + 4; py < y + h - 4; py += 12) {
    ctx.fillRect(x + 1, py, 4, 5);
  }
  ctx.restore();
}

function drawLightboxes(ctx, lightboxes, time = 0) {
  if (!Array.isArray(lightboxes) || lightboxes.length === 0) return;
  const pulse = 0.55 + Math.sin(time * 4.5) * 0.35;

  for (const box of lightboxes) {
    ctx.save();
    // Soft illuminated glow
    ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
    ctx.shadowBlur = 10;
    roundRectPath(ctx, box.x, box.y, box.w, box.h, 7);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.shadowBlur = 0;

    // Dark metallic frame
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#475569';
    ctx.stroke();

    // Inner backlit poster panel
    roundRectPath(ctx, box.x + 4, box.y + 4, box.w - 8, box.h - 8, 5);
    ctx.fillStyle = box.bg || '#fef08a';
    ctx.fill();

    // Top accent bar with AD mini-pill
    ctx.fillStyle = box.accent || '#b91c1c';
    ctx.fillRect(box.x + 4, box.y + 4, box.w - 8, 19);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9.5px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AD 燈箱', box.x + box.w / 2, box.y + 13.5);

    // Brand name
    ctx.fillStyle = box.accent || '#1e293b';
    ctx.font = 'bold 10.5px "Noto Sans HK", sans-serif';
    ctx.fillText(box.brand || '', box.x + box.w / 2, box.y + 34, box.w - 14);

    // Main spoof headline
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 14.5px "Noto Sans HK", sans-serif';
    ctx.fillText(box.headline || '', box.x + box.w / 2, box.y + box.h * 0.51, box.w - 12);

    // Subline
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 11px "Noto Sans HK", sans-serif';
    ctx.fillText(box.subline || '', box.x + box.w / 2, box.y + box.h * 0.68, box.w - 12);

    // Pulsing tap micro-tag
    ctx.globalAlpha = pulse;
    roundRectPath(ctx, box.x + 10, box.y + box.h - 23, box.w - 20, 16, 8);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 9.5px "Noto Sans HK", sans-serif';
    ctx.fillText('👆 撳睇', box.x + box.w / 2, box.y + box.h - 15);
    ctx.restore();
  }
}

function drawCorridorWalls(ctx, leftColors = ['#cbd5e1', '#94a3b8'], rightColors = null, stationLabel = '') {
  const lc = Array.isArray(leftColors) ? leftColors : [leftColors, '#94a3b8'];
  const rc = rightColors ? (Array.isArray(rightColors) ? rightColors : [rightColors, '#94a3b8']) : lc;
  drawMosaicWall(ctx, 0, ARENA.GOAL_Y, 26, ARENA.H - ARENA.GOAL_Y, lc, stationLabel);
  drawMosaicWall(ctx, ARENA.W - 26, ARENA.GOAL_Y, 26, ARENA.H - ARENA.GOAL_Y, rc, stationLabel);
  drawTactileStrip(ctx, 29, ARENA.GOAL_Y, ARENA.H - ARENA.GOAL_Y);
  drawTactileStrip(ctx, ARENA.W - 35, ARENA.GOAL_Y, ARENA.H - ARENA.GOAL_Y);
}

function drawFloorTiles(ctx, base = '#f1f5f9', line = '#e2e8f0') {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, ARENA.W, ARENA.H);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  for (let x = 26; x <= ARENA.W - 26; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, ARENA.GOAL_Y);
    ctx.lineTo(x, ARENA.H);
    ctx.stroke();
  }
  for (let y = ARENA.GOAL_Y; y <= ARENA.H; y += 48) {
    ctx.beginPath();
    ctx.moveTo(26, y);
    ctx.lineTo(ARENA.W - 26, y);
    ctx.stroke();
  }
}

function drawArrow(ctx, x, y, dir = 'up', color = 'rgba(15, 23, 42, 0.22)') {
  ctx.save();
  ctx.translate(x, y);
  if (dir === 'down') ctx.rotate(Math.PI);

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(14, -2);
  ctx.lineTo(6, -2);
  ctx.lineTo(6, 18);
  ctx.lineTo(-6, 18);
  ctx.lineTo(-6, -2);
  ctx.lineTo(-14, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCallouts(ctx, callouts) {
  for (const c of callouts) {
    const alpha = clamp(c.ttl / 0.35, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 14px "Noto Sans HK", "PingFang HK", sans-serif';
    const textW = ctx.measureText(c.text).width;
    const w = Math.min(ARENA.W - 24, textW + 24);
    const h = 30;
    const bx = clamp(c.x - w / 2, 12, ARENA.W - w - 12);
    const by = clamp(c.y - h / 2, ARENA.GOAL_Y + 8, ARENA.H - h - 8);

    roundRectPath(ctx, bx, by, w, h, 10);
    ctx.fillStyle = c.good ? '#ecfdf5' : '#fef2f2';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = c.good ? '#059669' : '#dc2626';
    ctx.stroke();

    ctx.fillStyle = c.good ? '#065f46' : '#991b1b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.text, bx + w / 2, by + h / 2 + 0.5, w - 12);
    ctx.restore();
  }
}

/**
 * Helper to trigger a soft, non-blocking penalty event with cooldown & visual/audio feedback.
 */
function applySoftInfraction(rt, engineApi, {
  hpPenalty,
  scorePenalty,
  message,
  calloutX,
  calloutY,
  tag,
  sound = 'bump',
}) {
  if (rt.cooldown > 0) return false;
  rt.cooldown = rt.cooldownDuration || 0.85;
  rt.stageInfractions += 1;
  rt.stageScore = Math.max(0, rt.stageScore - scorePenalty);
  engineApi.recordInfraction({
    stageId: rt.scenarioId,
    hpPenalty,
    scorePenalty,
    tag,
    message,
  });
  engineApi.flashHurt();
  engineApi.spawnCallout(calloutX, calloutY, message, false);
  engineApi.playSound(sound || 'bump');
  return true;
}

export const SCENARIOS = [
  // =========================================================================
  // STAGE 1: 出地鐵閘門即停 (MTR Exit Gate Trap)
  // =========================================================================
  {
    id: 'mtr_gate',
    title: '出地鐵閘門即停',
    subtitle: '出咗閘就行開兩步啦，唔好喺黃格當自己雕塑！',
    hint: '向上行出閘並迅速離開黃色緩衝區 (y < 350)',
    safeZone: { xMin: 26, xMax: 454, yMin: 526, yMax: ARENA.H },
    spawn: { x: 240, y: 556 },
    lightboxes: [
      {
        id: 'lb_gate_tutor',
        x: 28,
        y: 108,
        w: 86,
        h: 112,
        brand: '行路補習班',
        headline: '出閘唔停',
        subline: '3日速成',
        bg: '#fef08a',
        accent: '#b91c1c',
        body: '成日一出港鐵閘就停低摷八達通？報讀我哋免費街坊特訓班，包你三日學識行開兩步！',
        sponsorTag: '站內燈箱位・Native CPC 示範',
      },
      {
        id: 'lb_octopus_fast',
        x: 366,
        y: 108,
        w: 86,
        h: 112,
        brand: '快拍協會',
        headline: '未到閘',
        subline: '先拎卡！',
        bg: '#e0f2fe',
        accent: '#0369a1',
        body: '溫馨提示：行到閘機前面先慢慢拉開背囊搵銀包，後面條龍已經問候緊你全家。',
        sponsorTag: '站內燈箱位・Native CPC 示範',
      },
    ],
    createRuntime() {
      return {
        scenarioId: 'mtr_gate',
        cooldown: 0,
        cooldownDuration: 0.9,
        stageInfractions: 0,
        stageScore: 100,
        hesitationTimer: 0,
        exitedGate: false,
        clearedChoke: false,
        stoppedAtGate: false,
        npcs: [
          {
            id: 'q1',
            x: 240,
            y: 596,
            baseY: 596,
            radius: 15,
            shirt: '#2563eb',
            facing: -1,
            walking: true,
            backpack: true,
            label: '趕返工呀！',
            angry: false,
          },
          {
            id: 'q2',
            x: 212,
            y: 622,
            baseY: 622,
            radius: 15,
            shirt: '#7c3aed',
            facing: -1,
            walking: true,
            label: '',
            angry: false,
          },
          {
            id: 'q3',
            x: 268,
            y: 624,
            baseY: 624,
            radius: 15,
            shirt: '#db2777',
            facing: -1,
            walking: true,
            phone: true,
            label: '',
            angry: false,
          },
          {
            id: 'bystander_l',
            x: 92,
            y: 230,
            radius: 15,
            shirt: '#0ea5e9',
            facing: 1,
            walking: false,
            phone: true,
            label: '行開啲咪好囉',
            angry: false,
          },
        ],
      };
    },
    update(rt, player, dt, time, engineApi) {
      rt.cooldown = Math.max(0, rt.cooldown - dt);

      if (!rt.exitedGate && player.y <= 500) {
        rt.exitedGate = true;
        engineApi.playSound('octopus');
        engineApi.spawnCallout(player.x, 488, '嘟！-$12.4', true);
      }

      // Choke zone: [350, 500]
      const inChokeZone = player.y <= 500 && player.y > 350;
      if (inChokeZone) {
        if (player.vy > -35) {
          rt.hesitationTimer += dt;
        } else {
          rt.hesitationTimer = Math.max(0, rt.hesitationTimer - dt * 0.7);
        }

        if (rt.hesitationTimer >= 1.4) {
          rt.stoppedAtGate = true;
          rt.npcs[0].angry = true;
          rt.npcs[0].label = '唔行就讓開啦！';
          applySoftInfraction(rt, engineApi, {
            hpPenalty: 35,
            scorePenalty: 18,
            message: '後面成條龍頂死啦！',
            calloutX: player.x,
            calloutY: player.y - 36,
            tag: 'stoppedAtGate',
            sound: 'door',
          });
        }
      } else if (player.y <= 350 && !rt.clearedChoke) {
        rt.clearedChoke = true;
        rt.npcs[0].angry = false;
        rt.npcs[0].label = '';
        if (!rt.stoppedAtGate && rt.stageInfractions === 0) {
          engineApi.spawnCallout(player.x, player.y - 34, '出閘行開幾步，模範乘客！', true);
        }
      }

      // Animate queued commuters behind gate pushing toward the gate
      const qLead = rt.npcs[0];
      if (rt.stoppedAtGate && inChokeZone) {
        qLead.y = clamp(qLead.y - 55 * dt, player.y + 24, 596);
        rt.npcs[1].y = clamp(rt.npcs[1].y - 35 * dt, qLead.y + 26, 622);
        rt.npcs[2].y = clamp(rt.npcs[2].y - 35 * dt, qLead.y + 26, 624);
      } else {
        qLead.y = 594 + Math.sin(time * 3) * 3;
        rt.npcs[1].y = 620 + Math.sin(time * 3 + 1) * 2.5;
        rt.npcs[2].y = 622 + Math.cos(time * 3) * 2.5;
      }

      const inSafe = isInSafeZone(this.safeZone, player);
      // Soft collision with NPCs (skipped while inside grey invincible starting zone)
      if (!inSafe) {
        for (const npc of rt.npcs) {
          if (dist(player.x, player.y, npc.x, npc.y) < ARENA.PLAYER_RADIUS + npc.radius) {
            if (npc.id === 'q1' && player.y <= 505 && player.y >= 350) {
              rt.stoppedAtGate = true;
            }
            applySoftInfraction(rt, engineApi, {
              hpPenalty: 20,
              scorePenalty: 12,
              message: npc.id.startsWith('q') ? '咪頂住閘口呀！' : '行路睇路呀師兄！',
              calloutX: player.x,
              calloutY: player.y - 36,
              tag: npc.id.startsWith('q') ? 'stoppedAtGate' : 'bump',
            });
          }
        }
      }

      return {
        stoppedAtGate: rt.stoppedAtGate,
        hesitationTimer: rt.hesitationTimer,
      };
    },
    render(ctx, rt, player, time, callouts) {
      const inSafe = isInSafeZone(this.safeZone, player);
      drawFloorTiles(ctx, '#f8fafc', '#e2e8f0');
      drawSafeStartZone(ctx, this.safeZone, inSafe);
      drawCorridorWalls(ctx, ['#b91c1c', '#dc2626', '#991b1b'], null, '旺角');
      drawLightboxes(ctx, this.lightboxes, time);

      // Yellow caution clearance box [350, 500]
      ctx.save();
      ctx.fillStyle = rt.stoppedAtGate ? 'rgba(239, 68, 68, 0.18)' : 'rgba(250, 204, 21, 0.25)';
      ctx.fillRect(120, 350, 240, 150);

      // Diagonal caution stripes along border
      ctx.strokeStyle = rt.stoppedAtGate ? '#dc2626' : '#eab308';
      ctx.lineWidth = 3;
      ctx.strokeRect(120, 350, 240, 150);

      ctx.fillStyle = rt.stoppedAtGate ? '#991b1b' : '#854d0e';
      ctx.font = 'bold 13px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('黃格請勿停留 • 出閘向前行', 240, 372);
      drawArrow(ctx, 180, 425, 'up', 'rgba(202, 138, 4, 0.35)');
      drawArrow(ctx, 300, 425, 'up', 'rgba(202, 138, 4, 0.35)');
      ctx.restore();

      // Hesitation warning progress bar if player lingers inside [350, 500]
      if (player.y <= 500 && player.y > 350 && rt.hesitationTimer > 0.15) {
        const pct = clamp(rt.hesitationTimer / 1.4, 0, 1);
        ctx.save();
        roundRectPath(ctx, 165, 386, 150, 12, 6);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
        ctx.fill();
        roundRectPath(ctx, 165, 386, 150 * pct, 12, 6);
        ctx.fillStyle = pct > 0.75 ? '#ef4444' : '#f59e0b';
        ctx.fill();
        ctx.restore();
      }

      // MTR Turnstile Gates at y = 500
      ctx.save();
      const gatePositions = [80, 175, 305, 400];
      for (const gx of gatePositions) {
        roundRectPath(ctx, gx - 14, 488, 28, 34, 6);
        ctx.fillStyle = '#0284c7';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        // Octopus pad
        ctx.beginPath();
        ctx.arc(gx, 498, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#fef08a';
        ctx.fill();

        // LED strip
        ctx.fillStyle = rt.stoppedAtGate ? '#ef4444' : '#22c55e';
        ctx.fillRect(gx - 8, 513, 16, 4);
      }

      // Gate flaps across central aisle at y = 500
      ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
      ctx.fillRect(191, 498, 18, 6);
      ctx.fillRect(271, 498, 18, 6);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 11px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('拍卡出閘線', 240, 528);
      ctx.restore();

      drawMtrGoalBanner(ctx, 'A1', '彌敦道出口 ↑', '#dc2626');

      for (const npc of rt.npcs) {
        drawPedestrian(ctx, npc, time);
      }
      drawPlayer(ctx, player, time, inSafe);
      drawCallouts(ctx, callouts);
    },
  },

  // =========================================================================
  // STAGE 2: 地面方向箭嘴逆行 (Floor Arrow Contra-Flow)
  // =========================================================================
  {
    id: 'floor_arrows',
    title: '地面方向箭嘴逆行',
    subtitle: '地下畫到明邊邊行去邊，唔好逆線做馬路炸彈！',
    hint: '沿右邊向上箭嘴通道 (x ≥ 240) 行到出口',
    safeZone: { xMin: 26, xMax: 454, yMin: 520, yMax: ARENA.H },
    spawn: { x: 340, y: 568 },
    createRuntime() {
      return {
        scenarioId: 'floor_arrows',
        cooldown: 0,
        cooldownDuration: 0.85,
        stageInfractions: 0,
        stageScore: 100,
        contraFlowTime: 0,
        warnedContra: false,
        npcs: [
          {
            id: 'oncoming1',
            x: 105,
            y: 120,
            vy: 135,
            radius: 15,
            shirt: '#dc2626',
            facing: 1,
            walking: true,
            label: '順線行緊',
            angry: false,
          },
          {
            id: 'oncoming2',
            x: 180,
            y: 290,
            vy: 150,
            radius: 15,
            shirt: '#ea580c',
            facing: 1,
            walking: true,
            backpack: true,
            label: '',
            angry: false,
          },
          {
            id: 'oncoming3',
            x: 135,
            y: 440,
            vy: 128,
            radius: 15,
            shirt: '#b91c1c',
            facing: 1,
            walking: true,
            label: '',
            angry: false,
          },
          {
            id: 'right_ally',
            x: 405,
            y: 350,
            vy: -110,
            radius: 15,
            shirt: '#0d9488',
            facing: -1,
            walking: true,
            label: '跟箭嘴行！',
            angry: false,
          },
        ],
      };
    },
    update(rt, player, dt, _time, engineApi) {
      rt.cooldown = Math.max(0, rt.cooldown - dt);

      // Move oncoming left-lane commuters down, and right-lane commuter up (kept above safeZone)
      for (const npc of rt.npcs) {
        npc.y += npc.vy * dt;
        if (npc.vy > 0 && npc.y > 502) {
          npc.y = ARENA.GOAL_Y + 20;
          npc.angry = false;
          npc.label = npc.id === 'oncoming1' ? '順線行緊' : '';
        } else if (npc.vy < 0 && npc.y < ARENA.GOAL_Y - 25) {
          npc.y = 502;
        }
      }

      const inSafe = isInSafeZone(this.safeZone, player);
      if (!inSafe) {
        // Contra-flow check: x < 230
        if (player.x < 230) {
          rt.contraFlowTime += dt;
          if (!rt.warnedContra || rt.cooldown <= 0) {
            rt.warnedContra = true;
            applySoftInfraction(rt, engineApi, {
              hpPenalty: 25,
              scorePenalty: 15,
              message: '逆線行駛當自己英國車？',
              calloutX: player.x,
              calloutY: player.y - 36,
              tag: 'contraFlow',
              sound: 'warning',
            });
          }
        }

        // Soft collisions with commuters
        for (const npc of rt.npcs) {
          if (dist(player.x, player.y, npc.x, npc.y) < ARENA.PLAYER_RADIUS + npc.radius) {
            if (npc.vy > 0) {
              npc.angry = true;
              npc.label = '逆線呀大佬！';
              rt.contraFlowTime += 0.25;
              applySoftInfraction(rt, engineApi, {
                hpPenalty: 25,
                scorePenalty: 15,
                message: '逆線迎面撞人！',
                calloutX: player.x,
                calloutY: player.y - 36,
                tag: 'contraFlow',
              });
            } else {
              applySoftInfraction(rt, engineApi, {
                hpPenalty: 12,
                scorePenalty: 8,
                message: '借歪少少唔好撞貼！',
                calloutX: player.x,
                calloutY: player.y - 36,
                tag: 'bump',
              });
            }
          }
        }
      }

      if (player.y <= ARENA.GOAL_Y + 28 && rt.stageInfractions === 0 && !rt.goodShouted) {
        rt.goodShouted = true;
        engineApi.spawnCallout(player.x, player.y + 24, '跟箭嘴行，醒目仔！', true);
      }

      return {
        contraFlowTime: Number(rt.contraFlowTime.toFixed(2)),
      };
    },
    render(ctx, rt, player, time, callouts) {
      const inSafe = isInSafeZone(this.safeZone, player);
      const activeBottom = this.safeZone.yMin;
      drawFloorTiles(ctx, '#f8fafc', '#e2e8f0');

      // Left contra-flow lane tint (x < 240)
      ctx.fillStyle = !inSafe && player.x < 230 ? 'rgba(239, 68, 68, 0.16)' : 'rgba(254, 226, 226, 0.55)';
      ctx.fillRect(26, ARENA.GOAL_Y, 214, activeBottom - ARENA.GOAL_Y);

      // Right forward lane tint (x >= 240)
      ctx.fillStyle = 'rgba(220, 252, 231, 0.45)';
      ctx.fillRect(240, ARENA.GOAL_Y, ARENA.W - 26 - 214, activeBottom - ARENA.GOAL_Y);

      drawSafeStartZone(ctx, this.safeZone, inSafe);
      drawCorridorWalls(ctx, ['#1d4ed8', '#2563eb', '#1e40af'], null, '金鐘');

      // Center divider line at x = 240
      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.moveTo(240, ARENA.GOAL_Y);
      ctx.lineTo(240, activeBottom);
      ctx.stroke();
      ctx.setLineDash([]);

      // Painted floor arrows
      for (let y = 140; y <= 470; y += 110) {
        drawArrow(ctx, 133, y, 'down', 'rgba(220, 38, 38, 0.35)');
        drawArrow(ctx, 347, y, 'up', 'rgba(5, 150, 105, 0.42)');
      }

      // Lane header tags
      ctx.font = 'bold 13px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#991b1b';
      ctx.fillText('↓ 迎面來人（勿逆行）', 133, 94);
      ctx.fillStyle = '#065f46';
      ctx.fillText('↑ 前進箭嘴線', 347, 94);
      ctx.restore();

      drawMtrGoalBanner(ctx, 'C1', '轉乘大堂 ↑', '#2563eb');

      for (const npc of rt.npcs) {
        drawPedestrian(ctx, npc, time);
      }
      drawPlayer(ctx, player, time, inSafe);
      drawCallouts(ctx, callouts);
    },
  },

  // =========================================================================
  // STAGE 3: 三人闊通道行中間擋路 (3-Lane Corridor Middle Blocker)
  // =========================================================================
  {
    id: 'middle_blocker',
    title: '三人闊通道行中間擋路',
    subtitle: '條路得 3 個人身位咁窄，行正中間兩邊都過唔到！快啲靠邊行！',
    hint: '離開灰色起點後靠左線 (< 200) 或右線 (> 280) 行，咪霸正中間',
    bounds: { xMin: 138, xMax: 342 },
    safeZone: { xMin: 120, xMax: 360, yMin: 520, yMax: ARENA.H },
    spawn: { x: 240, y: 568 },
    lightboxes: [
      {
        id: 'lb_side_property',
        x: 12,
        y: 112,
        w: 96,
        h: 148,
        brand: '靠邊行地產',
        headline: '3身位豪宅',
        subline: '中線唔好霸',
        bg: '#fef3c7',
        accent: '#b45309',
        body: '實用面積得 3 個身位，買唔起成條天橋就麻煩行埋一邊，留返條生路俾趕打卡嘅香港人！',
        sponsorTag: '站內燈箱位・Native CPC 示範',
      },
      {
        id: 'lb_excuse_drink',
        x: 372,
        y: 112,
        w: 96,
        h: 148,
        brand: '借過能量飲',
        headline: '提速200%',
        subline: '打工仔必備',
        bg: '#dcfce7',
        accent: '#15803d',
        body: '前面兩個低頭族並排行路龜速漫步？飲一啖「借過呀」，即刻獲得禮貌超車加速！',
        sponsorTag: '站內燈箱位・Native CPC 示範',
      },
    ],
    createRuntime() {
      return {
        scenarioId: 'middle_blocker',
        cooldown: 0,
        cooldownDuration: 0.85,
        stageInfractions: 0,
        stageScore: 100,
        centerLingerTime: 0,
        blockedMiddle: false,
        npcs: [
          {
            id: 'slow_ahead',
            x: 240,
            y: 310,
            vy: -46,
            radius: 15,
            shirt: '#78716c',
            facing: -1,
            walking: true,
            phone: true,
            label: '慢慢碌緊 IG...',
            angry: false,
          },
          {
            id: 'overtaker1',
            x: 240,
            y: 455,
            vy: -210,
            radius: 15,
            shirt: '#0284c7',
            facing: -1,
            walking: true,
            backpack: true,
            label: '借過呀師兄！',
            angry: false,
          },
          {
            id: 'overtaker2',
            x: 248,
            y: 195,
            vy: -195,
            radius: 15,
            shirt: '#2563eb',
            facing: -1,
            walking: true,
            label: '',
            angry: false,
          },
        ],
      };
    },
    update(rt, player, dt, _time, engineApi) {
      rt.cooldown = Math.max(0, rt.cooldown - dt);

      const inSafe = isInSafeZone(this.safeZone, player);
      const inCenter = !inSafe && player.x >= 200 && player.x <= 280;
      if (inSafe) {
        rt.centerLingerTime = 0;
      } else if (inCenter) {
        rt.centerLingerTime += dt;
        if (rt.centerLingerTime > 0.9) {
          rt.blockedMiddle = true;
          rt.npcs[1].angry = true;
          rt.npcs[1].label = '讓開條路啦！';
          applySoftInfraction(rt, engineApi, {
            hpPenalty: 25,
            scorePenalty: 15,
            message: '窄路霸住正中間，兩邊點過呀？',
            calloutX: player.x,
            calloutY: player.y - 36,
            tag: 'blockedMiddle',
            sound: 'door',
          });
        }
      } else {
        rt.centerLingerTime = Math.max(0, rt.centerLingerTime - dt * 1.4);
      }

      // Move slow walker and fast overtakers (kept strictly above the grey safe zone)
      const slow = rt.npcs[0];
      slow.y += slow.vy * dt;
      if (slow.y < ARENA.GOAL_Y + 30) slow.y = 460;

      for (const fast of [rt.npcs[1], rt.npcs[2]]) {
        fast.y += fast.vy * dt;
        if (!inCenter) {
          fast.x += (240 - fast.x) * 3 * dt;
          fast.angry = false;
          fast.label = fast.id === 'overtaker1' ? '唔該借過！' : '';
        } else {
          fast.x = 240 + Math.sin(fast.y * 0.03) * 14;
        }
        if (fast.y < ARENA.GOAL_Y - 25) {
          fast.y = 502;
          fast.angry = false;
        }
      }

      // Soft collision with overtakers / slow walker (skipped inside grey safe zone)
      if (!inSafe) {
        for (const npc of rt.npcs) {
          if (dist(player.x, player.y, npc.x, npc.y) < ARENA.PLAYER_RADIUS + npc.radius) {
            if (inCenter) rt.blockedMiddle = true;
            applySoftInfraction(rt, engineApi, {
              hpPenalty: 18,
              scorePenalty: 12,
              message: inCenter ? '擋住後面啲人趕時間呀！' : '小心唔好撞到人！',
              calloutX: player.x,
              calloutY: player.y - 36,
              tag: inCenter ? 'blockedMiddle' : 'bump',
            });
          }
        }
      }

      if (player.y <= ARENA.GOAL_Y + 28 && !rt.blockedMiddle && rt.stageInfractions === 0 && !rt.goodShouted) {
        rt.goodShouted = true;
        engineApi.spawnCallout(player.x, player.y + 24, '識讓開條路，有公德心！', true);
      }

      return {
        blockedMiddle: rt.blockedMiddle,
        centerLingerTime: Number(rt.centerLingerTime.toFixed(2)),
      };
    },
    render(ctx, rt, player, time, callouts) {
      const inSafe = isInSafeZone(this.safeZone, player);
      const activeBottom = this.safeZone.yMin;
      const wallL = 120;
      const wallR = 360;

      // Background concrete area outside the narrow 3-person walkway
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, ARENA.GOAL_Y, ARENA.W, ARENA.H - ARENA.GOAL_Y);

      // Floor tiles only inside the narrow corridor [120, 360]
      ctx.save();
      ctx.beginPath();
      ctx.rect(wallL, ARENA.GOAL_Y, wallR - wallL, ARENA.H - ARENA.GOAL_Y);
      ctx.clip();
      drawFloorTiles(ctx, '#f1f5f9', '#cbd5e1');

      // Left safe lane [120, 200] and Right safe lane [280, 360]
      ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
      ctx.fillRect(wallL, ARENA.GOAL_Y, 80, activeBottom - ARENA.GOAL_Y);
      ctx.fillRect(280, ARENA.GOAL_Y, 80, activeBottom - ARENA.GOAL_Y);

      // Center lane highlight [200, 280]
      const inCenter = !inSafe && player.x >= 200 && player.x <= 280;
      ctx.fillStyle =
        rt.centerLingerTime > 0.9 && inCenter
          ? 'rgba(239, 68, 68, 0.24)'
          : 'rgba(245, 158, 11, 0.18)';
      ctx.fillRect(200, ARENA.GOAL_Y, 80, activeBottom - ARENA.GOAL_Y);
      ctx.restore();

      drawSafeStartZone(ctx, this.safeZone, inSafe);

      // Thick Causeway Bay / TST amber mosaic side barriers / railings
      ctx.save();
      drawMosaicWall(ctx, 0, ARENA.GOAL_Y, wallL, ARENA.H - ARENA.GOAL_Y, ['#c2410c', '#ea580c', '#9a3412']);
      drawMosaicWall(ctx, wallR, ARENA.GOAL_Y, ARENA.W - wallR, ARENA.H - ARENA.GOAL_Y, ['#c2410c', '#ea580c', '#9a3412']);
      drawLightboxes(ctx, this.lightboxes, time);

      // Crisp inner brushed-steel railing edges
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(wallL, ARENA.GOAL_Y);
      ctx.lineTo(wallL, ARENA.H);
      ctx.moveTo(wallR, ARENA.GOAL_Y);
      ctx.lineTo(wallR, ARENA.H);
      ctx.stroke();

      // Side barrier labels cleanly below the lightboxes (y = 298)
      ctx.font = 'bold 12px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      roundRectPath(ctx, 14, 298, 92, 46, 8);
      ctx.fillStyle = 'rgba(255, 251, 235, 0.94)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#9a3412';
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.fillText('🚧 窄路欄杆', 60, 313);
      ctx.fillText('得 3 個身位闊', 60, 331);

      roundRectPath(ctx, 374, 298, 92, 46, 8);
      ctx.fillStyle = 'rgba(255, 251, 235, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#9a3412';
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.fillText('🚧 窄路欄杆', 420, 313);
      ctx.fillText('得 3 個身位闊', 420, 331);

      // 3-lane dividers at x = 200 and x = 280
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 10]);
      for (const lx of [200, 280]) {
        ctx.beginPath();
        ctx.moveTo(lx, ARENA.GOAL_Y);
        ctx.lineTo(lx, activeBottom);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Lane labels
      ctx.font = 'bold 12px "Noto Sans HK", sans-serif';
      ctx.fillStyle = '#065f46';
      ctx.fillText('靠左', 160, 96);
      ctx.fillStyle = '#b45309';
      ctx.fillText('中線(擋路)', 240, 96);
      ctx.fillStyle = '#065f46';
      ctx.fillText('靠右', 320, 96);

      // Center linger meter when standing in center
      if (inCenter && rt.centerLingerTime > 0.1) {
        const pct = clamp(rt.centerLingerTime / 0.9, 0, 1);
        roundRectPath(ctx, 198, player.y + 26, 84, 8, 4);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
        ctx.fill();
        roundRectPath(ctx, 198, player.y + 26, 84 * pct, 8, 4);
        ctx.fillStyle = pct >= 1 ? '#ef4444' : '#f59e0b';
        ctx.fill();
      }
      ctx.restore();

      drawMtrGoalBanner(ctx, 'B2', '窄天橋出口 ↑', '#ea580c');

      for (const npc of rt.npcs) {
        drawPedestrian(ctx, npc, time);
      }
      drawPlayer(ctx, player, time, inSafe);
      drawCallouts(ctx, callouts);
    },
  },

  // =========================================================================
  // STAGE 4: S 形／非直線行路 (S-Curve / Weaving Phone-Zombie Pedestrian)
  // =========================================================================
  {
    id: 's_curve',
    title: 'S 形／非直線行路',
    subtitle: '唔好一邊睇電話一邊左擺右擺，行條直線咁難咩？',
    hint: '沿中間直路通道 [198, 282] 筆直向上行到尾',
    safeZone: { xMin: 26, xMax: 454, yMin: 520, yMax: ARENA.H },
    spawn: { x: 240, y: 568 },
    lightboxes: [
      {
        id: 'lb_level_insole',
        x: 28,
        y: 112,
        w: 82,
        h: 118,
        brand: '水平尺鞋墊',
        headline: '告別S形',
        subline: '行返直線！',
        bg: '#ede9fe',
        accent: '#6d28d9',
        body: '專治一邊行路一邊碌 Reels 嘅香港人，著上即鎖定直線軌跡，唔再左搖右擺！',
        sponsorTag: '站內燈箱位・Native CPC 示範',
      },
      {
        id: 'lb_neck_pillow',
        x: 370,
        y: 112,
        w: 82,
        h: 118,
        brand: '抬頭護頸會',
        headline: '碌少陣IG',
        subline: '睇路要緊',
        bg: '#fce7f3',
        accent: '#be185d',
        body: '每分鐘有 852 位香港人因為掛住覆 WhatsApp 撞落柱度。今日起抬起頭行路！',
        sponsorTag: '站內燈箱位・Native CPC 示範',
      },
    ],
    createRuntime() {
      return {
        scenarioId: 's_curve',
        cooldown: 0,
        cooldownDuration: 0.85,
        stageInfractions: 0,
        stageScore: 100,
        weaveCount: 0,
        lastVxSign: 0,
        lastSwingX: 240,
        outOfCorridorTime: 0,
        trail: [],
        npcs: [
          {
            id: 'flank_l1',
            x: 130,
            y: 200,
            vy: 90,
            radius: 15,
            shirt: '#6366f1',
            facing: 1,
            walking: true,
            phone: true,
            label: '咪左搖右擺！',
            angry: false,
          },
          {
            id: 'flank_r1',
            x: 350,
            y: 320,
            vy: -95,
            radius: 15,
            shirt: '#ec4899',
            facing: -1,
            walking: true,
            label: '',
            angry: false,
          },
          {
            id: 'flank_l2',
            x: 140,
            y: 440,
            vy: -85,
            radius: 15,
            shirt: '#0891b2',
            facing: -1,
            walking: true,
            backpack: true,
            label: '',
            angry: false,
          },
          {
            id: 'flank_r2',
            x: 345,
            y: 160,
            vy: 105,
            radius: 15,
            shirt: '#d97706',
            facing: 1,
            walking: true,
            phone: true,
            label: '',
            angry: false,
          },
        ],
      };
    },
    update(rt, player, dt, _time, engineApi) {
      rt.cooldown = Math.max(0, rt.cooldown - dt);

      const inSafe = isInSafeZone(this.safeZone, player);

      // Record breadcrumb trail for satirical S-curve feedback
      if (!inSafe) {
        const lastPt = rt.trail[rt.trail.length - 1];
        if (!lastPt || dist(lastPt.x, lastPt.y, player.x, player.y) > 8) {
          rt.trail.push({ x: player.x, y: player.y });
          if (rt.trail.length > 90) rt.trail.shift();
        }

        // Detect sharp lateral reversals
        if (Math.abs(player.vx) > 35) {
          const sign = Math.sign(player.vx);
          if (rt.lastVxSign !== 0 && sign !== rt.lastVxSign && Math.abs(player.x - rt.lastSwingX) >= 12) {
            rt.weaveCount += 1;
            rt.lastSwingX = player.x;
          } else if (rt.lastVxSign === 0) {
            rt.lastSwingX = player.x;
          }
          rt.lastVxSign = sign;
        }

        const outOfCorridor = Math.abs(player.x - 240) > 42; // outside [198, 282]
        if (outOfCorridor) {
          rt.outOfCorridorTime += dt;
          applySoftInfraction(rt, engineApi, {
            hpPenalty: 22,
            scorePenalty: 14,
            message: '行路定跳華爾滋呀？S 形飄移！',
            calloutX: player.x,
            calloutY: player.y - 36,
            tag: 'sWeave',
            sound: 'warning',
          });
        } else if (rt.weaveCount >= 3) {
          applySoftInfraction(rt, engineApi, {
            hpPenalty: 22,
            scorePenalty: 14,
            message: '唔好掛住睇手機蛇形行路！',
            calloutX: player.x,
            calloutY: player.y - 36,
            tag: 'sWeave',
            sound: 'warning',
          });
        }
      }

      // Move flankers along outer walkways (kept strictly above grey safe zone)
      for (const npc of rt.npcs) {
        npc.y += npc.vy * dt;
        if (npc.vy > 0 && npc.y > 502) npc.y = ARENA.GOAL_Y + 25;
        if (npc.vy < 0 && npc.y < ARENA.GOAL_Y + 25) npc.y = 502;

        if (!inSafe && dist(player.x, player.y, npc.x, npc.y) < ARENA.PLAYER_RADIUS + npc.radius) {
          npc.angry = true;
          npc.label = '行直線啦！';
          rt.weaveCount += 1;
          applySoftInfraction(rt, engineApi, {
            hpPenalty: 22,
            scorePenalty: 14,
            message: '飄出界撞到隔離行人！',
            calloutX: player.x,
            calloutY: player.y - 36,
            tag: 'sWeave',
          });
        }
      }

      if (player.y <= ARENA.GOAL_Y + 28 && rt.stageInfractions === 0 && !rt.goodShouted) {
        rt.goodShouted = true;
        engineApi.spawnCallout(player.x, player.y + 24, '筆直行到尾，無睇手機專心行路！', true);
      }

      return {
        weaveCount: rt.weaveCount,
        outOfCorridorTime: Number(rt.outOfCorridorTime.toFixed(2)),
      };
    },
    render(ctx, rt, player, time, callouts) {
      const inSafe = isInSafeZone(this.safeZone, player);
      const activeBottom = this.safeZone.yMin;
      drawFloorTiles(ctx, '#f8fafc', '#e2e8f0');

      // Outer danger/flank zones
      ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
      ctx.fillRect(26, ARENA.GOAL_Y, 172, activeBottom - ARENA.GOAL_Y);
      ctx.fillRect(282, ARENA.GOAL_Y, ARENA.W - 26 - 282, activeBottom - ARENA.GOAL_Y);

      // Straight corridor [198, 282]
      const out = !inSafe && Math.abs(player.x - 240) > 42;
      ctx.fillStyle = out ? 'rgba(254, 226, 226, 0.7)' : 'rgba(209, 250, 229, 0.65)';
      ctx.fillRect(198, ARENA.GOAL_Y, 84, activeBottom - ARENA.GOAL_Y);

      drawSafeStartZone(ctx, this.safeZone, inSafe);
      drawCorridorWalls(ctx, ['#0f766e', '#0d9488', '#115e59'], null, '中環');
      drawLightboxes(ctx, this.lightboxes, time);

      // Corridor borders & center guide line
      ctx.save();
      ctx.strokeStyle = out ? '#dc2626' : '#059669';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(198, ARENA.GOAL_Y);
      ctx.lineTo(198, activeBottom);
      ctx.moveTo(282, ARENA.GOAL_Y);
      ctx.lineTo(282, activeBottom);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(5, 150, 105, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(240, ARENA.GOAL_Y);
      ctx.lineTo(240, activeBottom);
      ctx.stroke();
      ctx.setLineDash([]);

      // Player path trail
      if (rt.trail.length > 1) {
        ctx.strokeStyle = out || rt.weaveCount >= 3 ? 'rgba(220, 38, 38, 0.55)' : 'rgba(16, 185, 129, 0.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(rt.trail[0].x, rt.trail[0].y);
        for (let i = 1; i < rt.trail.length; i++) {
          ctx.lineTo(rt.trail[i].x, rt.trail[i].y);
        }
        ctx.stroke();
      }

      // Subtle phone-zombie temptation indicator when drifting
      if (out || rt.weaveCount >= 2) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        roundRectPath(ctx, 130, 104, 220, 26, 8);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 12px "Noto Sans HK", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('📱 睇電話漂移警告：請行返直線！', 240, 117);
      } else {
        ctx.fillStyle = '#065f46';
        ctx.font = 'bold 12px "Noto Sans HK", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('筆直通道 [198–282]', 240, 96);
      }
      ctx.restore();

      drawMtrGoalBanner(ctx, 'D1', '皇后大道中 ↑', '#0d9488');

      for (const npc of rt.npcs) {
        drawPedestrian(ctx, npc, time);
      }
      drawPlayer(ctx, player, time, inSafe);
      drawCallouts(ctx, callouts);
    },
  },
];

function scoreToGrade(stageScore) {
  if (stageScore >= 95) return 'S';
  if (stageScore >= 80) return 'A';
  if (stageScore >= 60) return 'B';
  if (stageScore >= 35) return 'C';
  return 'F';
}

function buildStageComment(stageId, infractions, details = {}) {
  if (infractions === 0) {
    switch (stageId) {
      case 'mtr_gate':
        return '出閘即刻行開幾步，港鐵員工想頒獎俾你。';
      case 'floor_arrows':
        return '睇清箭嘴順線行，香港街頭有救啦。';
      case 'middle_blocker':
        return '醒目讓出中線，後面急步打工仔多謝你。';
      case 's_curve':
        return '行直線穩過水平尺，無做低頭族！';
      default:
        return '完全合格，繼續保持！';
    }
  }

  switch (stageId) {
    case 'mtr_gate':
      return details.stoppedAtGate
        ? '一出閘即刻停低篤手機，後面成車廂人想推你。'
        : '出閘猶豫得滯，差啲變閘口障礙物。';
    case 'floor_arrows':
      return '地下啲大箭嘴當透明，逆線當自己英國駕駛。';
    case 'middle_blocker':
      return '三人位霸正中間慢行，條街你買起咗？';
    case 's_curve':
      return '行路左搖右擺跳華爾滋，後人想爬頭都無位。';
    default:
      return '有待改善。';
  }
}

/**
 * Evaluates a completed 4-stage run into a 《閱讀空氣》-style satirical Cantonese verdict.
 */
export function evaluateVerdict(runResult = {}) {
  const score = clamp(Math.round(runResult.score ?? 100), 0, 100);
  const stageResults = Array.isArray(runResult.stageResults) ? runResult.stageResults : [];
  const infractions = Array.isArray(runResult.infractions) ? runResult.infractions : [];

  const byId = {};
  for (const sr of stageResults) {
    byId[sr.stageId] = sr;
  }

  const gateScore = clamp(Math.round(byId.mtr_gate?.stageScore ?? 100), 0, 100);
  const laneScore = clamp(Math.round(byId.floor_arrows?.stageScore ?? 100), 0, 100);
  const yieldScore = clamp(Math.round(byId.middle_blocker?.stageScore ?? 100), 0, 100);
  const straightScore = clamp(Math.round(byId.s_curve?.stageScore ?? 100), 0, 100);

  let title = '「行路行得強差人意」';
  if (score >= 90) {
    title = '「模範香港行人（罕有物種）」';
  } else if (score >= 70) {
    title = '「勉強識行路（算你合格）」';
  } else if (score >= 45) {
    title = '「行路行得強差人意」';
  } else if (score >= 20) {
    title = '「地鐵閘口石獅子」';
  } else {
    title = '「香港街道公敵・人肉路障王」';
  }

  // Pick worst category for sarcastic 1-line roast
  const axisList = [
    { key: 'gate', label: '出閘果斷度', value: gateScore },
    { key: 'lane', label: '方向感', value: laneScore },
    { key: 'yielding', label: '讓路意識', value: yieldScore },
    { key: 'straight', label: '直線穩定度', value: straightScore },
  ];

  // Reorder to match SPEC canonical order: 讓路意識, 方向感, 直線穩定度, 出閘果斷度
  const axes = [
    { key: 'yielding', label: '讓路意識', value: yieldScore },
    { key: 'lane', label: '方向感', value: laneScore },
    { key: 'straight', label: '直線穩定度', value: straightScore },
    { key: 'gate', label: '出閘果斷度', value: gateScore },
  ];

  const sortedWorst = [...axisList].sort((a, b) => a.value - b.value);
  const worst = sortedWorst[0];

  let subtitle = '';
  if (score >= 90) {
    subtitle = '懂得讀空氣又識睇路，全港得返 3% 似你咁有公德心！';
  } else if (score >= 70) {
    subtitle = `整體算係識行路，不過「${worst.label}」仲有啲位差啲激死後面啲人。`;
  } else {
    const roastByKey = {
      gate: '最大罪狀：一出地鐵閘門即刻停低，後面排隊啲人諗緊點跨過你。',
      lane: '最大罪狀：地面方向箭嘴完全無視，逆線行駛仲好似覺得世界應該讓返你。',
      yielding: '最大罪狀：三人闊走廊硬係要行正中間，完美演繹咩叫人肉路障。',
      straight: '最大罪狀：行路左擺右擺成條 S 型蛇，後面想爬頭都估唔到你下一步。',
    };
    subtitle = roastByKey[worst.key] || `總共犯咗 ${infractions.length} 次街頭禮儀大忌，街坊想頒張「行路牌照」叫你重考。`;
  }

  if (runResult.shamelessContinue) {
    subtitle += '（仲要零血厚面皮行到尾，心理質素極高。）';
  }

  const stageGrades = SCENARIOS.map((sc) => {
    const sr = byId[sc.id];
    const stScore = sr ? clamp(Math.round(sr.stageScore), 0, 100) : 100;
    const infCount = sr ? sr.infractions : 0;
    return {
      stageId: sc.id,
      title: sc.title,
      score: stScore,
      infractions: infCount,
      grade: scoreToGrade(stScore),
      comment: buildStageComment(sc.id, infCount, sr?.details),
    };
  });

  return {
    title,
    subtitle,
    score,
    axes,
    stageGrades,
  };
}
