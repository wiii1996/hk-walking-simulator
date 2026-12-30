import { createAudioManager } from './audio.js';
import { evaluateVerdict } from './scenarios.js';
import { createGameEngine } from './engine.js';
import { createAdSimulator } from './ads_sim.js';
import { createUI } from './ui.js';

const canvas = document.getElementById('game-canvas');
const audioManager = createAudioManager();

let ui = null;

const engine = createGameEngine(
  canvas,
  {
    onStateChange: (stateOrSnap) => {
      const snap = engine.getSnapshot();
      const nextState = typeof stateOrSnap === 'string' ? stateOrSnap : (stateOrSnap?.state ?? snap.state);
      ui?.syncOverlayForState(nextState);
      ui?.updateHud(snap);
    },
    onHudUpdate: (snap) => {
      ui?.updateHud(snap ?? engine.getSnapshot());
    },
    onStageClear: (info) => {
      ui?.showStageClear(info);
    },
    onRevivePrompt: (snap) => {
      ui?.showRevivePrompt(snap ?? engine.getSnapshot());
    },
    onFinish: (runResult) => {
      ui?.renderResultCard(runResult);
    },
    onLightboxClick: (box) => {
      ui?.openLightboxModal(box);
    },
  },
  { audioManager }
);

const adSim = createAdSimulator({
  onPause: () => engine.pause(),
  onResume: () => engine.resume(),
  onMetricUpdate: (metrics) => ui?.renderAdMetrics(metrics),
});

ui = createUI({
  engine,
  adSim,
  audioManager,
  evaluateVerdict,
});

ui.updateHud(engine.getSnapshot());

window.__WALK_SIM__ = {
  getSnapshot: () => engine.getSnapshot(),
  getAdMetrics: () => adSim.getMetrics(),
  setVirtualInput: (ix, iy) => engine.setVirtualInput(ix, iy),
};
