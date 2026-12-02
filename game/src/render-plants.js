// SUNDIAL PLOT — render-plants.js
// Recognizable 4-stage botanical silhouettes per crop, the gardener avatar
// holding the tilted copper watering can with its water arc, and the
// floating harvest popups. All procedural Canvas 2D — no image assets.

import { PALETTE, PLOT_W, PLOT_H } from './config.js';
import { cropById, growthStage, isRipe } from './crops.js';
import { mulberry32 } from './state.js';

// Stage heights (px) per stage, relative to the plot centre.
// Rev 20: canopy scale-up — mature canopies read ~1.4x bigger at thumbnail
// scale: heights x1.2 (clamped so heads stay inside the plot), span x~1.3,
// one extra sub-plant per mature cluster, leaves and heads ~1.35x.
const STAGE_H = [16, 30, 46, 62];
const CANOPY_H = 1.2;

function leaf(ctx, x, y, len, ang, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.6, y + Math.sin(ang) * len * 0.6 - 4, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
  ctx.stroke();
}

function stem(ctx, x, yBase, h, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, yBase);
  ctx.quadraticCurveTo(x + 3, yBase - h * 0.6, x, yBase - h);
  ctx.stroke();
}

// Deterministic sub-plant layout (Rev 13): stem positions, heights and the
export function subPlantLayout(plot) {
  const crop = cropById(plot.crop);
  const stage = growthStage(crop, plot.grown);
  const ripe = isRipe(crop, plot.grown);
  const rng = mulberry32(plot.id * 7919 + 13);
  const n = stage === 0 ? 3 : stage === 1 ? 4 : crop.id === 'sunflower' ? 4 : 5;
  const span = PLOT_W * (0.72 + rng() * 0.20);
  const baseY = plot.cy + 34;
  const plants = [];
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * (span / Math.max(n - 1, 1));
    const jitter = (rng() - 0.5) * 10;
    const hScale = 0.82 + rng() * 0.3;
    // Clamped at 83: heads stay inside the plot (head at plot.y + 2), so
    // the taller canopies never grow into the plot above.
    const h = Math.min((STAGE_H[stage] * CANOPY_H + (ripe ? 6 : 0)) * hScale, 83);
    const yJit = (i % 2 === 0 ? 1 : -1) * (6 + rng() * 2); // alternating ±6–8 px stagger (Rev 12)
    // Rev 21: clamp the stem base inside the plot — outer sub-plants
    // spilled past the bed frame (Rev 20 tomato bush over Bed 4).
    const bx = Math.min(Math.max(plot.cx + off + jitter, plot.cx - PLOT_W / 2 + 18), plot.cx + PLOT_W / 2 - 18);
    plants.push({ bx, by: baseY - yJit, h, tilt: (rng() - 0.5) * 0.14 });
  }
  return { span, plants, stage };
}

// Centre bloom position of a plot's flower head (Rev 13): the exact head
export function bloomHead(plot) {
  if (!plot.crop) return null;
  const { plants, stage } = subPlantLayout(plot);
  if (stage < 1) return null;
  const c = plants[Math.floor((plants.length - 1) / 2)];
  return { x: c.bx, y: c.by - c.h };
}

// Best bloom anchor for one species (Rev 14): the highest-stage plot of
export function bestBloomHead(plots, geo, cropId, preferHalf = null) {
  let best = null;
  for (const p of plots) {
    if (p.crop !== cropId) continue;
    const stage = growthStage(cropById(cropId), p.grown);
    if (stage < 1) continue;
    const onHalf = preferHalf !== null && (geo[p.id].x < 640) === (preferHalf === 'left');
    if (!best || stage > best.stage || (stage === best.stage && onHalf && !best.onHalf)) best = { id: p.id, stage, onHalf };
  }
  return best ? bloomHead({ ...plots[best.id], cx: geo[best.id].cx, cy: geo[best.id].cy }) : null;
}

