// SUNDIAL PLOT — main.js
// Bootstrap: fixed 1280x720 stage, fixed-timestep update, render pass,
// and the window.__sundial debug hook the capture driver reads.

import { VIEW_W, VIEW_H, PLOTS, BARREL, weatherOf } from './config.js';
import { createGame, snapshot } from './state.js';
import { drawWorld, drawHover, drawLight } from './render-world.js';
import { drawPlant, drawGardener, drawPops } from './render-plants.js';
import { drawUI } from './ui.js';
import { attachInput, updateGardener } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const state = createGame();
const audio = createAudio();
const input = attachInput(canvas, state, audio);

const status = document.getElementById('status');
function announce() {
  if (!status) return;
  const w = weatherOf(state.day);
  status.textContent = `Sundial Plot, Day ${state.day} of 12, ${w.label}. Gold ${state.gold}. Water can ${state.canPours} of 8 pours.`;
}

// Debug hook for the deterministic capture driver: read-only state,
// geometry, and the ledger. The game never reads these back.
window.__sundial = {
  state: () => snapshot(state),
  geometry: () => ({
    view: { w: VIEW_W, h: VIEW_H },
    plots: PLOTS.map((p) => ({ id: p.id, x: p.x, y: p.y, w: p.w, h: p.h, cx: p.cx, cy: p.cy })),
    barrel: { ...BARREL },
    gardenerStart: { x: 640, y: 612 },
  }),
  version: 'sundial-plot-rev1',
};

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    tick(STEP);
    acc -= STEP;
    steps += 1;
  }
  render(now / 1000);
}

function tick(dt) {
  // Toast + popup lifetimes.
  if (state.toast) {
    state.toast.ttl -= dt;
    if (state.toast.ttl <= 0) state.toast = null;
  }
  for (let i = state.pops.length - 1; i >= 0; i--) {
    state.pops[i].ttl -= dt;
    if (state.pops[i].ttl <= 0) state.pops.splice(i, 1);
  }
  if (state.phase === 'morning') updateGardener(state, input, dt);
}

function render(t) {
  drawWorld(ctx, state, t);
  // Plants in bed order (back rows first so tall sunflowers overlap cleanly).
  const order = [...state.plots].sort((a, b) => a.cy - b.cy);
  for (const plot of order) {
    const p = PLOTS[plot.id];
    drawPlant(ctx, { ...plot, cx: p.cx, cy: p.cy }, state, t);
  }
  drawHover(ctx, state);
  drawGardener(ctx, state, t);
  drawPops(ctx, state);
  drawLight(ctx, state, t); // sunlight shafts + butterflies, over the garden
  drawUI(ctx, state, t);
}

announce();
setInterval(announce, 2000);
requestAnimationFrame(frame);
