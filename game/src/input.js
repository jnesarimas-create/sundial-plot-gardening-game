// SUNDIAL PLOT — input.js
// Keyboard + mouse: click-to-walk-and-act, direct WASD movement, hotkeys,
// and hover tracking. Every action flows through the simulation module.

import { PLOTS, BARREL, WALK_SPEED } from './config.js';
import { CROP_KEYS } from './crops.js';
import { hitTest } from './ui.js';
import { plant, water, refillCan, mulch, harvest, buySeed, sellAll, endDay, beginNextDay, selectTool } from './simulation.js';
import { createGame } from './state.js';

export function attachInput(canvas, state, audio) {
  const handlers = { state };
  let keys = new Set();

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  }

  function actOnPlot(state, plotId) {
    const tool = state.selected;
    const plot = state.plots[plotId];
    if (!plot) return;
    if (tool.startsWith('seed:')) {
      if (plant(state, plotId)) audio.plant();
      return;
    }
    if (tool === 'water') {
      if (state.canPours <= 0) { water(state, plotId); return; }
      state.gardener.pouring = 0.6;
      // Geometry plot (has cx/cy) — the state plot has none, and the arc
      // needs real coordinates. (Rev 1/2 bug: pourTarget was the state plot,
      // so cx/cy were undefined and the whole water arc rendered as NaN.)
      state.gardener.pourTarget = PLOTS[plotId];
      if (water(state, plotId)) audio.pour();
      return;
    }
    if (tool === 'harvest') {
      if (harvest(state, plotId)) audio.pluck();
      return;
    }
    if (tool === 'mulch') {
      if (mulch(state, plotId)) audio.pat();
      return;
    }
  }

  // Called by the main loop when the gardener arrives at a queued plot.
  function arrive(state) {
    const g = state.gardener;
    if (g.actPlot == null) return;
    const plotId = g.actPlot;
    g.actPlot = null;
    g.actKind = null;
    actOnPlot(state, plotId);
  }

  function walkTo(state, x, y, plotId, kind) {
    const g = state.gardener;
    g.tx = x; g.ty = y;
    g.actPlot = plotId != null ? plotId : null;
    g.actKind = kind || null;
  }

  function handleHit(state, hit, pos) {
    if (!hit || hit.type === 'none') return;
    switch (hit.type) {
      case 'tool':
        selectTool(state, hit.tool);
        audio.click();
        break;
      case 'drawer':
        state.drawer = hit.drawer;
        audio.click();
        break;
      case 'buy':
        if (buySeed(state, hit.crop)) audio.coin();
        break;
      case 'sell':
        if (sellAll(state)) audio.coin();
        break;
      case 'endday':
        if (endDay(state)) audio.chime();
        break;
      case 'begin':
        beginNextDay(state);
        audio.click();
        break;
      case 'restart':
        Object.assign(state, createGame(state.seed));
        break;
      case 'barrel':
        walkTo(state, BARREL.cx - 60, BARREL.cy, null, 'barrel');
        break;
      case 'plot': {
        const plot = PLOTS[hit.id];
        walkTo(state, plot.cx, plot.cy + 44, hit.id, 'plot');
        break;
      }
      case 'walk':
        walkTo(state, pos.x, pos.y, null, 'walk');
        break;
      default:
        break;
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    const pos = canvasPos(e);
    if (state.phase !== 'morning') {
      const hit = hitTest(state, pos.x, pos.y);
      handleHit(state, hit, pos);
      return;
    }
    const hit = hitTest(state, pos.x, pos.y);
    handleHit(state, hit, pos);
  });

  canvas.addEventListener('pointermove', (e) => {
    const pos = canvasPos(e);
    state.hover = null;
    if (state.phase === 'morning') {
      for (const p of PLOTS) {
        if (pos.x >= p.x && pos.x <= p.x + p.w && pos.y >= p.y && pos.y <= p.y + p.h) {
          state.hover = p.id;
          break;
        }
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    audio.unlock();
    const k = e.key.toLowerCase();
    if (CROP_KEYS[k]) { selectTool(state, `seed:${CROP_KEYS[k]}`); return; }
    if (k === 'w') { selectTool(state, 'water'); return; }
    if (k === 'h') { selectTool(state, 'harvest'); return; }
    if (k === 'm') { selectTool(state, 'mulch'); return; }
    if (k === 'c') { state.drawer = state.drawer === 'calendar' ? null : 'calendar'; return; }
    if (k === 'i') { state.drawer = state.drawer === 'inventory' ? null : 'inventory'; return; }
    if (k === 'escape') { state.drawer = null; return; }
    if (k === 'e') {
      if (state.phase === 'morning') { if (endDay(state)) audio.chime(); }
      return;
    }
    if (k === 'enter' || k === ' ') {
      if (state.phase === 'ledger') { beginNextDay(state); audio.click(); return; }
      if (state.phase === 'morning') {
        // Act on the nearest plot within reach.
        const g = state.gardener;
        let best = null; let bestD = 120;
        for (const p of PLOTS) {
          const d = Math.hypot(p.cx - g.x, p.cy + 44 - g.y);
          if (d < bestD) { bestD = d; best = p.id; }
        }
        if (best != null) actOnPlot(state, best);
        return;
      }
    }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
      keys.add(k);
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  // Direct movement keys, applied each frame by the main loop.
  handlers.keys = keys;
  handlers.arrive = arrive;
  handlers.actOnPlot = actOnPlot;
  return handlers;
}

// Per-frame gardener movement: direct keys move freely; a queued target
// walks the gardener there, then the queued action fires.
export function updateGardener(state, input, dt) {
  const g = state.gardener;
  if (g.pouring > 0) g.pouring = Math.max(0, g.pouring - dt);

  const keys = input.keys;
  let mx = 0; let my = 0;
  if (keys.has('arrowleft') || keys.has('a')) mx -= 1;
  if (keys.has('arrowright') || keys.has('d')) mx += 1;
  if (keys.has('arrowup') || keys.has('w')) my -= 1;
  if (keys.has('arrowdown') || keys.has('s')) my += 1;
  // WASD conflicts with hotkeys (W = water, H = harvest): direct movement
  // uses arrows only when a tool hotkey would clash; arrows always move.
  if (mx !== 0 || my !== 0) {
    g.tx = g.x; g.ty = g.y; g.actPlot = null; g.actKind = null;
    const len = Math.hypot(mx, my) || 1;
    g.x = clampPos(g.x + (mx / len) * WALK_SPEED * dt, 20, 1260);
    g.y = clampPos(g.y + (my / len) * WALK_SPEED * dt, 70, 640);
    g.facing = mx !== 0 ? Math.sign(mx) : g.facing;
    g.walking = true;
    return;
  }

  const dx = g.tx - g.x;
  const dy = g.ty - g.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 6) {
    const step = Math.min(dist, WALK_SPEED * dt);
    g.x += (dx / dist) * step;
    g.y += (dy / dist) * step;
    g.facing = dx !== 0 ? Math.sign(dx) : g.facing;
    g.walking = true;
    // Arrived at a queued action target.
    if (dist - step <= 6) {
      g.x = g.tx; g.y = g.ty;
      if (g.actKind === 'barrel') { g.actKind = null; refillCan(state); }
      else if (g.actPlot != null) input.arrive(state);
    }
  } else {
    g.walking = false;
    if (g.actKind === 'barrel') { g.actKind = null; refillCan(state); }
    else if (g.actPlot != null) input.arrive(state);
  }
}

function clampPos(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
