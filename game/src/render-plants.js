// SUNDIAL PLOT — render-plants.js
// Recognizable 4-stage botanical silhouettes per crop, the gardener avatar
// holding the tilted copper watering can with its water arc, and the
// floating harvest popups. All procedural Canvas 2D — no image assets.

import { PALETTE, PLOT_W } from './config.js';
import { cropById, growthStage, isRipe } from './crops.js';
import { mulberry32 } from './state.js';

// Stage heights (px) per stage, relative to the plot centre.
const STAGE_H = [16, 30, 46, 62];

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

export function drawPlant(ctx, plot, state, t) {
  if (!plot.crop) return;
  const crop = cropById(plot.crop);
  const stage = growthStage(crop, plot.grown);
  const ripe = isRipe(crop, plot.grown);
  const cx = plot.cx;
  const baseY = plot.cy + 34;
  const dusk = state.phase === 'ledger' || state.phase === 'festival';
  // A lush cluster, not one skinny stem: 3–5 sub-plants spread across
  // 55–70% of the 264 px plot width. Rev 4 drew a single ~40 px stem per
  // plot and left ~85–90% bare flat dirt — the primary pairwise bottleneck.
  const rng = mulberry32(plot.id * 7919 + 13);
  const n = stage === 0 ? 3 : stage === 1 ? 3 : crop.id === 'sunflower' ? 3 : 4;
  const span = PLOT_W * (0.55 + rng() * 0.15);
  // One wide soil shadow under the whole cluster — elongated eastward at
  // dusk, when the low sun throws long golden-hour shadows.
  const shCx = dusk ? cx + 18 : cx;
  const shRx = dusk ? span / 2 + 34 : span / 2 + 16;
  const sg = ctx.createRadialGradient(shCx, baseY + 4, 2, shCx, baseY + 4, shRx);
  sg.addColorStop(0, dusk ? 'rgba(40,25,10,0.42)' : 'rgba(40,25,10,0.32)');
  sg.addColorStop(1, 'rgba(40,25,10,0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.ellipse(shCx, baseY + 4, shRx, 8, 0, 0, Math.PI * 2); ctx.fill();
  // Pea trellis (Rev 8): one bamboo lattice per plot, behind the vines —
  // Rev 7 peas read as evenly spaced thin vertical stems with no support.
  if (crop.id === 'pea' && stage >= 1) {
    const hMax = (STAGE_H[stage] + (ripe ? 6 : 0)) * 1.12;
    drawPeaTrellis(ctx, cx, baseY, span, hMax);
  }
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * (span / Math.max(n - 1, 1));
    const jitter = (rng() - 0.5) * 10;
    const hScale = 0.82 + rng() * 0.3;
    const h = (STAGE_H[stage] + (ripe ? 6 : 0)) * hScale;
    const yJit = rng() * 12; // stagger the planting line so the cluster fills the plot vertically too
    const bx = cx + off + jitter;
    const by = baseY - yJit;
    // Per-sub-plant micro-variation (Rev 6): a small dark base shadow
    // grounding each stem, a slight lean so no two stems are parallel,
    // and a sunlit top highlight (drawn inside drawSinglePlant).
    ctx.fillStyle = 'rgba(40,25,10,0.28)';
    ctx.beginPath(); ctx.ellipse(bx, by + 2, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
    const tilt = (rng() - 0.5) * 0.14;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(tilt);
    drawSinglePlant(ctx, crop, stage, ripe, 0, 0, h, t, plot.id * 10 + i);
    ctx.restore();
  }
}

function drawPeaTrellis(ctx, cx, baseY, span, hMax) {
  const half = span / 2 + 8;
  const top = baseY - hMax - 8;
  ctx.strokeStyle = '#c9a227';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx - half, baseY); ctx.lineTo(cx - half, top); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + half, baseY); ctx.lineTo(cx + half, top); ctx.stroke();
  for (const fy of [baseY - hMax * 0.25, baseY - hMax * 0.55, baseY - hMax * 0.85]) {
    ctx.beginPath(); ctx.moveTo(cx - half, fy); ctx.lineTo(cx + half, fy); ctx.stroke();
  }
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(cx - half, baseY - hMax * 0.55); ctx.lineTo(cx + half, baseY - hMax * 0.85); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + half, baseY - hMax * 0.55); ctx.lineTo(cx - half, baseY - hMax * 0.85); ctx.stroke();
}

