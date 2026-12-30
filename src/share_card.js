/**
 * Client-side 1080x1350 Threads / IG Scorecard PNG Generator for 《香港行路模擬器》.
 * Zero external dependencies — pure Canvas 2D API.
 */

const GAME_URL = 'https://wiii1996.github.io/hk-walking-simulator/';
const CARD_W = 1080;
const CARD_H = 1350;

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function getTierTheme(score) {
  if (score >= 90) {
    return {
      palette: ['#047857', '#059669', '#065f46'],
      accent: '#10b981',
      accentSoft: 'rgba(16, 185, 129, 0.22)',
      stamp: 'S',
      stampLabel: '模範',
    };
  }
  if (score >= 70) {
    return {
      palette: ['#1d4ed8', '#2563eb', '#1e40af'],
      accent: '#38bdf8',
      accentSoft: 'rgba(56, 189, 248, 0.2)',
      stamp: score >= 80 ? 'A' : 'B',
      stampLabel: '合格',
    };
  }
  if (score >= 45) {
    return {
      palette: ['#b45309', '#d97706', '#92400e'],
      accent: '#fbbf24',
      accentSoft: 'rgba(251, 191, 36, 0.2)',
      stamp: 'C',
      stampLabel: '強差人意',
    };
  }
  return {
    palette: ['#991b1b', '#dc2626', '#7f1d1d'],
    accent: '#f87171',
    accentSoft: 'rgba(248, 113, 113, 0.22)',
    stamp: 'F',
    stampLabel: '路障王',
  };
}

function drawMosaicBand(ctx, y, height, palette) {
  const tile = 20;
  const rows = Math.ceil(height / tile);
  const cols = Math.ceil(CARD_W / tile);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = palette[(r * 31 + c * 17) % palette.length];
      ctx.fillRect(c * tile, y + r * tile, tile - 1, tile - 1);
    }
  }
  // Subtle grout wash
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(0, y, CARD_W, height);
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 3) {
  const chars = Array.from(String(text || ''));
  const lines = [];
  let line = '';
  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
      if (lines.length >= maxLines) return lines;
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }
  return lines;
}

