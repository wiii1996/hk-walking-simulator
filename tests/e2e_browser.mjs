#!/usr/bin/env node
/**
 * Black-box Browser E2E Acceptance Test Suite for 《香港行路模擬器》.
 * Zero external npm dependencies — uses Node.js built-ins (fetch, WebSocket, net, child_process).
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const HARD_TIMEOUT_MS = 90_000;

function resolveChromeBin() {
  const candidates = [
    process.env.CHROME_BIN,
    "/opt/playwright/chromium-1248/chrome-linux64/chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error(`No Chromium binary found. Checked: ${candidates.join(", ")}`);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assert(cond, message) {
  if (!cond) {
    throw new Error(message);
  }
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async open() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) {
          fn(msg.params);
        }
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const detail =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        JSON.stringify(res.exceptionDetails);
      throw new Error(`Page JS eval error: ${detail}`);
    }
    return res.result?.value;
  }

  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function waitForHttp(url, timeoutMs = 10_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await sleep(100);
  }
  throw new Error(`Timed out waiting for HTTP endpoint: ${url}`);
}

async function waitUntil(fn, timeoutMs = 10_000, pollMs = 40, label = "condition") {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeoutMs) {
    try {
      const val = await fn();
      if (val) return val;
    } catch (err) {
      lastErr = err;
    }
    await sleep(pollMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${label}${lastErr ? `: ${lastErr.message}` : ""}`);
}

async function getSnapshot(cdp) {
  return cdp.eval(`window.__WALK_SIM__?.getSnapshot?.() ?? null`);
}

async function getAdMetrics(cdp) {
  return cdp.eval(`window.__WALK_SIM__?.getAdMetrics?.() ?? null`);
}

async function setVirtualInput(cdp, ix, iy) {
  await cdp.eval(`window.__WALK_SIM__.setVirtualInput(${Number(ix)}, ${Number(iy)})`);
}

async function getLayoutBoxes(cdp, selectors) {
  return cdp.eval(`(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const sw = document.documentElement.scrollWidth;
    const cw = document.documentElement.clientWidth;
    const items = {};
    for (const sel of ${JSON.stringify(selectors)}) {
      const el = document.querySelector(sel);
      if (!el) {
        items[sel] = null;
        continue;
      }
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const hiddenAttr = Boolean(el.hidden || el.closest("[hidden]"));
      const visible =
        !hiddenAttr &&
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        parseFloat(style.opacity || "1") > 0 &&
        r.width > 0 &&
        r.height > 0 &&
        r.right > 0 &&
        r.left < vw &&
        r.bottom > 0 &&
        r.top < vh;
      items[sel] = {
        visible,
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        text: (el.innerText || el.textContent || "").trim(),
      };
    }
    return { vw, vh, sw, cw, items };
  })()`);
}

function boxesOverlap(a, b, tolerancePx = 2) {
  if (!a || !b) return false;
  const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return overlapX > tolerancePx && overlapY > tolerancePx;
}

async function isVisible(cdp, selector) {
  const layout = await getLayoutBoxes(cdp, [selector]);
  return Boolean(layout.items[selector]?.visible);
}

async function clickCenter(cdp, selector) {
  const layout = await getLayoutBoxes(cdp, [selector]);
  const box = layout.items[selector];
  assert(box && box.visible, `Expected ${selector} to be visible for click`);
  const cx = Math.round((box.left + box.right) / 2);
  const cy = Math.round((box.top + box.bottom) / 2);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: cx,
    y: cy,
    button: "none",
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: cx,
    y: cy,
    button: "left",
    clickCount: 1,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: cx,
    y: cy,
    button: "left",
    clickCount: 1,
  });
}

async function clickIfVisible(cdp, selector) {
  return cdp.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const style = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const hiddenAttr = Boolean(el.hidden || el.closest("[hidden]"));
    if (hiddenAttr || style.display === "none" || style.visibility === "hidden" || r.width <= 0 || r.height <= 0) {
      return false;
    }
    if (el.disabled) return false;
    el.click();
    return true;
  })()`);
}

function hasInfractionData(infractions) {
  if (!infractions) return false;
  if (Array.isArray(infractions)) return infractions.length > 0;
  if (typeof infractions === "object") {
    return Object.values(infractions).some((v) => {
      if (typeof v === "boolean") return v;
      if (typeof v === "number") return v > 0;
      if (Array.isArray(v)) return v.length > 0;
      return Boolean(v);
    });
  }
  return Boolean(infractions);
}

async function handleReviveOrStageClear(cdp, stateLog) {
  const snap = await getSnapshot(cdp);
  if (!snap) return null;

  if (snap.state === "revive_prompt") {
    await waitUntil(() => isVisible(cdp, "#overlay-revive"), 2000, 40, "#overlay-revive visible");
    const hpBeforeRevive = snap.hp;
    const metricsBefore = await getAdMetrics(cdp);
    await clickCenter(cdp, "#btn-watch-revive");
    await waitUntil(() => isVisible(cdp, "#modal-ad"), 2000, 40, "#modal-ad visible for revive");

    // Wait for simulated 3s rewarded ad countdown to finish and reward to grant
    await waitUntil(
      async () => {
        const modalOpen = await isVisible(cdp, "#modal-ad");
        const m = await getAdMetrics(cdp);
        const s = await getSnapshot(cdp);
        if (!modalOpen && s?.state === "playing" && (m?.rewardedCount ?? 0) >= (metricsBefore?.rewardedCount ?? 0) + 1) {
          return true;
        }
        // In case the modal requires clicking #btn-ad-close once countdown reaches 0
        const countdownText = await cdp.eval(`document.querySelector('#ad-countdown')?.textContent?.trim() || ''`);
        if (modalOpen && (/^0\b|完成|領取|close|可關閉/i.test(countdownText) || countdownText === "0s" || countdownText === "0")) {
          await clickIfVisible(cdp, "#btn-ad-close");
        }
        return false;
      },
      7500,
      80,
      "rewarded revive ad completion"
    );

    const afterSnap = await getSnapshot(cdp);
    const afterMetrics = await getAdMetrics(cdp);
    assert(afterSnap.hp > hpBeforeRevive, `Expected HP to increase after revive (before=${hpBeforeRevive}, after=${afterSnap.hp})`);
    assert((afterMetrics?.rewardedCount ?? 0) >= 1, `Expected rewardedCount >= 1 after revive, got ${afterMetrics?.rewardedCount}`);
    stateLog.reviveTriggered = true;
    return afterSnap;
  }

  if (snap.state === "stage_clear") {
    await clickIfVisible(cdp, "#btn-next-stage");
    await sleep(60);
    return await getSnapshot(cdp);
  }

  return snap;
}

async function driveStage(cdp, startStageIndex, computeInput, stateLog, maxMs = 14_000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    let snap = await getSnapshot(cdp);
    if (!snap) throw new Error("Snapshot unavailable");

    if (snap.state === "finished" || snap.stageIndex > startStageIndex) {
      await setVirtualInput(cdp, 0, 0);
      return snap;
    }

    if (snap.state === "revive_prompt" || snap.state === "stage_clear") {
      await setVirtualInput(cdp, 0, 0);
      snap = await handleReviveOrStageClear(cdp, stateLog);
      if (snap && (snap.state === "finished" || snap.stageIndex > startStageIndex)) {
        return snap;
      }
      continue;
    }

    if (snap.state === "playing" && !snap.paused && snap.stageIndex === startStageIndex) {
      const [ix, iy] = await computeInput(snap, Date.now() - start);
      await setVirtualInput(cdp, ix, iy);
    }
    await sleep(45);
  }
  await setVirtualInput(cdp, 0, 0);
  const finalSnap = await getSnapshot(cdp);
  throw new Error(`Stage ${startStageIndex} did not finish within ${maxMs}ms (state=${finalSnap?.state}, stageIndex=${finalSnap?.stageIndex}, player=${JSON.stringify(finalSnap?.player)})`);
}

async function runTests() {
  const t0 = Date.now();
  const chromeBin = resolveChromeBin();
  const httpPort = await getFreePort();
  const cdpPort = await getFreePort();
  const baseUrl = `http://127.0.0.1:${httpPort}/`;
  const userDataDir = fs.mkdtempSync("/tmp/walksim_chrome_");

  const server = spawn(
    "python3",
    ["-m", "http.server", String(httpPort), "--bind", "127.0.0.1", "--directory", ROOT_DIR],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let chrome = null;
  let cdp = null;
  const consoleErrors = [];
  const pageErrors = [];
  const networkErrors = [];
  const results = [];

  function recordPass(name, detail = "") {
    results.push({ ok: true, name, detail });
    console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ""}`);
  }

  try {
    await waitForHttp(baseUrl, 10_000);

    chrome = spawn(
      chromeBin,
      [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu-sandbox",
        "--disable-dev-shm-usage",
        "--autoplay-policy=no-user-gesture-required",
        `--user-data-dir=${userDataDir}`,
        `--remote-debugging-port=${cdpPort}`,
        "--window-size=1280,800",
        "about:blank",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`, 15_000);
    const tabsRes = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
    const tabs = await tabsRes.json();
    const pageTab = tabs.find((t) => t.type === "page") || tabs[0];
    assert(pageTab?.webSocketDebuggerUrl, "Failed to find Chromium page WebSocket target");

    cdp = new CDPClient(pageTab.webSocketDebuggerUrl);
    await cdp.open();

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("DOM.enable");

    cdp.on("Runtime.consoleAPICalled", (params) => {
      if (params.type === "error") {
        const msg = (params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
        consoleErrors.push(msg);
      }
    });
    cdp.on("Runtime.exceptionThrown", (params) => {
      const msg =
        params.exceptionDetails?.exception?.description ||
        params.exceptionDetails?.text ||
        JSON.stringify(params.exceptionDetails);
      pageErrors.push(msg);
    });
    cdp.on("Network.responseReceived", (params) => {
      if (params.response.status >= 400) {
        networkErrors.push(`${params.response.status} ${params.response.url}`);
      }
    });
    cdp.on("Network.loadingFailed", (params) => {
      if (!params.canceled) {
        networkErrors.push(`FAILED ${params.errorText || "unknown"}`);
      }
    });

    // =========================================================================
    // Test 1: Desktop (1280x800) Start Screen Layout
    // =========================================================================
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.navigate", { url: baseUrl });
    await waitUntil(
      async () => (await isVisible(cdp, "#btn-start")) && (await getSnapshot(cdp)) !== null,
      10_000,
      60,
      "desktop initial load"
    );

    const desktopLayout = await getLayoutBoxes(cdp, ["#btn-start", "#game-canvas"]);
    assert(desktopLayout.sw <= desktopLayout.vw, `Desktop horizontal overflow: scrollWidth=${desktopLayout.sw} > innerWidth=${desktopLayout.vw}`);
    assert(desktopLayout.items["#btn-start"]?.visible, "Desktop #btn-start must be visible inside viewport");
    assert(desktopLayout.items["#game-canvas"]?.visible, "Desktop #game-canvas must be visible inside viewport");
    assert(desktopLayout.items["#btn-start"].bottom <= desktopLayout.vh, "Desktop #btn-start exceeds viewport height");
    assert(desktopLayout.items["#game-canvas"].bottom <= desktopLayout.vh, "Desktop #game-canvas exceeds viewport height");
    recordPass("Desktop (1280x800) Start Screen Layout", `${desktopLayout.vw}x${desktopLayout.vh}, scrollWidth=${desktopLayout.sw}`);

    // =========================================================================
    // Test 2: Mobile (390x844) Layout, In-Game Fit & Real D-Pad Pointer Check
    // =========================================================================
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitUntil(
      async () => (await isVisible(cdp, "#btn-start")) && (await getSnapshot(cdp)) !== null,
      10_000,
      60,
      "mobile reload"
    );

    const mobileStartLayout = await getLayoutBoxes(cdp, ["#btn-start", "#game-canvas"]);
    assert(mobileStartLayout.sw <= mobileStartLayout.vw, `Mobile start overflow: scrollWidth=${mobileStartLayout.sw} > ${mobileStartLayout.vw}`);
    assert(mobileStartLayout.items["#btn-start"]?.visible, "Mobile #btn-start not visible in viewport");
    assert(mobileStartLayout.items["#game-canvas"]?.visible, "Mobile #game-canvas not visible in viewport");

    await clickCenter(cdp, "#btn-start");
    await waitUntil(
      async () => (await getSnapshot(cdp))?.state === "playing",
      5000,
      40,
      "mobile playing state"
    );

    const mobileSelectors = ["#hud-stage", "#hud-hp", "#game-canvas", "#dpad-up", "#dpad-down", "#dpad-left", "#dpad-right"];
    const mobileInGame = await getLayoutBoxes(cdp, mobileSelectors);
    assert(mobileInGame.sw <= mobileInGame.vw, `Mobile playing overflow: scrollWidth=${mobileInGame.sw} > ${mobileInGame.vw}`);

    for (const sel of mobileSelectors) {
      const b = mobileInGame.items[sel];
      assert(b && b.visible, `Mobile playing element ${sel} is not visible in viewport`);
      assert(b.top >= 0 && b.bottom <= 844, `Mobile playing element ${sel} outside 844px height: [${b.top}, ${b.bottom}]`);
      assert(b.left >= 0 && b.right <= 390, `Mobile playing element ${sel} outside 390px width: [${b.left}, ${b.right}]`);
    }

    // Verify no overlap between canvas, HUD items, and D-pad buttons
    const dpadIds = ["#dpad-up", "#dpad-down", "#dpad-left", "#dpad-right"];
    const hudIds = ["#hud-stage", "#hud-hp"];
    for (const hud of hudIds) {
      assert(!boxesOverlap(mobileInGame.items[hud], mobileInGame.items["#game-canvas"]), `Mobile overlap: ${hud} overlaps #game-canvas`);
      for (const dp of dpadIds) {
        assert(!boxesOverlap(mobileInGame.items[hud], mobileInGame.items[dp]), `Mobile overlap: ${hud} overlaps ${dp}`);
      }
    }
    for (const dp of dpadIds) {
      assert(!boxesOverlap(mobileInGame.items["#game-canvas"], mobileInGame.items[dp]), `Mobile overlap: #game-canvas overlaps ${dp}`);
    }
    for (let i = 0; i < dpadIds.length; i++) {
      for (let j = i + 1; j < dpadIds.length; j++) {
        assert(!boxesOverlap(mobileInGame.items[dpadIds[i]], mobileInGame.items[dpadIds[j]]), `Mobile overlap: ${dpadIds[i]} overlaps ${dpadIds[j]}`);
      }
    }

    // Dispatch real pointerdown/pointerup on #dpad-up and verify player.y moves upward
    const beforeDpad = await getSnapshot(cdp);
    const dpadUpBox = mobileInGame.items["#dpad-up"];
    const dpadX = Math.round((dpadUpBox.left + dpadUpBox.right) / 2);
    const dpadY = Math.round((dpadUpBox.top + dpadUpBox.bottom) / 2);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: dpadX, y: dpadY, button: "none" });
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: dpadX, y: dpadY, button: "left", clickCount: 1 });
    await sleep(280);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: dpadX, y: dpadY, button: "left", clickCount: 1 });
    await sleep(50);
    const afterDpad = await getSnapshot(cdp);
    assert(afterDpad.player.y < beforeDpad.player.y - 5, `Expected #dpad-up pointer hold to move player.y up (before=${beforeDpad.player.y}, after=${afterDpad.player.y})`);
    recordPass("Mobile (390x844) Fit, Non-Overlap & D-Pad Pointer Move", `player.y ${beforeDpad.player.y.toFixed(1)} -> ${afterDpad.player.y.toFixed(1)}`);

    // =========================================================================
    // Reset cleanly to Desktop (1280x800) before Playthrough A
    // =========================================================================
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitUntil(
      async () => (await isVisible(cdp, "#btn-start")) && (await getSnapshot(cdp))?.state === "idle",
      10_000,
      60,
      "fresh desktop reload before Playthrough A"
    );

    // =========================================================================
    // Test 3: Playthrough A — Bad Path ("唔識行路 / 出地鐵閘門即停" + Violations)
    // =========================================================================
    const badRunLog = { reviveTriggered: false };
    await clickCenter(cdp, "#btn-start");
    await waitUntil(async () => (await getSnapshot(cdp))?.state === "playing", 5000, 40, "Playthrough A start");

    let snap = await getSnapshot(cdp);
    assert(snap.stageId === "mtr_gate", `Expected Stage 1 id 'mtr_gate', got '${snap.stageId}'`);

    // Move slightly up into [350, 500] (target y <= 480 && y >= 370)
    await setVirtualInput(cdp, 0, -1);
    await waitUntil(
      async () => {
        const s = await getSnapshot(cdp);
        return s && s.player.y <= 475;
      },
      3000,
      25,
      "enter mtr_gate choke zone"
    );
    await setVirtualInput(cdp, 0, 0);
    const stoppedSnap = await getSnapshot(cdp);
    assert(stoppedSnap.player.y <= 490 && stoppedSnap.player.y >= 370, `Expected player.y in [370, 490], got ${stoppedSnap.player.y}`);

    // Stop for ~2.2s to trigger gate-stop infraction
    await sleep(2250);
    const afterGateStop = await getSnapshot(cdp);
    assert(afterGateStop.hp < 100, `Expected hp < 100 after stopping at MTR gate, got ${afterGateStop.hp}`);
    assert(afterGateStop.score < 100, `Expected score < 100 after stopping at MTR gate, got ${afterGateStop.score}`);
    assert(hasInfractionData(afterGateStop.infractions), `Expected gate-stop infraction recorded, got ${JSON.stringify(afterGateStop.infractions)}`);

    // Clear Stage 1
    snap = await driveStage(cdp, 0, () => [0, -1], badRunLog);

    // Stage 2 (floor_arrows): move into left contra-flow lane (x < 220) and walk up
    assert(snap.stageId === "floor_arrows" || snap.stageIndex === 1, `Expected Stage 2 floor_arrows, got ${snap.stageId}`);
    snap = await driveStage(cdp, 1, (s) => {
      if (s.player.x > 160) return [-1, -0.35];
      return [0, -1];
    }, badRunLog);

    // Stage 3 (middle_blocker): leave grey safe zone (y < 490), stay in center (x ~ 240) for > 1.2s, then walk up in center
    assert(snap.stageId === "middle_blocker" || snap.stageIndex === 2, `Expected Stage 3 middle_blocker, got ${snap.stageId}`);
    snap = await driveStage(cdp, 2, (s, elapsedMs) => {
      const dx = 240 - s.player.x;
      const ix = Math.abs(dx) > 6 ? Math.sign(dx) * 0.5 : 0;
      if (s.player.y >= 490) return [ix, -1];
      if (elapsedMs < 1900) return [ix, 0];
      return [ix, -1];
    }, badRunLog);

    // Stage 4 (s_curve): weave left/right across corridor
    assert(snap.stageId === "s_curve" || snap.stageIndex === 3, `Expected Stage 4 s_curve, got ${snap.stageId}`);
    let weaveDir = -1;
    snap = await driveStage(cdp, 3, (s, elapsedMs) => {
      if (s.player.x <= 155) weaveDir = 1;
      else if (s.player.x >= 325) weaveDir = -1;
      if (elapsedMs > 5500) return [0, -1];
      return [weaveDir, -0.38];
    }, badRunLog, 16_000);

    await waitUntil(
      async () => (await getSnapshot(cdp))?.state === "finished" && (await isVisible(cdp, "#overlay-result")),
      6000,
      50,
      "Playthrough A result overlay"
    );

    const badResult = await cdp.eval(`(() => {
      const overlay = document.getElementById('overlay-result');
      const title = document.getElementById('verdict-title')?.textContent?.trim() || '';
      const text = overlay?.innerText || '';
      const stageKeywords = ['出地鐵', '箭嘴', '三人', 'S 形', 'S形', 'mtr_gate', 'floor_arrows', 'middle_blocker', 's_curve'];
      const stageMatches = [
        /地鐵|閘門|mtr_gate/.test(text),
        /箭嘴|逆行|逆線|floor_arrows/.test(text),
        /三人|中間|擋路|middle_blocker/.test(text),
        /S\s*形|直線|飄移|s_curve/.test(text),
      ].filter(Boolean).length;
      return { title, text, stageMatches };
    })()`);

    const badSnap = await getSnapshot(cdp);
    assert(
      /強差人意|石獅子|路障/.test(badResult.title),
      `Expected sarcastic low-tier verdict in #verdict-title, got '${badResult.title}' (score=${badSnap.score})`
    );
    assert(badResult.stageMatches === 4, `Expected all 4 stage entries in #overlay-result, matched ${badResult.stageMatches}/4`);
    recordPass(
      "Playthrough A — Bad Path & Verdict",
      `verdict="${badResult.title}", score=${badSnap.score}, reviveTriggered=${badRunLog.reviveTriggered}`
    );

    // =========================================================================
    // Test 4: Playthrough B — Good Path ("識行路" -> Replay)
    // =========================================================================
    await clickCenter(cdp, "#btn-replay");

    // Wait for optional Interstitial ad (#modal-ad) to complete/close and new run to start
    await waitUntil(
      async () => {
        const modalOpen = await isVisible(cdp, "#modal-ad");
        if (modalOpen) {
          const countdownText = await cdp.eval(`document.querySelector('#ad-countdown')?.textContent?.trim() || ''`);
          if (/^0\b|完成|close|關閉|跳過/i.test(countdownText) || countdownText === "0s" || countdownText === "0") {
            await clickIfVisible(cdp, "#btn-ad-close");
          }
          return false;
        }
        const s = await getSnapshot(cdp);
        return s && s.state === "playing" && s.stageIndex === 0;
      },
      10_000,
      60,
      "replay start after optional interstitial"
    );

    const goodRunLog = { reviveTriggered: false };
    snap = await getSnapshot(cdp);
    assert(snap.hp === 100 && snap.score === 100, `Expected reset hp=100, score=100 on replay, got hp=${snap.hp}, score=${snap.score}`);

    // Stage 1 (mtr_gate): immediately walk straight up past y < 350 to goal
    snap = await driveStage(cdp, 0, () => [0, -1], goodRunLog);

    // Stage 2 (floor_arrows): walk straight up in right lane (x >= 240)
    assert(snap.stageId === "floor_arrows" || snap.stageIndex === 1, `Expected Stage 2 on good run, got ${snap.stageId}`);
    snap = await driveStage(cdp, 1, (s) => {
      if (s.player.x < 300) return [0.7, -0.7];
      return [0, -1];
    }, goodRunLog);

    // Stage 3 (middle_blocker): immediately move to right side lane (x > 310) and walk up
    assert(snap.stageId === "middle_blocker" || snap.stageIndex === 2, `Expected Stage 3 on good run, got ${snap.stageId}`);
    snap = await driveStage(cdp, 2, (s) => {
      if (s.player.x < 330) return [1, -0.35];
      return [0, -1];
    }, goodRunLog);

    // Stage 4 (s_curve): walk straight up near x = 240
    assert(snap.stageId === "s_curve" || snap.stageIndex === 3, `Expected Stage 4 on good run, got ${snap.stageId}`);
    snap = await driveStage(cdp, 3, (s) => {
      const dx = 240 - s.player.x;
      if (Math.abs(dx) > 4) return [Math.max(-0.3, Math.min(0.3, dx / 20)), -1];
      return [0, -1];
    }, goodRunLog);

    await waitUntil(
      async () => (await getSnapshot(cdp))?.state === "finished" && (await isVisible(cdp, "#overlay-result")),
      6000,
      50,
      "Playthrough B result overlay"
    );

    const goodSnap = await getSnapshot(cdp);
    const goodTitle = await cdp.eval(`document.getElementById('verdict-title')?.textContent?.trim() || ''`);
    assert(goodSnap.score >= 90, `Expected score >= 90 on clean run, got ${goodSnap.score}`);
    assert(goodTitle.includes("模範香港行人"), `Expected '模範香港行人' verdict on clean run, got '${goodTitle}'`);
    recordPass("Playthrough B — Good Path & Replay", `verdict="${goodTitle}", score=${goodSnap.score}`);

    // =========================================================================
    // Test 5: Ad Inspector Drawer Check
    // =========================================================================
    const adMetrics = await getAdMetrics(cdp);
    assert(adMetrics && adMetrics.rewardedCount >= 1, `Expected rewardedCount >= 1 in getAdMetrics(), got ${JSON.stringify(adMetrics)}`);

    await clickCenter(cdp, "#btn-toggle-ads");
    await waitUntil(() => isVisible(cdp, "#drawer-ads"), 3000, 40, "#drawer-ads visible");
    const drawerText = await cdp.eval(`document.getElementById('drawer-ads')?.innerText?.trim() || ''`);
    assert(drawerText.length > 0, "Expected #drawer-ads to have non-empty content");
    assert(
      drawerText.includes(String(adMetrics.rewardedCount)),
      `Expected #drawer-ads to display rewardedCount (${adMetrics.rewardedCount}), got: ${drawerText.slice(0, 200)}`
    );
    recordPass("Ad Inspector Drawer", `rewardedCount=${adMetrics.rewardedCount}, interstitialCount=${adMetrics.interstitialCount}`);

    // =========================================================================
    // Test 6: Zero Console/Page/Network Errors
    // =========================================================================
    assert(consoleErrors.length === 0, `Console errors detected (${consoleErrors.length}): ${consoleErrors.join(" | ")}`);
    assert(pageErrors.length === 0, `Uncaught page exceptions (${pageErrors.length}): ${pageErrors.join(" | ")}`);
    assert(networkErrors.length === 0, `Network >=400 / failed requests (${networkErrors.length}): ${networkErrors.join(" | ")}`);
    recordPass("Zero Console/Page/Network Errors", `0 errors across all runs (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } finally {
    if (cdp) cdp.close();
    if (chrome) {
      try {
        chrome.kill("SIGTERM");
      } catch {}
    }
    try {
      server.kill("SIGTERM");
    } catch {}
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

const hardTimer = setTimeout(() => {
  console.error(`[FAIL] Hard runner timeout (${HARD_TIMEOUT_MS / 1000}s) exceeded`);
  process.exit(1);
}, HARD_TIMEOUT_MS);
hardTimer.unref();

runTests()
  .then(() => {
    clearTimeout(hardTimer);
    console.log("ALL E2E ACCEPTANCE CHECKS PASSED");
    process.exit(0);
  })
  .catch((err) => {
    clearTimeout(hardTimer);
    console.error(`[FAIL] ${err?.stack || err}`);
    process.exit(1);
  });
