// SUNDIAL PLOT — input.js
// Keyboard + mouse: click-to-walk-and-act, direct WASD movement, hotkeys,
// and hover tracking. Every action flows through the simulation module.

import { PLOTS, BARREL, WALK_SPEED, BED_POSITIONS, BED_W, BED_H } from './config.js';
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
      // Face the plot being watered so the can + arc read on the plot side.
      state.gardener.facing = PLOTS[plotId].cx >= state.gardener.x ? 1 : -1;
      // Rev 20: pour lasts 1.5 s (was 0.6 s). The watering arc is the cover
      // shot's hero focal, and a Playwright screenshot of this page takes
      // 0.67-0.93 s — longer than the old pour — so the capture's frame
      // landed after the pour ended and the arc was missing from shot 01
      // (verified twice). 1.5 s keeps the arc on screen through the whole
      // detection + screenshot chain, and reads better in real play too:
      // the player actually sees the water fan. No ledger impact — the
      // pour still waters the same plot, same amounts; only the animation
      // beat is longer. The day does not advance on a timer.
      state.gardener.pouring = 1.5;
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

  // Where the gardener stands to act on a plot (Rev 9): the nearest point
  // on the bed's rim / gravel path, never the plot centre. The old target
  // (plot.cx, plot.cy + 44) put the gardener's feet inside the wet bed, so
  // Shot 1 read as the gardener standing in the soil. Candidates: the
  // south rim (front of the bed, preferred — a 30 px preference bonus so
  // the gardener works the bed from its front path), the north rim (only
  // for the south beds — the north beds' north edge is the stone wall /
  // HUD, no standing room), and the east / west rims (centre gap / left
  // margin, no bonus). The gardener's feet land ~18 px outside the bed
  // frame, body on the gravel, tool + water arc still reaching the plot.
  // Watering from the south rim put the plot ABOVE the spout, so the arc
  // rose up-left to the plot centre (Rev 9 cover bug). Water from the
  // nearest side rim at the plot's height instead, so the stream falls
  // down-right onto the soil.
  // Margin-aware stance (Rev 11): the west rim of the west beds sits at
  // x = 26, only ~30 px from the viewport edge — the gardener's hat brim
  // (24 px) clipped off the canvas in Shots 2/4 and stood on the potted
  // wall ivy. For leftmost-column plots (plot.x < 120) never use the west
  // rim: water from the east central path instead, so the stream still
  // falls down-left onto the soil at plot height.
  function waterRimPoint(plot) {
    const bed = BED_POSITIONS[plot.bed];
    const east = { x: bed.x + BED_W + 18, y: plot.cy };
    if (plot.x < 120) return east;
    // Rev 13: centre the gardener in the 72 px inter-bed gap. The Rev 12
    // pixel probe showed the old west rim (bed.x - 18) put the 49 px hat
    // brim 27 px clear of the west bed but overlapping the east bed's left
    // rail by ~6 px (brim 634–682 vs Bed 2 rail from 672) — the overlap
    // was on the east side, not the west. Gap centre (bed.x - 36) clears
    // both rails by ~8 px, so the brim never touches either cedar border.
    const west = { x: bed.x - 36, y: plot.cy };
    return Math.abs(plot.cx - west.x) <= Math.abs(plot.cx - east.x) ? west : east;
  }

  function rimPoint(plot) {
    const bed = BED_POSITIONS[plot.bed];
    const cands = [
      { x: plot.cx, y: bed.y + BED_H + 2, d: (bed.y + BED_H + 2 - plot.cy) - 30 },
      { x: bed.x + BED_W + 18, y: plot.cy, d: Math.abs(plot.cx - (bed.x + BED_W + 18)) },
    ];
    // Rev 11: same margin rule as waterRimPoint — the west rim of the
    // west beds (x = 26) clips the hat off the viewport edge.
    if (plot.x >= 120) {
      cands.push({ x: bed.x - 18, y: plot.cy, d: Math.abs(plot.cx - (bed.x - 18)) });
    }
    if (bed.y >= 90) {
      cands.push({ x: plot.cx, y: bed.y - 18, d: Math.abs(plot.cy - (bed.y - 18)) });
    }
    cands.sort((a, b) => a.d - b.d);
    return cands[0];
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
        const rim = state.selected === 'water' ? waterRimPoint(plot) : rimPoint(plot);
        walkTo(state, rim.x, rim.y, hit.id, 'plot');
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
        // Act on the nearest plot within reach (Rev 9: measured to the
        // plot centre — the gardener now stands on the bed rim, up to
        // ~190 px from the far row's centre, not on the plot itself).
        const g = state.gardener;
        let best = null; let bestD = 200;
        for (const p of PLOTS) {
          const d = Math.hypot(p.cx - g.x, p.cy - g.y);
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