export function drawPlant(ctx, plot, state, t) {
  if (!plot.crop) return;
  const crop = cropById(plot.crop);
  const stage = growthStage(crop, plot.grown);
  const ripe = isRipe(crop, plot.grown);
  const cx = plot.cx;
  const baseY = plot.cy + 34;
  const dusk = state.phase === 'ledger' || state.phase === 'festival';
  // Rev 23: seed-row marker on seedling plots — a tilted stake with
  // a crop-coloured dot at the plot's top-left edge.
  if (stage === 0) drawSeedMarker(ctx, plot, crop);
  // A lush cluster, not one skinny stem: 3–5 sub-plants spread across
  const { span, plants } = subPlantLayout(plot);
  // Pea trellis (Rev 8): one bamboo lattice per plot, behind the vines —
  // Rev 7 peas read as evenly spaced thin vertical stems with no support.
  if (crop.id === 'pea' && stage >= 1) {
    const hMax = Math.min((STAGE_H[stage] * CANOPY_H + (ripe ? 6 : 0)) * 1.12, 81);
    drawPeaTrellis(ctx, cx, baseY, span, hMax);
  }
  // Leafy cushion under marigolds (Rev 11): the heads sat on 3 sparse
  // vertical stems with wide bare gaps — a low rosette of broad leaves
  // fills the plot base so the bed reads lush at thumbnail scale.
  // Rev 20: 6 broader leaves (was 4) for a denser cushion.
  if (crop.id === 'marigold' && stage >= 1) {
    const crng = mulberry32(plot.id * 331 + 7);
    for (let k = 0; k < 6; k++) {
      const lx = cx - span / 2 + (k + 0.5) * (span / 6) + (crng() - 0.5) * 8;
      ctx.fillStyle = k % 2 ? '#5a8a42' : crop.leaf;
      ctx.beginPath(); ctx.ellipse(lx, baseY - 2 - crng() * 5, 16, 6, (crng() - 0.5) * 0.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (let i = 0; i < plants.length; i++) {
    const { bx, by, h, tilt } = plants[i];
    // Per-sub-plant contact shadow (Rev 13): a soft shadow tucked directly
    const shx = dusk ? bx + 5 : bx;
    const sg = ctx.createRadialGradient(shx, by + 3, 1, shx, by + 3, 12);
    sg.addColorStop(0, dusk ? 'rgba(40,25,10,0.40)' : 'rgba(40,25,10,0.30)');
    sg.addColorStop(1, 'rgba(40,25,10,0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.ellipse(shx, by + 3, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(tilt);
    drawSinglePlant(ctx, crop, stage, ripe, 0, 0, h, t, plot.id * 10 + i, dusk);
    ctx.restore();
  }
}

function drawPeaTrellis(ctx, cx, baseY, span, hMax) {
  const half = span / 2 + 8;
  const top = baseY - hMax - 8;
  // Weathered bamboo uprights + twine cross-ties (Rev 10: the lemon-yellow
  // #c9a227 wires read as glowing neon fence against the cedar beds).
  ctx.strokeStyle = '#A88052';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(cx - half, baseY); ctx.lineTo(cx - half, top); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + half, baseY); ctx.lineTo(cx + half, top); ctx.stroke();
  ctx.strokeStyle = '#8C653B';
  ctx.lineWidth = 1.5;
  for (const fy of [baseY - hMax * 0.25, baseY - hMax * 0.55, baseY - hMax * 0.85]) {
    ctx.beginPath(); ctx.moveTo(cx - half, fy); ctx.lineTo(cx + half, fy); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(cx - half, baseY - hMax * 0.55); ctx.lineTo(cx + half, baseY - hMax * 0.85); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + half, baseY - hMax * 0.55); ctx.lineTo(cx - half, baseY - hMax * 0.85); ctx.stroke();
  // Climbing tendrils + white pea blossoms woven along the lattice.
  const trng = mulberry32(Math.round(cx * 7 + baseY));
  ctx.strokeStyle = '#4e7a3a';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 3; k++) {
    const tx0 = cx - half + 8 + trng() * (span - 8);
    const ty0 = baseY - hMax * (0.2 + trng() * 0.6);
    ctx.beginPath(); ctx.moveTo(tx0, ty0);
    ctx.quadraticCurveTo(tx0 + 6, ty0 - 6, tx0 + 2, ty0 - 12); ctx.stroke();
  }
  for (let k = 0; k < 2; k++) {
    const bx = cx - half + 14 + trng() * (span - 20);
    const by = baseY - hMax * (0.3 + trng() * 0.5);
    ctx.fillStyle = '#f6ead0';
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(bx + Math.cos(a) * 2.5, by + Math.sin(a) * 2.5, 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#d4af37';
    ctx.beginPath(); ctx.arc(bx, by, 1.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSinglePlant(ctx, crop, stage, ripe, x, baseY, h, t, seed, dusk) {
  const sway = Math.sin(t * 1.2 + seed * 1.7) * (stage >= 2 ? 2 : 1);
  stem(ctx, x + sway * 0.3, baseY, h, crop.leaf);
  if (stage === 0) {
    leaf(ctx, x, baseY - 8, 12, -2.4, crop.leaf);
    leaf(ctx, x, baseY - 8, 12, -0.7, crop.leaf);
    return;
  }
  // Rev 20: mature leaves ~1.35x longer, so the canopy reads denser.
  const L = stage >= 2 ? 1.35 : 1;
  // Extra under-leaf layer (darker) for a fuller, denser silhouette.
  leaf(ctx, x, baseY - h * 0.5, 13 * L, -2.7, '#2f4d24');
  leaf(ctx, x, baseY - h * 0.5, 13 * L, -0.4, '#2f4d24');
  leaf(ctx, x, baseY - h * 0.4, 16 * L, -2.5, crop.leaf);
  leaf(ctx, x, baseY - h * 0.4, 16 * L, -0.6, crop.leaf);
  if (stage >= 1) {
    leaf(ctx, x, baseY - h * 0.6, 15 * L, -2.9, crop.leaf);
    leaf(ctx, x, baseY - h * 0.6, 15 * L, -0.25, crop.leaf);
  }
  if (stage >= 2) {
    leaf(ctx, x, baseY - h * 0.8, 14 * L, -2.2, crop.leaf);
    leaf(ctx, x, baseY - h * 0.8, 14 * L, -0.9, crop.leaf);
    // Lighter top leaves for multi-part botanical depth at thumbnail scale.
    leaf(ctx, x, baseY - h * 0.95, 12 * L, -2.6, '#7fae56');
    leaf(ctx, x, baseY - h * 0.95, 12 * L, -0.5, '#7fae56');
    // Sunlit top highlight (Rev 6): a pale-gold leaf on the sun side.
    leaf(ctx, x, baseY - h * 0.95, 10 * L, -0.5, '#e6cf7e');
  }
  drawCropHead(ctx, crop, stage, ripe, x + sway, baseY - h, t, seed, h, dusk);
}

// Rev 23: tilted wooden seed-row marker (stage-0 plots only) —
// stake at the plot's top-left edge, clear of the sprouts below.
function drawSeedMarker(ctx, plot, crop) {
  // Left edge from the centre: state plots carry cx/cy only (no x/y).
  const mx = plot.cx - PLOT_W / 2 + 13, my = plot.cy - PLOT_H / 2 + 42;
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(-0.2);
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(-3.5, -26, 7, 26);
  ctx.fillStyle = '#a8845c';
  ctx.fillRect(-3.5, -26, 7, 3);
  ctx.fillStyle = crop.color;
  ctx.beginPath(); ctx.arc(0, -19, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Warm sunlit rim, upper-left edge (morning only).
function rimLight(ctx, x, y, rx, ry) {
  ctx.strokeStyle = 'rgba(255,205,110,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, Math.PI * 1.02, Math.PI * 1.48); ctx.stroke();
}

function drawCropHead(ctx, crop, stage, ripe, x, y, t, id, h, dusk) {
  // h is the stem height: local y = 0 is the head, local y = h is the soil line.
  const sway = Math.sin(t * 1.5 + id) * 1.5;
  ctx.save();
  ctx.translate(x + sway, y);
  switch (crop.id) {
    case 'radish': {
      // Right-side up (Rev 8): the red bulb sits half-nestled in the soil
      ctx.fillStyle = '#4a3220';
      ctx.beginPath(); ctx.ellipse(0, h + 3, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = crop.color;
      ctx.beginPath(); ctx.ellipse(0, h - 4, 12, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8a7a';
      ctx.beginPath(); ctx.ellipse(-3, h - 7, 4, 3, -0.4, 0, Math.PI * 2); ctx.fill();
      if (ripe) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-4, h - 5, 3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff2e0'; ctx.beginPath(); ctx.arc(3, h - 8, 1.4, 0, Math.PI * 2); ctx.fill(); }
      // Fuller scalloped rosette (Rev 10): 5 broad filled leaves fanning
      ctx.fillStyle = '#2f4d24';
      ctx.beginPath(); ctx.ellipse(-11, 1, 7, 5, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(11, 1, 7, 5, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = crop.leaf;
      for (const [la, ll] of [[-1.1, 20], [-0.55, 23], [0, 24], [0.55, 23], [1.1, 20]]) {
        ctx.beginPath();
        ctx.ellipse(Math.sin(la) * ll * 0.45, 2 - Math.cos(la) * ll * 0.55, 5, ll * 0.5, la, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#7fae56';
      ctx.beginPath(); ctx.ellipse(0, -14, 4, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e6cf7e';
      ctx.beginPath(); ctx.ellipse(0, -20, 2.5, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      if (!dusk) rimLight(ctx, 0, -8, 12, 10);
      break;
    }
    case 'marigold': {
      // Ruffled saffron pom-pom, bigger when ripe.
      const r = ripe ? 19 : 14;
      ctx.fillStyle = crop.bloom;
      for (let p = 0; p < 12; p++) {
        const a = (p / 12) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, r * 0.55, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#f2a541';
      for (let p = 0; p < 6; p++) {
        const a = ((p + 0.5) / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = crop.color;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a2e00';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
      if (stage >= 2) { ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.25, 1.8, 0, Math.PI * 2); ctx.fill(); }
      const r2 = r * 0.55;
      ctx.fillStyle = crop.bloom;
      ctx.beginPath(); ctx.arc(11, 6, r2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = crop.color;
      ctx.beginPath(); ctx.arc(11, 6, r2 * 0.6, 0, Math.PI * 2); ctx.fill();
      if (!dusk) rimLight(ctx, 0, 0, r + 1.5, r + 1.5);
      break;
    }
    case 'pea': {
      // Climbing vine with hanging pods.
      ctx.fillStyle = '#2f4d24';
      ctx.beginPath(); ctx.ellipse(0, -8, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = crop.leaf; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(10, -14, 4, -26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-10, -12, -4, -24); ctx.stroke();
      const pods = ripe ? 3 : stage >= 2 ? 2 : 1;
      ctx.fillStyle = crop.color;
      for (let p = 0; p < pods; p++) {
        const px = (p - 1) * 11;
        ctx.beginPath(); ctx.ellipse(px, -8 + p * 3, 6, 13, 0.15 * p, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#7fae56';
      ctx.beginPath(); ctx.ellipse(-10, -17, 5, 3, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(10, -17, 5, 3, 0.6, 0, Math.PI * 2); ctx.fill();
      if (!dusk) rimLight(ctx, 0, -10, 12, 12);
      break;
    }
    case 'carrot': {
      // Feathery tops (Rev 20: ~1.3x longer fronds); orange shoulders push
      // out of the soil when ripe.
      ctx.fillStyle = '#2f4d24';
      ctx.beginPath(); ctx.ellipse(0, -9, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = crop.leaf; ctx.lineWidth = 2;
      for (let f = -2; f <= 2; f++) {
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(f * 6, -15, f * 10, -25 - Math.abs(f) * 2); ctx.stroke();
      }
      ctx.strokeStyle = '#7fae56';
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(-15, -14, -21, -27); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(15, -14, 21, -27); ctx.stroke();
      if (stage >= 2) {
        ctx.fillStyle = crop.color;
        ctx.beginPath(); ctx.ellipse(0, 18, ripe ? 13 : 8, ripe ? 9 : 6, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (!dusk) rimLight(ctx, 0, -16, 10, 8);
      break;
    }
    case 'tomato': {
      // Wide mounded serrated bush on short wooden stakes (Rev 8): Rev 7
      // tomatoes read as evenly spaced thin vertical stems.
      ctx.strokeStyle = '#8a5a33';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-17, h); ctx.lineTo(-17, -2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(17, h); ctx.lineTo(17, -2); ctx.stroke();
      const my = h * 0.3;
      const mound = (dx, dy, rx, ry, col) => {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(dx, my + dy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      };
      mound(-11, 6, 16, 10, '#2f4d24');
      mound(11, 6, 16, 10, '#2f4d24');
      mound(0, 0, 20, 11, crop.leaf);
      mound(-8, -6, 12, 7, '#5a8a42');
      mound(8, -6, 12, 7, '#5a8a42');
      mound(0, -10, 11, 6, '#7fae56');
      const fruits = ripe ? 3 : stage >= 2 ? 2 : 1;
      for (let f = 0; f < fruits; f++) {
        const fx = (f - 1) * 11;
        const fy = my + 2 - (f % 2) * 7;
        ctx.fillStyle = crop.color;
        ctx.beginPath(); ctx.arc(fx, fy, ripe ? 8 : 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff8a7a';
        ctx.beginPath(); ctx.arc(fx - 2, fy - 2, 1.8, 0, Math.PI * 2); ctx.fill();
        if (ripe) { ctx.fillStyle = '#fff6e8'; ctx.beginPath(); ctx.arc(fx - 3.5, fy - 3.5, 1.6, 0, Math.PI * 2); ctx.fill(); }
      }
      if (!dusk) rimLight(ctx, 0, my, 21, 12);
      break;
    }
    case 'sunflower': {
      // Tall golden head, dark centre, broad upper leaves.
      const r = ripe ? 20 : 15;
      ctx.fillStyle = crop.leaf;
      ctx.beginPath(); ctx.ellipse(-14, 16, 12, 5, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(14, 16, 12, 5, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = crop.bloom;
      for (let p = 0; p < 12; p++) {
        const a = (p / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r, Math.sin(a) * r, 7, 3.5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#5a3a1a';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a6d2f';
      for (let d = 0; d < 6; d++) {
        const a = (d / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, 1.5, 0, Math.PI * 2); ctx.fill();
      }
      if (ripe || stage >= 1) { ctx.fillStyle = '#ffd970'; ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.28, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(-r * 0.1, -r * 0.38, 1.3, 0, Math.PI * 2); ctx.fill(); }
      if (!dusk) rimLight(ctx, 0, 0, r + 1.5, r + 1.5);
      break;
    }
    default: break;
  }
  ctx.restore();
}

// --- Gardener ---

export function drawGardener(ctx, state, t) {
  const g = state.gardener;
  const x = g.x, y = g.y;
  const bob = g.walking ? Math.sin(t * 10) * 2 : Math.sin(t * 2) * 0.8;
  const pouring = g.pouring > 0;
  const dir = g.facing >= 0 ? 1 : -1;
  const dusk = state.phase === 'ledger' || state.phase === 'festival';

  // Shadow (soft radial gradient), widened for the 1.35x figure.
  const gsh = ctx.createRadialGradient(x, y + 16, 2, x, y + 16, 30);
  gsh.addColorStop(0, 'rgba(40,25,10,0.34)');
  gsh.addColorStop(1, 'rgba(40,25,10,0)');
  ctx.fillStyle = gsh;
  ctx.beginPath(); ctx.ellipse(x, y + 16, 30, 9, 0, 0, Math.PI * 2); ctx.fill();

  // Storybook scale: the Rev 4 gardener read as a ~45 px penguin-like blob.
  const S = 1.35;
  ctx.save();
  ctx.translate(x, y + 16);
  ctx.scale(S, S);
  ctx.translate(-x, -(y + 16));

  // Legs (dark trousers) + feet.
  ctx.fillStyle = '#5a4632';
  ctx.fillRect(x - 7, y + 6 - bob, 5, 10);
  ctx.fillRect(x + 2, y + 6 - bob, 5, 10);
  ctx.fillStyle = '#5a3a1a';
  const step = g.walking ? Math.sin(t * 10) * 4 : 0;
  ctx.beginPath(); ctx.ellipse(x - 6 + step, y + 16, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 6 - step, y + 16, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
  // Shirt (linen) torso, with a dark figure/ground outline so the
  // gardener reads at 40–50% thumbnail.
  ctx.fillStyle = '#f6ead0';
  ctx.beginPath(); ctx.ellipse(x, y - 1 - bob, 12, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2B1C12';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y - 1 - bob, 12, 13, 0, 0, Math.PI * 2); ctx.stroke();
  // Sage-green apron (Rev 8): a trapezoid front panel with pocket and
  ctx.fillStyle = '#6b8f5e';
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 6 - bob);
  ctx.lineTo(x + 8, y - 6 - bob);
  ctx.lineTo(x + 10, y + 11 - bob);
  ctx.lineTo(x - 10, y + 11 - bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a5c2b';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#5a7d4e';
  ctx.fillRect(x - 5, y + 2 - bob, 10, 6);
  ctx.strokeStyle = '#6b8f5e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 7, y - 6 - bob); ctx.lineTo(x - 9, y - 12 - bob); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 7, y - 6 - bob); ctx.lineTo(x + 9, y - 12 - bob); ctx.stroke();
  // Arm reaching toward the held tool (on the facing side).
  ctx.strokeStyle = '#e8b98a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + dir * 9, y - 3 - bob); ctx.lineTo(x + dir * 16, y - 5 - bob); ctx.stroke();
  ctx.lineCap = 'butt';
  // Head + straw hat with a dark ribbon band and side bow.
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(x, y - 16 - bob, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2B1C12';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y - 16 - bob, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#c9a227';
  ctx.beginPath(); ctx.arc(x, y - 22 - bob, 8, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#5a3a1a';
  ctx.fillRect(x - 8, y - 24 - bob, 16, 3);
  ctx.beginPath(); ctx.arc(x - dir * 9, y - 22 - bob, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e3c878';
  ctx.beginPath(); ctx.ellipse(x, y - 20 - bob, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2B1C12';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(x, y - 20 - bob, 18, 5, 0, 0, Math.PI * 2); ctx.stroke();
  if (dusk) { // Rev 17: moonlight rim, upper-left brim, dusk
    ctx.strokeStyle = 'rgba(205,228,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y - 20 - bob, 17, 4, 0, Math.PI * 0.95, Math.PI * 1.5); ctx.stroke();
  }
  ctx.restore(); // end the 1.35x body scale

  // Held tool in front, on the facing side.
  const hx = x + dir * 19;
  const hy = y - 4 - bob;
  if (state.selected === 'water') drawWateringCan(ctx, hx, hy, pouring, dir, t, dusk);
  else if (state.selected === 'harvest') drawTrowel(ctx, hx, hy, dir);
  else if (state.selected === 'mulch') drawMulchBundle(ctx, hx, hy, dir);
  else drawSeedPacket(ctx, hx, hy, dir, state.selected.slice(5));

  // Water arc while pouring.
  if (pouring && g.pourTarget) {
    drawWaterArc(ctx, hx, hy, g.pourTarget.cx, g.pourTarget.cy, t, dir);
  }
}

function drawWateringCan(ctx, x, y, pouring, dir, t, dusk) {
  ctx.save();
  ctx.translate(x, y);
  // 1.25x so the can keeps pace with the 1.35x gardener body.
  ctx.scale(dir * 1.25, 1.25);
  // Tilt FORWARD when pouring so the spout dips down (Rev 7 tilted it
  // back, so the stream looped up over the gardener's head).
  ctx.rotate(pouring ? 0.45 : -0.12);
  // Trapezoid copper body: narrower top, wider base — not the old ellipse,
  // which read as an orange gourd.
  const grad = ctx.createLinearGradient(-14, -11, 14, 11);
  grad.addColorStop(0, '#e8a85c');
  grad.addColorStop(0.45, PALETTE.copper);
  grad.addColorStop(1, '#7a3f16');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-10, -10); ctx.lineTo(10, -10); ctx.lineTo(14, 10); ctx.lineTo(-14, 10);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#7a3f16';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (dusk) { // Rev 17: moonlight, upper-left top edge
    const lx = dir >= 0 ? -10 : 0, rx = dir >= 0 ? 0 : 10;
    ctx.strokeStyle = 'rgba(205,228,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(lx, -10); ctx.lineTo(rx, -10); ctx.stroke();
  }
  // Hammered-copper highlight + crisp specular streak.
  ctx.fillStyle = 'rgba(255,220,160,0.55)';
  ctx.beginPath(); ctx.ellipse(-4, -4, 7, 4, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-8, 5); ctx.lineTo(2, -7); ctx.stroke();
  // Arched loop handle on the back side.
  ctx.strokeStyle = '#6e4525';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(-10, -6);
  ctx.quadraticCurveTo(-24, -12, -22, 2);
  ctx.quadraticCurveTo(-21, 8, -13, 8);
  ctx.stroke();
  // Long angled spout with a brass rose (sprinkler holes).
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(11, -4); ctx.lineTo(30, -14); ctx.stroke();
  ctx.fillStyle = PALETTE.brass;
  ctx.beginPath(); ctx.arc(32, -15, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6d2f';
  for (let h = 0; h < 3; h++) {
    ctx.beginPath(); ctx.arc(30 + h * 2, -17 + h, 1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,240,200,0.95)';
  ctx.beginPath(); ctx.arc(32, -15, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawWaterArc(ctx, x, y, tx, ty, t, dir) {
  // Start at the rose tip of the tilted can (pour rotation puts it
  // ~42 px ahead of the can centre, at can height).
  const sx = x + dir * 42;
  const sy = y + 2;
  // The splash lands on the lower half of the target plot and the control
  ty += 26;
  const dx = tx - sx, dy = ty - sy;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len; // perpendicular (fan direction)
  // Three delicate diverging streams fanning out from the rose face
  // (Rev 11: a single straight cord + solid ring read as a glowing tether).
  // Rev 20: brighter, fuller spray — wider fan, thicker streams, bigger
  // droplets, plus a soft mist fan, so the watering focal reads at 256x160.
  const streams = [
    { off: -1, w: 2.5, a: 0.7 },
    { off: 0, w: 3, a: 0.95 },
    { off: 1, w: 2.5, a: 0.7 },
  ];
  for (const s of streams) {
    const ex = tx + px * s.off * 16;
    const ey = ty + py * s.off * 16;
    const cx = sx + dx * 0.35 + px * s.off * 13;
    const cy = (sy + ty) / 2 + 6 + Math.abs(s.off) * 3;
    ctx.strokeStyle = `rgba(180,220,255,${s.a})`;
    ctx.lineWidth = s.w;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    // Droplets along this stream's bezier (no upward lift — they fall).
    for (let i = 0; i < 6; i++) {
      const p = ((i / 6) + (t * 2.2 + s.off * 0.13) % (1 / 6)) % 1;
      const q = 1 - p;
      const ddx = q * q * sx + 2 * q * p * cx + p * p * ex;
      const ddy = q * q * sy + 2 * q * p * cy + p * p * ey;
      ctx.fillStyle = `rgba(120,190,235,${0.95 - p * 0.45})`;
      ctx.beginPath(); ctx.arc(ddx, ddy, 3.2 - p, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Soft mist fan over the splash point: a translucent white-blue glow
  // with glistening droplet highlights.
  const mist = ctx.createRadialGradient(tx, ty, 2, tx, ty, 26);
  mist.addColorStop(0, 'rgba(220,240,255,0.30)');
  mist.addColorStop(1, 'rgba(220,240,255,0)');
  ctx.fillStyle = mist;
  ctx.beginPath(); ctx.ellipse(tx, ty, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(240,248,255,0.85)';
  for (let m = 0; m < 4; m++) {
    const a = (m / 4) * Math.PI * 2 + t * 0.9;
    ctx.beginPath(); ctx.arc(tx + Math.cos(a) * 18, ty + Math.sin(a) * 7, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  // Thin white highlight on the central stream only.
  const ccx = sx + dx * 0.35;
  const ccy = (sy + ty) / 2 + 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 1);
  ctx.quadraticCurveTo(ccx, ccy - 1, tx, ty - 1);
  ctx.stroke();
  // Two soft translucent concentric splash ripples + tiny mist droplets
  const r1 = 7 + ((t * 22) % 12);
  ctx.strokeStyle = 'rgba(160,210,245,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(tx, ty, r1, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(160,210,245,0.22)';
  ctx.beginPath(); ctx.arc(tx, ty, r1 + 6, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(200,230,255,0.65)';
  for (let m = 0; m < 5; m++) {
    const a = (m / 5) * Math.PI * 2 + t * 0.7;
    const mr = 10 + (m % 3) * 4;
    ctx.beginPath(); ctx.arc(tx + Math.cos(a) * mr, ty + Math.sin(a) * mr * 0.5, 1.4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTrowel(ctx, x, y, dir) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.strokeStyle = '#8a6d4a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(6, -2); ctx.stroke();
  ctx.fillStyle = '#c0c8d0';
  ctx.beginPath(); ctx.ellipse(10, -5, 8, 4.5, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawMulchBundle(ctx, x, y, dir) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.strokeStyle = '#e3c878'; ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(i * 3, -8); ctx.lineTo(i * 4, 6); ctx.stroke();
  }
  ctx.restore();
}

function drawSeedPacket(ctx, x, y, dir, cropId) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.fillStyle = '#f6ead0';
  ctx.fillRect(-5, -10, 11, 15);
  ctx.strokeStyle = '#8a6d4a'; ctx.lineWidth = 1.5;
  ctx.strokeRect(-5, -10, 11, 15);
  ctx.fillStyle = '#3e7d32';
  ctx.beginPath(); ctx.arc(0, -3, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// --- Floating popups ---

export function drawPops(ctx, state) {
  ctx.textAlign = 'center';
  // Deterministic lane-stacking: pops whose centres are within 70px
  const cols = [];
  const laneOf = new Map();
  for (const pop of state.pops) {
    let col = cols.find((c) => Math.abs(c.x - pop.x) <= 70 && Math.abs(c.y - pop.y) <= 40);
    if (!col) { col = { x: pop.x, y: pop.y, n: 0 }; cols.push(col); }
    laneOf.set(pop, col.n);
    col.n += 1;
  }
  for (const pop of state.pops) {
    const alpha = Math.max(0, pop.ttl / pop.max);
    const rise = (1 - pop.ttl / pop.max) * 26;
    const lane = laneOf.get(pop) || 0;
    const y = pop.y - rise - lane * 24;
    ctx.font = 'bold 17px Georgia, serif';
    // Dark outline + light halo so the pop reads on dark wet soil, pale
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(43,28,18,0.85)';
    ctx.strokeText(pop.text, pop.x, y);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(246,234,208,0.95)';
    ctx.strokeText(pop.text, pop.x, y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, y);
    ctx.globalAlpha = 1;
  }
}