function drawSinglePlant(ctx, crop, stage, ripe, x, baseY, h, t, seed) {
  const sway = Math.sin(t * 1.2 + seed * 1.7) * (stage >= 2 ? 2 : 1);
  stem(ctx, x + sway * 0.3, baseY, h, crop.leaf);
  if (stage === 0) {
    leaf(ctx, x, baseY - 8, 12, -2.4, crop.leaf);
    leaf(ctx, x, baseY - 8, 12, -0.7, crop.leaf);
    return;
  }
  // Extra under-leaf layer (darker) for a fuller, denser silhouette.
  leaf(ctx, x, baseY - h * 0.5, 13, -2.7, '#2f4d24');
  leaf(ctx, x, baseY - h * 0.5, 13, -0.4, '#2f4d24');
  leaf(ctx, x, baseY - h * 0.4, 16, -2.5, crop.leaf);
  leaf(ctx, x, baseY - h * 0.4, 16, -0.6, crop.leaf);
  if (stage >= 1) {
    leaf(ctx, x, baseY - h * 0.6, 15, -2.9, crop.leaf);
    leaf(ctx, x, baseY - h * 0.6, 15, -0.25, crop.leaf);
  }
  if (stage >= 2) {
    leaf(ctx, x, baseY - h * 0.8, 14, -2.2, crop.leaf);
    leaf(ctx, x, baseY - h * 0.8, 14, -0.9, crop.leaf);
    // Lighter top leaves for multi-part botanical depth at thumbnail scale.
    leaf(ctx, x, baseY - h * 0.95, 12, -2.6, '#7fae56');
    leaf(ctx, x, baseY - h * 0.95, 12, -0.5, '#7fae56');
    // Sunlit top highlight (Rev 6): a pale-gold leaf on the sun side.
    leaf(ctx, x, baseY - h * 0.95, 10, -0.5, '#e6cf7e');
  }
  drawCropHead(ctx, crop, stage, ripe, x + sway, baseY - h, t, seed, h);
}