export function buildShareCaption(verdict = {}, { displayScore = 0, washApplied = false } = {}) {
  const title = verdict.title || '「行路行得強差人意」';
  const subtitle = verdict.subtitle || '';
  const washNote = washApplied ? '（仲睇咗廣告公關洗底）' : '';
  return [
    `我喺《香港行路模擬器》攞到 ${displayScore}/100 分：${title}！${washNote}`,
    subtitle,
    `你又係咪地鐵閘口石獅子？即玩：${GAME_URL}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function generateShareCardCanvas({
  verdict = {},
  runResult = {},
  displayScore = 0,
  baseScore = 0,
  washApplied = false,
} = {}) {
  const score = Math.max(0, Math.min(100, Math.round(displayScore)));
  const rawBase = Math.max(0, Math.min(100, Math.round(baseScore)));
  const theme = getTierTheme(score);

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');

  // 1. Base dark poster canvas
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle radial glow behind score area
  const glow = ctx.createRadialGradient(CARD_W / 2, 470, 40, CARD_W / 2, 470, 560);
  glow.addColorStop(0, theme.accentSoft);
  glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Top & bottom HK MTR mosaic bands
  drawMosaicBand(ctx, 0, 56, theme.palette);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 56, CARD_W, 6);
  ctx.fillRect(0, CARD_H - 134, CARD_W, 6);
  drawMosaicBand(ctx, CARD_H - 128, 128, theme.palette);

  // 2. Top MTR pill header
  const fontStack = '"PingFang HK", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
  roundRect(ctx, 76, 98, CARD_W - 152, 62, 16);
  ctx.fillStyle = '#0b2239';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = theme.accent;
  ctx.stroke();

  roundRect(ctx, 96, 112, 74, 34, 8);
  ctx.fillStyle = '#facc15';
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 22px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HK', 133, 130);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 28px ${fontStack}`;
  ctx.textAlign = 'left';
  ctx.fillText('香港行路模擬器 ・ 《閱讀空氣》街頭成績表', 190, 130);

  // 3. Main verdict title & subtitle
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 62px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const titleLines = wrapTextLines(ctx, verdict.title || '「行路行得強差人意」', CARD_W - 140, 2);
  let yCursor = 200;
  for (const line of titleLines) {
    ctx.fillText(line, CARD_W / 2, yCursor);
    yCursor += 76;
  }

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 29px ${fontStack}`;
  const subLines = wrapTextLines(ctx, verdict.subtitle || '', CARD_W - 150, 2);
  yCursor += 8;
  for (const line of subLines) {
    ctx.fillText(line, CARD_W / 2, yCursor);
    yCursor += 42;
  }

  // 4. Score Hero Card + Rubber Stamp Seal
  const heroY = Math.max(412, yCursor + 20);
  roundRect(ctx, 76, heroY, CARD_W - 152, 224, 24);
  ctx.fillStyle = 'rgba(30, 41, 59, 0.88)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = `800 24px ${fontStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('街頭禮儀總評分', 124, heroY + 34);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 112px ${fontStack}`;
  ctx.fillText(String(score), 120, heroY + 72);

  const numW = ctx.measureText(String(score)).width;
  ctx.fillStyle = '#94a3b8';
  ctx.font = `800 42px ${fontStack}`;
  ctx.fillText('/ 100', 132 + numW, heroY + 132);

  if (washApplied) {
    roundRect(ctx, 124, heroY + 186, 368, 30, 8);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#facc15';
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = `800 19px ${fontStack}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`公關洗底 (+15 表面分｜原分 ${rawBase})`, 140, heroY + 201);
  }

  // Tilted circular rubber stamp seal
  ctx.save();
  ctx.translate(CARD_W - 224, heroY + 112);
  ctx.rotate(-0.18);
  ctx.beginPath();
  ctx.arc(0, 0, 78, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = theme.accent;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = theme.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 72px ${fontStack}`;
  ctx.fillText(theme.stamp, 0, -8);
  ctx.font = `800 22px ${fontStack}`;
  ctx.fillText(theme.stampLabel, 0, 40);
  ctx.restore();

  // 5. 4-Axis breakdown bars
  const axesY = heroY + 258;
  roundRect(ctx, 76, axesY, CARD_W - 152, 266, 22);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `800 24px ${fontStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('四維行路雷達', 116, axesY + 24);

  const axes = Array.isArray(verdict.axes) ? verdict.axes : [];
  let barY = axesY + 72;
  for (const axis of axes.slice(0, 4)) {
    const val = Math.max(0, Math.min(100, Math.round(axis.value ?? 0)));
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 25px ${fontStack}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(axis.label || '', 116, barY + 14);

    const trackX = 304;
    const trackW = 556;
    roundRect(ctx, trackX, barY + 2, trackW, 24, 12);
    ctx.fillStyle = '#1e293b';
    ctx.fill();

    const fillW = Math.max(val > 0 ? 22 : 0, (trackW * val) / 100);
    if (fillW > 0) {
      const grad = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(1, val >= 70 ? '#10b981' : val >= 45 ? '#f59e0b' : '#ef4444');
      roundRect(ctx, trackX, barY + 2, fillW, 24, 12);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = `900 26px ${fontStack}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(val), CARD_W - 116, barY + 14);
    barY += 46;
  }

  // 6. Highlight Black History Chips (up to 4 unique tags)
  const tagsY = axesY + 292;
  ctx.fillStyle = '#94a3b8';
  ctx.font = `800 22px ${fontStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('原裝街頭黑歷史', 92, tagsY);

  const infractions = Array.isArray(runResult.infractions) ? runResult.infractions : [];
  let chipLabels = [];
  if (infractions.length === 0) {
    chipLabels = ['全場零犯規・街坊一致好評'];
  } else {
    const counts = new Map();
    for (const item of infractions) {
      const msg = typeof item === 'string' ? item : item.message || item.tag || '行路違規';
      counts.set(msg, (counts.get(msg) || 0) + 1);
    }
    chipLabels = Array.from(counts.entries())
      .slice(0, 4)
      .map(([msg, count]) => (count > 1 ? `${msg} ×${count}` : msg));
  }

  const isClean = infractions.length === 0;
  let cx = 92;
  let cy = tagsY + 40;
  ctx.font = `700 23px ${fontStack}`;
  ctx.textBaseline = 'middle';
  for (const label of chipLabels) {
    const w = Math.min(CARD_W - 184, ctx.measureText(label).width + 44);
    if (cx + w > CARD_W - 92) {
      cx = 92;
      cy += 58;
    }
    if (cy > CARD_H - 182) break;
    roundRect(ctx, cx, cy, w, 46, 12);
    ctx.fillStyle = isClean ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isClean ? '#10b981' : '#f87171';
    ctx.stroke();

    ctx.fillStyle = isClean ? '#a7f3d0' : '#fecaca';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx + w / 2, cy + 24, w - 20);
    cx += w + 14;
  }

  // 7. Bottom CTA footer inside mosaic band
  ctx.fillStyle = 'rgba(11, 34, 57, 0.88)';
  roundRect(ctx, 76, CARD_H - 108, CARD_W - 152, 86, 16);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef08a';
  ctx.font = `900 30px ${fontStack}`;
  ctx.fillText('你行路又有幾「強差人意」？即刻挑機！', CARD_W / 2, CARD_H - 80);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText('wiii1996.github.io/hk-walking-simulator', CARD_W / 2, CARD_H - 42);

  return canvas;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