function drawCropHead(ctx, crop, stage, ripe, x, y, t, id, h) {
  // h is the stem height: local y = 0 is the head, local y = h is the soil line.
  const sway = Math.sin(t * 1.5 + id) * 1.5;
  ctx.save();
  ctx.translate(x + sway, y);
  switch (crop.id) {
    case 'radish': {
      // Right-side up (Rev 8): the red bulb sits half-nestled in the soil
      // line (local y = h) with pale root tips below it; the leafy top is
      // at the stem head. Rev 7 drew the bulb perched at the top of a tall
      // green stem — upside down.
      ctx.strokeStyle = '#f6ead0';
      ctx.lineWidth = 1.5;
      for (const [rx, rl] of [[-4, 8], [0, 11], [4, 7]]) {
        ctx.beginPath(); ctx.moveTo(rx, h + 2); ctx.lineTo(rx + 1, h + 2 + rl); ctx.stroke();
      }
      ctx.fillStyle = crop.color;
      ctx.beginPath(); ctx.ellipse(0, h - 4, 12, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8a7a';
      ctx.beginPath(); ctx.ellipse(-3, h - 7, 4, 3, -0.4, 0, Math.PI * 2); ctx.fill();
      if (ripe) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-4, h - 5, 2, 0, Math.PI * 2); ctx.fill(); }
      // Leafy tuft above the head.
      ctx.strokeStyle = crop.leaf;
      ctx.lineWidth = 2.5;
      for (const [lx, tip] of [[-6, -14], [0, -18], [6, -14]]) {
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(lx * 0.6, -8, lx, tip); ctx.stroke();
      }
      break;
    }
    case 'marigold': {
      // Fuller pom-pom bloom (Rev 8): 10 petals + a smaller secondary
      // bloom, bigger when ripe.
      const r = ripe ? 13 : 9;
      ctx.fillStyle = crop.bloom;
      for (let p = 0; p < 10; p++) {
        const a = (p / 10) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, r * 0.55, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = crop.color;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a2e00';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
      const r2 = r * 0.55;
      ctx.fillStyle = crop.bloom;
      ctx.beginPath(); ctx.arc(11, 6, r2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = crop.color;
      ctx.beginPath(); ctx.arc(11, 6, r2 * 0.6, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'pea': {
      // Climbing vine with hanging pods.
      ctx.strokeStyle = crop.leaf; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(10, -14, 4, -26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-10, -12, -4, -24); ctx.stroke();
      const pods = ripe ? 3 : stage >= 2 ? 2 : 1;
      ctx.fillStyle = crop.color;
      for (let p = 0; p < pods; p++) {
        const px = (p - 1) * 11;
        ctx.beginPath(); ctx.ellipse(px, -8 + p * 3, 5, 11, 0.15 * p, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'carrot': {
      // Feathery tops; orange shoulders push out of the soil when ripe.
      ctx.strokeStyle = crop.leaf; ctx.lineWidth = 2;
      for (let f = -2; f <= 2; f++) {
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(f * 5, -12, f * 8, -20 - Math.abs(f) * 2); ctx.stroke();
      }
      if (stage >= 2) {
        ctx.fillStyle = crop.color;
        ctx.beginPath(); ctx.ellipse(0, 18, ripe ? 11 : 7, ripe ? 8 : 5, 0, 0, Math.PI * 2); ctx.fill();
      }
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
      mound(-11, 6, 13, 8, '#2f4d24');
      mound(11, 6, 13, 8, '#2f4d24');
      mound(0, 0, 16, 9, crop.leaf);
      mound(-8, -6, 10, 6, '#5a8a42');
      mound(8, -6, 10, 6, '#5a8a42');
      mound(0, -10, 9, 5, '#7fae56');
      const fruits = ripe ? 3 : stage >= 2 ? 2 : 1;
      for (let f = 0; f < fruits; f++) {
        const fx = (f - 1) * 11;
        const fy = my + 2 - (f % 2) * 7;
        ctx.fillStyle = crop.color;
        ctx.beginPath(); ctx.arc(fx, fy, ripe ? 7 : 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff8a7a';
        ctx.beginPath(); ctx.arc(fx - 2, fy - 2, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'sunflower': {
      // Tall golden head with dark centre, on a long stem, with broad
      // leaves on the upper stem (Rev 8 — Rev 7 sunflowers were all head).
      const r = ripe ? 17 : 12;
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
      break;
    }
    default: break;
  }
  ctx.restore();
}

// --- Gardener ---------------------------------------------------------------

export function drawGardener(ctx, state, t) {
  const g = state.gardener;
  const x = g.x, y = g.y;
  const bob = g.walking ? Math.sin(t * 10) * 2 : Math.sin(t * 2) * 0.8;
  const pouring = g.pouring > 0;
  const dir = g.facing >= 0 ? 1 : -1;

  // Shadow (soft radial gradient), widened for the 1.35x figure.
  const gsh = ctx.createRadialGradient(x, y + 16, 2, x, y + 16, 30);
  gsh.addColorStop(0, 'rgba(40,25,10,0.34)');
  gsh.addColorStop(1, 'rgba(40,25,10,0)');
  ctx.fillStyle = gsh;
  ctx.beginPath(); ctx.ellipse(x, y + 16, 30, 9, 0, 0, Math.PI * 2); ctx.fill();

  // Storybook scale: the Rev 4 gardener read as a ~45 px penguin-like blob.
  // Scale the whole body 1.35x about the feet point (x, y+16) so it stays
  // planted on the same ground line; the body code itself is unchanged.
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
  // straps. The old cream belly ellipse inside a purple oval is what made
  // the figure read as a penguin.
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
  ctx.restore(); // end the 1.35x body scale

  // Held tool in front, on the facing side (world coords, clear of the body).
  const hx = x + dir * 19;
  const hy = y - 4 - bob;
  if (state.selected === 'water') drawWateringCan(ctx, hx, hy, pouring, dir, t);
  else if (state.selected === 'harvest') drawTrowel(ctx, hx, hy, dir);
  else if (state.selected === 'mulch') drawMulchBundle(ctx, hx, hy, dir);
  else drawSeedPacket(ctx, hx, hy, dir, state.selected.slice(5));

  // Water arc while pouring.
  if (pouring && g.pourTarget) {
    drawWaterArc(ctx, hx, hy, g.pourTarget.cx, g.pourTarget.cy, t, dir);
  }
}

function drawWateringCan(ctx, x, y, pouring, dir, t) {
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
  // Natural downward parabolic spray: the control point sits just above
  // the spout, so the stream leaves flat and falls onto the soil. Rev 7's
  // control sat 34 px above the spout, so the arc looped over the
  // gardener's head.
  const cx = sx + (tx - sx) * 0.3;
  const cy = sy - 4;
  ctx.strokeStyle = 'rgba(180,220,255,0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(cx, cy, tx, ty);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 1);
  ctx.quadraticCurveTo(cx, cy - 1, tx, ty - 1);
  ctx.stroke();
  // Droplets along the actual bezier (no upward lift — they fall with it).
  for (let i = 0; i < 12; i++) {
    const p = (i / 12 + (t * 2.2) % (1 / 12)) % 1;
    const q = 1 - p;
    const dx = q * q * sx + 2 * q * p * cx + p * p * tx;
    const dy = q * q * sy + 2 * q * p * cy + p * p * ty;
    ctx.fillStyle = `rgba(79,168,216,${0.95 - p * 0.5})`;
    ctx.beginPath(); ctx.arc(dx, dy, 3.4 - p * 1.2, 0, Math.PI * 2); ctx.fill();
  }
  // Splash ring + droplets on the soil.
  ctx.strokeStyle = 'rgba(79,168,216,0.85)';
  ctx.lineWidth = 2.5;
  const r = 9 + ((t * 30) % 16);
  ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(79,168,216,0.8)';
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + t;
    ctx.beginPath(); ctx.arc(tx + Math.cos(a) * (r + 4), ty + Math.sin(a) * (r + 4) * 0.5, 2, 0, Math.PI * 2); ctx.fill();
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

// --- Floating popups --------------------------------------------------------

export function drawPops(ctx, state) {
  ctx.textAlign = 'center';
  // Deterministic lane-stacking: pops whose centres are within 70px
  // horizontally and 40px vertically share a column; within a column, later
  // pops (spawn order) stack upward by 24px so none overlap — the five
  // simultaneous harvest pops in Shot 3 and the star-aura pop above a
  // harvest pop on the same plot stay readable.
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
    // gravel, and green foliage alike (Rev 8 — the halo alone washed out
    // against bright soil).
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(43,28,18,0.85)';
    ctx.strokeText(pop.text, pop.x, y);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(246,234,208,0.95)';
    ctx.strokeText(pop.text, pop.x, y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, y);
    ctx.globalAlpha = 1;
  }
}
