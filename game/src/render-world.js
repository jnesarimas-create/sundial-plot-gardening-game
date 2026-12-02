// SUNDIAL PLOT — render-world.js
// The walled courtyard: gravel paths, limestone wall, four cedar beds with
// four soil states, rain barrel, brass sundial, and time-of-day lighting.
// Speckles are precomputed from a fixed seed so the yard is stable.

import { PALETTE, VIEW_W, VIEW_H, BED_POSITIONS, BED_W, BED_H, PLOT_W, PLOT_H, PLOTS, BARREL, SUNDIAL, GARDEN_TOP, GARDEN_BOTTOM } from './config.js';
import { mulberry32 } from './state.js';
import { orthogonalNeighbours } from './crops.js';
import { bestBloomHead } from './render-plants.js';

const speckleRng = mulberry32(777);
const SPECKLES = [];
for (let i = 0; i < 200; i++) {
  SPECKLES.push({ x: speckleRng() * VIEW_W, y: GARDEN_TOP + speckleRng() * (GARDEN_BOTTOM - GARDEN_TOP), r: 0.8 + speckleRng() * 1.2, a: 0.06 + speckleRng() * 0.10 });
}
// Cached offscreen procedural textures (built once, reused every frame).
// The gravel pebble tile and the mortared wall course add the layered
// surface detail that makes the cover shot read as a real garden.
let TEXTURES = null;
function getTextures() {
  if (TEXTURES) return TEXTURES;
  const gravel = document.createElement('canvas');
  gravel.width = 256; gravel.height = 256;
  const g = gravel.getContext('2d');
  // Warm limestone flagstones (Rev 11): Rev 10's 124 px uniform slabs
  // read as gridded bathroom tile. Smaller staggered rectangles with
  // rounded corners, sand/ochre hue variation, and a few moss flecks in
  // the joints. Each row's widths sum to exactly 256 so the 256 px tile
  // repeats without a seam; odd rows are staggered by half a slab, and
  // every slab's tone is precomputed per slab so the wrapped copies at
  // the tile edges match exactly.
  g.fillStyle = '#b39b72'; // mortar
  g.fillRect(0, 0, 256, 256);
  const rng = mulberry32(4242);
  const tones = ['#e8dcc8', '#dfd2b4', '#efe3c2', '#d8c9a8', '#e2d5b8', '#e6d6b0', '#dccfae'];
  const ROW_H = 64;
  for (let row = 0; row < 4; row++) {
    const y0 = row * ROW_H;
    const widths = [];
    let rem = 256;
    while (rem > 112) {
      const w = [64, 80, 96][Math.floor(rng() * 3)];
      widths.push(w); rem -= w;
    }
    widths.push(rem);
    const slabTones = widths.map(() => tones[Math.floor(rng() * tones.length)]);
    const stagger = row % 2 === 1 ? widths[0] / 2 : 0;
    let x = -stagger;
    for (let i = 0; i < widths.length; i++) {
      const w = widths[i];
      for (const ox of [0, 256, -256]) {
        const dx = x + ox;
        if (dx + w <= 0 || dx >= 256) continue;
        g.fillStyle = slabTones[i];
        roundRect(g, dx + 2, y0 + 2, w - 4, ROW_H - 4, 6);
        g.fill();
        // Pebble grain inside the slab (seeded per slab, so wrapped
        // copies at the tile edges carry identical grain).
        const grng = mulberry32(row * 1000 + i * 37 + 5);
        g.globalAlpha = 0.25;
        for (let p = 0; p < 3; p++) {
          g.fillStyle = tones[Math.floor(grng() * tones.length)];
          g.beginPath();
          g.ellipse(dx + 8 + grng() * (w - 16), y0 + 10 + grng() * (ROW_H - 20), 2 + grng() * 2, 1.5 + grng() * 1.5, grng() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 0.10;
        g.fillStyle = '#6b563e';
        g.fillRect(dx + 2, y0 + ROW_H - 10, w - 4, 8);
        g.globalAlpha = 1;
      }
      x += w;
    }
    // Moss flecks in this row's bottom mortar joint.
    for (let m = 0; m < 2; m++) {
      g.fillStyle = 'rgba(90,120,60,0.4)';
      g.beginPath(); g.ellipse(rng() * 256, y0 + ROW_H - 2, 4 + rng() * 3, 2, 0, 0, Math.PI * 2); g.fill();
    }
  }
  const wall = document.createElement('canvas');
  wall.width = 256; wall.height = 16;
  const w = wall.getContext('2d');
  w.fillStyle = PALETTE.wallDark;
  w.fillRect(0, 0, 256, 16);
  const wrng = mulberry32(99);
  const stoneTones = ['#b8a888', '#c9b992', '#a8946e', '#c2b28e', '#b09a76'];
  let x = -14;
  while (x < 256) {
    const sw = 34 + wrng() * 22;
    w.fillStyle = stoneTones[Math.floor(wrng() * stoneTones.length)];
    roundRect(w, x + 2, 2, sw - 4, 12, 4);
    w.fill();
    if (wrng() < 0.3) {
      w.fillStyle = 'rgba(90,120,60,0.5)';
      w.beginPath(); w.ellipse(x + sw * 0.3, 8, 6, 3, 0, 0, Math.PI * 2); w.fill();
    }
    x += sw;
  }
  TEXTURES = { gravel, wall };
  return TEXTURES;
}

// Soft elliptical contact shadow (radial gradient, squashed vertically).
function contactShadow(ctx, cx, cy, rx, ry, alpha) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
  g.addColorStop(0, `rgba(40,25,10,${alpha})`);
  g.addColorStop(1, 'rgba(40,25,10,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function soilColor(plot) {
  if (plot.moisture >= 70) return '#432D1D'; // rich dark loam when watered
  if (plot.moisture >= 40) return PALETTE.soilDry;
  if (plot.moisture >= 12) return PALETTE.soilDry;
  return PALETTE.soilParched;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawWorld(ctx, state, t) {
  const dusk = state.phase === 'ledger' || state.phase === 'festival';
  // Sky wash over the whole yard.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (dusk) { sky.addColorStop(0, '#e89a6a'); sky.addColorStop(1, '#7a6ab8'); }
  else { sky.addColorStop(0, '#ffe9b0'); sky.addColorStop(1, '#ffe0a0'); }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Gravel yard: cached procedural pebble texture + a second speckle layer.
  const tex = getTextures();
  ctx.fillStyle = ctx.createPattern(tex.gravel, 'repeat');
  ctx.fillRect(0, GARDEN_TOP, VIEW_W, GARDEN_BOTTOM - GARDEN_TOP);
  for (const s of SPECKLES) {
    ctx.fillStyle = `rgba(120,100,70,${s.a})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }

  // Low mossy stone wall: mortared-course texture + moss + a dark base edge.
  ctx.fillStyle = ctx.createPattern(tex.wall, 'repeat');
  ctx.fillRect(0, GARDEN_TOP, VIEW_W, 16);
  ctx.fillStyle = 'rgba(60,45,25,0.35)';
  ctx.fillRect(0, GARDEN_TOP + 14, VIEW_W, 2);
  // Rev 7 ambient-occlusion band: the wall's base throws a soft shadow
  // onto the gravel below it (drawn before the beds, so it shows only in
  // the gravel gaps — the north beds sit hard against the wall).
  const ao = ctx.createLinearGradient(0, GARDEN_TOP + 16, 0, GARDEN_TOP + 34);
  ao.addColorStop(0, 'rgba(50,35,15,0.20)');
  ao.addColorStop(1, 'rgba(50,35,15,0)');
  ctx.fillStyle = ao;
  ctx.fillRect(0, GARDEN_TOP + 16, VIEW_W, 18);
  ctx.fillStyle = 'rgba(90,120,60,0.35)';
  for (let i = 0; i < 24; i++) {
    const x = (i * 53 + 11) % VIEW_W;
    ctx.beginPath(); ctx.ellipse(x, GARDEN_TOP + 3, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Cedar beds + soil plots.
  for (const bed of BED_POSITIONS) {
    drawBed(ctx, state, bed);
  }

  drawBarrel(ctx, state);
  drawSundial(ctx, state, t);
  drawPottingBench(ctx);
  drawIvyAndPots(ctx);
  drawGrassTufts(ctx);

  // Dusk: elongated golden-hour shadows + a lit wrought-iron lantern.
  if (dusk) {
    // The low sun throws every bed far to the east (right-down): long
    // translucent parallelograms off each bed's bottom edge.
    ctx.fillStyle = 'rgba(40,25,10,0.16)';
    for (const bed of BED_POSITIONS) {
      ctx.beginPath();
      ctx.moveTo(bed.x + BED_W * 0.3, bed.y + BED_H);
      ctx.lineTo(bed.x + BED_W, bed.y + BED_H);
      ctx.lineTo(bed.x + BED_W + 60, bed.y + BED_H + 30);
      ctx.lineTo(bed.x + BED_W * 0.3 + 60, bed.y + BED_H + 30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(26,32,74,0.28)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Lit wrought-iron lantern on a dark-timber post in the gravel path
    // between the north and south beds (Rev 10: Rev 9's wall bracket at
    // (200,95) hung the cage over Bed 1's radish leaves, reading as
    // pasted-on. The post stands at (250,320) on the path; the cage sits
    // at the bed's bottom edge, below the plants, its glow falling on
    // both left-side beds — and 300+ px clear of the Almanac modal).
    // Rev 11: deeper indigo-violet wash + a bigger golden pool, so the
    // lantern stays the warm hero accent and nearby cedar rails catch
    // warm amber rim light.
    const LX = 250, LY = 288;
    const glow = ctx.createRadialGradient(LX, LY, 6, LX, LY, 200);
    glow.addColorStop(0, 'rgba(255,205,120,0.9)');
    glow.addColorStop(0.5, 'rgba(255,196,92,0.4)');
    glow.addColorStop(1, 'rgba(255,196,92,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(LX - 200, LY - 200, 400, 400);
    const pool = ctx.createRadialGradient(LX, 318, 4, LX, 318, 110);
    pool.addColorStop(0, 'rgba(255,196,92,0.55)');
    pool.addColorStop(1, 'rgba(255,196,92,0)');
    ctx.fillStyle = pool;
    ctx.beginPath(); ctx.ellipse(LX, 318, 110, 16, 0, 0, Math.PI * 2); ctx.fill();
    // Warm amber rim light on the cedar rails nearest the lantern.
    ctx.strokeStyle = 'rgba(255,196,92,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(150, 299); ctx.lineTo(350, 299); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(150, 327); ctx.lineTo(350, 327); ctx.stroke();
    // Rev 16: cool-moonlight specular glints on the lower-yard props, so
    // the Sundial and Rain Barrel don't read flat and matte against the
    // warm lantern glow. Drawn after the dusk wash, so the cool light
    // sits on top of the props their own highlights lost to the indigo
    // overlay: an arc on the sundial's brass rim (upper-left) and one
    // across the top of the barrel's water, with a bright core dot.
    ctx.strokeStyle = 'rgba(205,228,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(SUNDIAL.cx, SUNDIAL.cy, SUNDIAL.r - 1.5, Math.PI * 0.95, Math.PI * 1.45); ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(BARREL.cx, BARREL.y + 8, 26, 5, 0, Math.PI * 1.4, Math.PI * 1.9); ctx.stroke();
    ctx.fillStyle = 'rgba(235,244,255,0.9)';
    ctx.beginPath(); ctx.arc(BARREL.cx + 6, BARREL.y + 4, 1.8, 0, Math.PI * 2); ctx.fill();
    // Rev 18: cool-moonlight sheen on the barrel's upper-left iron hoop.
    ctx.strokeStyle = 'rgba(205,228,255,0.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(BARREL.x + 6, BARREL.y + 18); ctx.lineTo(BARREL.x + BARREL.w * 0.45, BARREL.y + 18); ctx.stroke();
    // Timber post: a sturdy dark post filling the path gap (y 300–324),
    // the lantern mounted on top at the bed's bottom edge.
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(LX - 5, 300, 10, 24);
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(LX - 5, 300, 3, 24);
    // Lantern cage: dark iron frame, warm glass, bright flame core, cap.
    ctx.fillStyle = '#2b1c12';
    roundRect(ctx, LX - 11, LY - 13, 22, 26, 4);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    roundRect(ctx, LX - 7, LY - 9, 14, 18, 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(LX, LY, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b1c12';
    ctx.beginPath(); ctx.moveTo(LX - 11, LY - 13); ctx.lineTo(LX, LY - 19); ctx.lineTo(LX + 11, LY - 13); ctx.closePath(); ctx.fill();
    ctx.fillRect(LX - 5, LY + 13, 10, 4);
  }
}

// Delicate grass tufts in the clear gravel margins (Rev 11): a few
// blades beside bed corners and the stone wall break the flagstone grid
// into a handcrafted path. Fixed positions, clear of every bed, drawer,
// lantern, and gardener parking spot in the capture.
function drawGrassTufts(ctx) {
  ctx.strokeStyle = '#5a8a42';
  ctx.lineWidth = 1.5;
  const spots = [[20, 200], [1258, 200], [640, 312], [140, 580], [700, 580], [1100, 590], [20, 70], [1260, 70]];
  for (let k = 0; k < spots.length; k++) {
    const [tx, ty] = spots[k];
    // Varied tufts (Rev 12): 2–4 asymmetrical curved blades of varying
    // height per tuft — the old identical three-blade geometry read as
    // stamped. Seeded per tuft so the yard stays deterministic.
    const trng = mulberry32(3100 + k * 97);
    const n = 2 + Math.floor(trng() * 3);
    for (let b = 0; b < n; b++) {
      const bx = -7 + trng() * 14;
      const bh = 7 + trng() * 7;
      const lean = (trng() - 0.5) * 8;
      ctx.beginPath();
      ctx.moveTo(tx + bx, ty);
      ctx.quadraticCurveTo(tx + bx + lean, ty - bh * 0.6, tx + bx + lean * 1.6, ty - bh);
      ctx.stroke();
    }
  }
}

// Creeping ivy on the outer stone wall's left corner + terracotta herb
// pots framing the garden's outer corners (Rev 6 storybook depth). All in
// the clear gravel margins, clear of beds, sundial, lantern, and drawers.
function drawIvyAndPots(ctx) {
  // Ivy: two draping stems from the wall's top-left corner, small leaves.
  ctx.strokeStyle = '#3a5c2b';
  ctx.lineWidth = 2;
  for (const [sx, len, lean] of [[16, 46, 8], [30, 34, -6]]) {
    ctx.beginPath();
    ctx.moveTo(sx, GARDEN_TOP + 14);
    ctx.quadraticCurveTo(sx + lean, GARDEN_TOP + 14 + len * 0.6, sx + lean * 0.5, GARDEN_TOP + 14 + len);
    ctx.stroke();
    for (let l = 0; l < 4; l++) {
      const ly = GARDEN_TOP + 20 + l * (len / 4);
      const lx = sx + lean * (0.3 + l * 0.15);
      ctx.fillStyle = l % 2 ? '#4e7a3a' : '#3a5c2b';
      ctx.beginPath(); ctx.ellipse(lx + (l % 2 ? 5 : -5), ly, 5, 3.5, l % 2 ? 0.5 : -0.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Terracotta herb pots: one below the ivy (left margin), one at the
  // bottom-right gravel corner. Small trapezoid pots + herb sprigs.
  for (const [px, py] of [[24, 138], [1246, 612]]) {
    ctx.fillStyle = '#b85c38';
    ctx.beginPath();
    ctx.moveTo(px - 13, py); ctx.lineTo(px + 13, py); ctx.lineTo(px + 10, py + 16); ctx.lineTo(px - 10, py + 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c96f4a';
    ctx.fillRect(px - 15, py - 4, 30, 6);
    ctx.fillStyle = 'rgba(60,30,15,0.25)';
    ctx.fillRect(px - 10, py + 12, 20, 4);
    ctx.strokeStyle = '#4e7a3a';
    ctx.lineWidth = 2;
    for (const [hx, hh] of [[-7, 12], [0, 16], [7, 11]]) {
      ctx.beginPath(); ctx.moveTo(px + hx, py - 2); ctx.lineTo(px + hx + 2, py - 2 - hh); ctx.stroke();
      ctx.fillStyle = '#5a8a42';
      ctx.beginPath(); ctx.ellipse(px + hx + 2, py - 4 - hh, 3, 5, 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawBed(ctx, state, bed) {
  const { x, y } = bed;
  // Soft contact shadow under the bed frame.
  contactShadow(ctx, x + BED_W / 2, y + BED_H + 8, BED_W / 2 + 12, 13, 0.20);
  // Cedar frame with plank seams.
  ctx.fillStyle = PALETTE.cedarDark;
  roundRect(ctx, x - 4, y - 4, BED_W + 8, BED_H + 8, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.cedar;
  roundRect(ctx, x, y, BED_W, BED_H, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.cedarLight;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 8, y + BED_H / 2); ctx.lineTo(x + BED_W - 8, y + BED_H / 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + BED_W / 2, y + 8); ctx.lineTo(x + BED_W / 2, y + BED_H - 8); ctx.stroke();

  // Rev 7 bed finish — mitered cedar corner joints, wood-grain bevels,
  // and dark iron corner L-brackets with brass rivets. The frame band is
  // 12 px wide (plots start at x+12), so every bracket arm stays on wood.
  // Wood-grain bevels: pale top/left edges, dark bottom/right edges.
  ctx.strokeStyle = 'rgba(255,225,180,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x + 2, y + 2); ctx.lineTo(x + BED_W - 2, y + 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 2, y + 2); ctx.lineTo(x + 2, y + BED_H - 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,20,8,0.30)';
  ctx.beginPath(); ctx.moveTo(x + 2, y + BED_H - 2); ctx.lineTo(x + BED_W - 2, y + BED_H - 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + BED_W - 2, y + 2); ctx.lineTo(x + BED_W - 2, y + BED_H - 2); ctx.stroke();
  // Grain streaks along the top and bottom planks (seeded per bed) — kept
  // faint (Rev 10: the old 0.28-alpha streaks read as ghosted text on the
  // top rail at thumbnail scale).
  const grng = mulberry32(1200 + bed.id);
  ctx.strokeStyle = 'rgba(90,55,25,0.13)';
  ctx.lineWidth = 1;
  for (let gI = 0; gI < 3; gI++) {
    const gy = y + 3 + grng() * 6;
    const gx0 = x + 10 + grng() * (BED_W - 60);
    ctx.beginPath(); ctx.moveTo(gx0, gy); ctx.lineTo(gx0 + 30 + grng() * 40, gy); ctx.stroke();
  }
  // Mitered corner joints: 45° diagonal seam across each frame corner.
  ctx.strokeStyle = PALETTE.cedarDark;
  ctx.lineWidth = 2;
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + BED_W, y, -1, 1], [x, y + BED_H, 1, -1], [x + BED_W, y + BED_H, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(cx + sx * 12, cy - sy * 4); ctx.lineTo(cx - sx * 4, cy + sy * 12); ctx.stroke();
  }
  // Dark iron corner L-brackets with a brass rivet at the elbow.
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + BED_W, y, -1, 1], [x, y + BED_H, 1, -1], [x + BED_W, y + BED_H, -1, -1]]) {
    ctx.fillStyle = '#2e2118';
    ctx.fillRect(cx + (sx > 0 ? 2 : -12), cy + (sy > 0 ? 2 : -5), 10, 3);
    ctx.fillRect(cx + (sx > 0 ? 2 : -5), cy + (sy > 0 ? 2 : -12), 3, 10);
    ctx.fillStyle = '#d4af37';
    ctx.beginPath(); ctx.arc(cx + sx * 7, cy + sy * 7, 1.8, 0, Math.PI * 2); ctx.fill();
  }

  // Plots.
  for (let i = 0; i < 4; i++) {
    const plot = state.plots[bed.id * 4 + i];
    const px = x + 12 + (i % 2) * (PLOT_W + 8);
    const py = y + 12 + Math.floor(i / 2) * (PLOT_H + 8);
    drawPlotSoil(ctx, state, plot, px, py);
  }

  // Soft inner-wall shadows (Rev 6): the top and left cedar timbers throw
  // a gentle shadow onto the soil (light comes from the upper right),
  // giving the bed a sunken, handcrafted depth at thumbnail scale.
  const shTop = ctx.createLinearGradient(0, y, 0, y + 18);
  shTop.addColorStop(0, 'rgba(40,25,10,0.20)');
  shTop.addColorStop(1, 'rgba(40,25,10,0)');
  ctx.fillStyle = shTop;
  ctx.fillRect(x + 6, y + 6, BED_W - 12, 18);
  const shLeft = ctx.createLinearGradient(x, 0, x + 16, 0);
  shLeft.addColorStop(0, 'rgba(40,25,10,0.16)');
  shLeft.addColorStop(1, 'rgba(40,25,10,0)');
  ctx.fillStyle = shLeft;
  ctx.fillRect(x + 6, y + 6, 16, BED_H - 12);
}

// Gently undulating tilled-soil ridge (Rev 12): a wavy line instead of a
// ruler-straight furrow, so beds read as dug earth, not lined paper.
// The wave is seeded, so the highlight and shadow passes of one ridge
// (same seed) share exactly the same shape.
function wavyRidge(ctx, x0, x1, yBase, amp, seed) {
  const rng = mulberry32(seed);
  const ph = rng() * Math.PI * 2;
  ctx.beginPath();
  ctx.moveTo(x0, yBase + Math.sin(ph) * amp);
  const n = 5;
  for (let s = 1; s <= n; s++) {
    const x = x0 + (x1 - x0) * (s / n);
    const y = yBase + Math.sin(ph + s * 1.4) * amp;
    const xc = x0 + (x1 - x0) * ((s - 0.5) / n);
    const yc = yBase + Math.sin(ph + (s - 0.5) * 1.4) * amp;
    ctx.quadraticCurveTo(xc, yc, x, y);
  }
  ctx.stroke();
}

function drawPlotSoil(ctx, state, plot, px, py) {
  ctx.fillStyle = soilColor(plot);
  roundRect(ctx, px, py, PLOT_W, PLOT_H, 6);
  ctx.fill();
  // Loam mottling (Rev 12): soft organic oval soil patches, so the beds
  // read as rich dug earth rather than flat colour + straight lines.
  const mrng = mulberry32(800 + plot.id);
  for (let m = 0; m < 4; m++) {
    ctx.fillStyle = m % 2 ? 'rgba(90,60,30,0.10)' : 'rgba(190,150,100,0.10)';
    ctx.beginPath();
    ctx.ellipse(px + 20 + mrng() * (PLOT_W - 40), py + 12 + mrng() * (PLOT_H - 24), 14 + mrng() * 16, 6 + mrng() * 5, mrng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Furrows for dry tilth — undulating ridges (Rev 12), not ruler lines.
  if (plot.moisture < 70) {
    ctx.strokeStyle = 'rgba(60,40,20,0.25)';
    ctx.lineWidth = 2;
    for (let f = 1; f <= 3; f++) {
      wavyRidge(ctx, px + 8, px + PLOT_W - 8, py + (PLOT_H * f) / 4, 3, plot.id * 31 + f * 7);
    }
  }
  // Parched hairline cracks — organic branching hairlines, not the old
  // "> <" chevron brackets (they read as giant angle brackets at thumbnail).
  // Rev 8: the random walk is clipped to the plot — unclipped, the cracks
  // escaped their plot boxes and crossed cedar dividers and gravel.
  if (plot.moisture < 12) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(px + 2, py + 2, PLOT_W - 4, PLOT_H - 4);
    ctx.clip();
    const crng = mulberry32(300 + plot.id);
    ctx.strokeStyle = 'rgba(70,45,20,0.45)';
    ctx.lineWidth = 1.2;
    for (let c = 0; c < 3; c++) {
      let x0 = px + 30 + crng() * (PLOT_W - 60);
      let y0 = py + 14 + crng() * (PLOT_H - 28);
      let ang = crng() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (let s = 0; s < 4; s++) {
        ang += (crng() - 0.5) * 1.2;
        const len = 8 + crng() * 10;
        x0 += Math.cos(ang) * len;
        y0 += Math.sin(ang) * len;
        ctx.lineTo(x0, y0);
        if (crng() < 0.5) {
          const ba = ang + (crng() < 0.5 ? 0.9 : -0.9);
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + Math.cos(ba) * 8, y0 + Math.sin(ba) * 8);
          ctx.moveTo(x0, y0);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  // Watered soil: rich dark loam with raised furrow ridges (light top edge
  // + dark bottom edge per ridge), undulating like the dry furrows (Rev 12).
  // Rev 11: the pale-blue glint dots are gone — they read as stray
  // pale-grey dots floating inside the dark wet plots. The ridge highlight
  // alone carries the damp sheen. Both passes share one seed per ridge, so
  // highlight and shadow follow exactly the same wave.
  if (plot.moisture >= 70) {
    for (let f = 1; f <= 3; f++) {
      const fy = py + (PLOT_H * f) / 4;
      const seed = plot.id * 31 + f * 7;
      ctx.strokeStyle = 'rgba(255,220,180,0.20)';
      ctx.lineWidth = 2;
      wavyRidge(ctx, px + 8, px + PLOT_W - 8, fy - 2, 3, seed);
      ctx.strokeStyle = 'rgba(20,10,5,0.35)';
      ctx.lineWidth = 2.5;
      wavyRidge(ctx, px + 8, px + PLOT_W - 8, fy + 2, 3, seed);
    }
  }
  // Mulch: thin golden straw flecks (Rev 10: the old 14 px, 2 px-wide
  // strokes read as blocky tan squares at thumbnail scale).
  if (plot.mulched) {
    const strawTones = ['rgba(227,200,120,0.9)', 'rgba(217,185,106,0.9)', 'rgba(239,227,194,0.9)'];
    const rng = mulberry32(900 + plot.id);
    for (let s = 0; s < 18; s++) {
      ctx.strokeStyle = strawTones[Math.floor(rng() * strawTones.length)];
      ctx.lineWidth = 1.5;
      const sx = px + 10 + rng() * (PLOT_W - 20);
      const sy = py + 10 + rng() * (PLOT_H - 20);
      const a = rng() * Math.PI;
      // Rev 11: curved wisps (the old straight segments read as uniform
      // sticks) — each wisp bows sideways off the line by ~2.5 px.
      const pxo = -Math.sin(a) * 2.5, pyo = Math.cos(a) * 2.5;
      ctx.beginPath();
      ctx.moveTo(sx - 5 * Math.cos(a), sy - 5 * Math.sin(a));
      ctx.quadraticCurveTo(sx + pxo, sy + pyo, sx + 5 * Math.cos(a), sy + 5 * Math.sin(a));
      ctx.stroke();
    }
  }
  // Companion & soil telegraphs — diegetic art, no text pills: the numbers
  // (+15 Pea, +25% Marigold, moisture %) live only in the hover card and
  // the Almanac ledger, never on the tiles.
  const nb = orthogonalNeighbours(plot.id);
  const hasPea = nb.some((n) => state.plots[n].crop === 'pea');
  const hasMarigold = nb.some((n) => state.plots[n].crop === 'marigold');
  if (hasMarigold) {
    // Organic marigold polish: fallen petals + a warm golden wash along the
    // plot edge. The old gold ring + drawn star read as a flat UI decal
    // beside the organic clover tufts, so both are gone — no geometry, just
    // garden litter. The +25% number lives only in the hover card/ledger.
    const wash = ctx.createRadialGradient(px + PLOT_W / 2, py + PLOT_H / 2, 6, px + PLOT_W / 2, py + PLOT_H / 2, PLOT_W * 0.62);
    wash.addColorStop(0, 'rgba(232,145,45,0.10)');
    wash.addColorStop(1, 'rgba(232,145,45,0)');
    ctx.fillStyle = wash;
    roundRect(ctx, px + 2, py + 2, PLOT_W - 4, PLOT_H - 4, 6);
    ctx.fill();
    const prng = mulberry32(500 + plot.id);
    const petalTones = ['#e8912d', '#f2a541', '#d97b1e', '#f7c46a'];
    for (let p = 0; p < 7; p++) {
      const petx = px + 14 + prng() * (PLOT_W - 28);
      const pety = py + PLOT_H - 30 + prng() * 20;
      ctx.fillStyle = petalTones[Math.floor(prng() * petalTones.length)];
      ctx.beginPath();
      ctx.ellipse(petx, pety, 5, 3, prng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (hasPea) {
    // One clover tuft in the plot's bottom-left corner (Rev 10: the old
    // 5-dot emerald row read as stray green dots on the gravel).
    const clx = px + 20, cly = py + PLOT_H - 16;
    ctx.fillStyle = '#3a7d44';
    for (let l = 0; l < 3; l++) {
      const a = -Math.PI / 2 + (l - 1) * 0.9;
      ctx.beginPath(); ctx.arc(clx + Math.cos(a) * 5, cly + Math.sin(a) * 5, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#3a7d44'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(clx, cly + 4); ctx.lineTo(clx, cly + 11); ctx.stroke();
  }
  // Damp loam sheen (Rev 10): a soft glossy highlight across the plot's
  // top-left, no icon — the bright-blue teardrop read as a pasted UI
  // symbol on every wet plot.
  if (plot.moisture >= 70) {
    const sheen = ctx.createRadialGradient(px + PLOT_W * 0.3, py + PLOT_H * 0.25, 4, px + PLOT_W * 0.3, py + PLOT_H * 0.25, PLOT_W * 0.5);
    sheen.addColorStop(0, 'rgba(255,230,190,0.13)');
    sheen.addColorStop(1, 'rgba(255,230,190,0)');
    ctx.fillStyle = sheen;
    roundRect(ctx, px + 2, py + 2, PLOT_W - 4, PLOT_H - 4, 6);
    ctx.fill();
  }
  // Hover outline.
  // (drawn by main render pass when state.hover === plot.id)
}

export function drawHover(ctx, state) {
  // Rev 9: the hover ring is a morning-phase affordance only. When the
  // Day-End Almanac is open (phase 'ledger'), state.hover is stale from
  // the last plot the mouse touched, and the bright white ring showed
  // through around the modal in Shot 4 — suppress it outright.
  if (state.hover == null || state.phase !== 'morning') return;
  const p = state.plots[state.hover];
  if (!p) return;
  const plot = { x: 0, y: 0 };
  const bed = BED_POSITIONS[p.bed];
  plot.x = bed.x + 12 + (p.id % 2) * (PLOT_W + 8);
  plot.y = bed.y + 12 + Math.floor((p.id % 4) / 2) * (PLOT_H + 8);
  ctx.strokeStyle = '#fff7e0';
  ctx.lineWidth = 3;
  roundRect(ctx, plot.x - 2, plot.y - 2, PLOT_W + 4, PLOT_H + 4, 8);
  ctx.stroke();
}

function drawBarrel(ctx, state) {
  const b = BARREL;
  contactShadow(ctx, b.cx, b.y + b.h + 5, b.w / 2 + 8, 9, 0.22);
  ctx.fillStyle = '#7a4a26';
  roundRect(ctx, b.x, b.y, b.w, b.h, 8);
  ctx.fill();
  ctx.fillStyle = '#96603a';
  roundRect(ctx, b.x + 4, b.y + 4, b.w - 8, b.h - 8, 6);
  ctx.fill();
  // Vertical stave seams.
  ctx.strokeStyle = 'rgba(58,44,28,0.5)';
  ctx.lineWidth = 2;
  for (const sx of [b.x + b.w * 0.3, b.x + b.w * 0.55, b.x + b.w * 0.8]) {
    ctx.beginPath(); ctx.moveTo(sx, b.y + 6); ctx.lineTo(sx, b.y + b.h - 6); ctx.stroke();
  }
  // Iron hoops (dark bands with brass rivets) near top and bottom.
  ctx.fillStyle = '#3a2c1c';
  ctx.fillRect(b.x + 2, b.y + 18, b.w - 4, 5);
  ctx.fillRect(b.x + 2, b.y + b.h - 30, b.w - 4, 5);
  ctx.fillStyle = '#d4af37';
  for (const rx of [b.x + 12, b.x + b.w / 2, b.x + b.w - 12]) {
    ctx.beginPath(); ctx.arc(rx, b.y + 20.5, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(rx, b.y + b.h - 27.5, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  // Brass spigot protruding from the right side, just under the lower hoop
  // (kept clear of the centred RAIN BARREL label), plus a highlight
  // streak so the barrel reads as wood + metal, not a plain brown box.
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(b.x + b.w - 2, b.cy + 6, 10, 6);
  ctx.fillStyle = 'rgba(255,220,160,0.35)';
  ctx.fillRect(b.x + 8, b.y + 8, 5, b.h - 16);
  // Water surface with concentric ripples (Rev 7): still water reads as a
  // flat blue disc, so two pale ripple rings + a centre glint give it
  // depth. Deterministic — no time phase, so captures stay byte-stable.
  ctx.fillStyle = '#4fa8d8';
  ctx.beginPath(); ctx.ellipse(b.cx, b.y + 8, b.w / 2 - 8, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2f7fb0';
  ctx.beginPath(); ctx.ellipse(b.cx, b.y + 8, b.w / 2 - 14, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(220,240,255,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(b.cx, b.y + 8, 24, 5, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(b.cx, b.y + 8, 13, 2.8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.arc(b.cx - 8, b.y + 6, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6ead0';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('RAIN BARREL', b.cx, b.y + b.h - 12);
}

function drawSundial(ctx, state, t) {
  const s = SUNDIAL;
  contactShadow(ctx, s.cx, s.cy + s.r + 5, s.r + 8, 8, 0.20);
  // Brass rim so the dial reads as a brass instrument, not a flat grey
  // clock face.
  ctx.fillStyle = '#d4af37';
  ctx.beginPath(); ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#cbb98f';
  ctx.beginPath(); ctx.arc(s.cx, s.cy, s.r - 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a89a72';
  ctx.beginPath(); ctx.arc(s.cx, s.cy, s.r - 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#6b563e';
  ctx.lineWidth = 2;
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(s.cx + Math.cos(a) * (s.r - 12), s.cy + Math.sin(a) * (s.r - 12));
    ctx.lineTo(s.cx + Math.cos(a) * (s.r - 6), s.cy + Math.sin(a) * (s.r - 6));
    ctx.stroke();
  }
  // Gnomon shadow: points with the day. At dusk the low sun stretches it
  // 2.3x long, and the sundial throws a long ground shadow eastward.
  const dusk = state.phase === 'ledger' || state.phase === 'festival';
  const ang = (-Math.PI / 2) + (state.day / 12) * Math.PI * 0.9;
  const shadowLen = dusk ? (s.r - 10) * 2.3 : (s.r - 10);
  ctx.strokeStyle = 'rgba(40,30,15,0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(s.cx, s.cy); ctx.lineTo(s.cx + Math.cos(ang) * shadowLen, s.cy + Math.sin(ang) * shadowLen); ctx.stroke();
  if (dusk) {
    ctx.fillStyle = 'rgba(40,25,10,0.20)';
    ctx.beginPath(); ctx.ellipse(s.cx + 52, s.cy + s.r + 8, 64, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#d4af37';
  ctx.beginPath(); ctx.arc(s.cx, s.cy, 4, 0, Math.PI * 2); ctx.fill();
  // Raised brass gnomon wedge (the pointer itself, not just its shadow).
  ctx.fillStyle = '#b8860b';
  ctx.beginPath();
  ctx.moveTo(s.cx - 5, s.cy + 6);
  ctx.lineTo(s.cx + 5, s.cy + 6);
  ctx.lineTo(s.cx, s.cy - 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(s.cx, s.cy - 4, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2c1c';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNDIAL', s.cx, s.cy + s.r + 14);
}

// Wooden potting bench against the upper stone wall, in the gap between the
// two north beds: stacked terracotta pots and seed tins on the top plank, a
// spare pot on the lower shelf. Pure set dressing — no hit region.
function drawPottingBench(ctx) {
  const x0 = 606, x1 = 674, topY = 96;
  contactShadow(ctx, 640, 152, 36, 8, 0.20);
  // Legs.
  ctx.fillStyle = '#6e4525';
  ctx.fillRect(611, topY + 12, 7, 42);
  ctx.fillRect(662, topY + 12, 7, 42);
  // Lower shelf + spare pot.
  ctx.fillStyle = '#8a5a33';
  roundRect(ctx, 610, 126, 60, 8, 3);
  ctx.fill();
  terracottaPot(ctx, 646, 108, 20, 18);
  // Top plank.
  ctx.fillStyle = '#a9743f';
  roundRect(ctx, x0, topY, x1 - x0, 12, 4);
  ctx.fill();
  ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x0 + 4, topY + 6); ctx.lineTo(x1 - 4, topY + 6); ctx.stroke();
  // Stacked terracotta pots (left) + seed tins (right) on the top plank.
  terracottaPot(ctx, 614, 76, 24, 20);
  terracottaPot(ctx, 618, 58, 16, 18);
  const tinColors = ['#b03a2e', '#3a5c2b', '#d4af37'];
  for (let i = 0; i < 3; i++) {
    const tx = 644 + i * 10;
    ctx.fillStyle = tinColors[i];
    roundRect(ctx, tx, 78, 8, 18, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(246,234,208,0.9)';
    ctx.fillRect(tx + 1.5, 84, 5, 5);
  }
}

// Small terracotta pot: trapezoid body + rim, sitting on y = baseY (y + h).
function terracottaPot(ctx, x, y, w, h) {
  const baseY = y + h;
  ctx.fillStyle = '#c96f4a';
  ctx.beginPath();
  ctx.moveTo(x, y + 5);
  ctx.lineTo(x + w, y + 5);
  ctx.lineTo(x + w - 3, baseY);
  ctx.lineTo(x + 3, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a85438';
  ctx.fillRect(x - 1, y, w + 2, 6);
  ctx.fillStyle = 'rgba(255,220,180,0.35)';
  ctx.fillRect(x + 3, y + 8, 3, h - 10);
}

// Late light pass: warm diagonal sunlight shafts + ambient butterflies.
// Called after the plants (so the light falls over the garden) and before
// the UI (so text stays crisp). Skipped at dusk, where the lantern glow
// already carries the mood.
export function drawLight(ctx, state, t) {
  const dusk = state.phase === 'ledger' || state.phase === 'festival';
  if (dusk) {
    // Fireflies near Beds 1 and 3 (Rev 11): 6 soft glowing dots drifting
    // slowly in the clear gravel margins, so Shot 4 pops at thumbnail
    // scale. All sit left of the Almanac modal (x < 560) and clear of
    // the gardener's bottom-path parking spot (188,562).
    const flies = [[20, 180], [20, 450], [300, 312], [500, 312], [170, 590], [430, 590]];
    for (let i = 0; i < flies.length; i++) {
      const [fx, fy] = flies[i];
      const wx = fx + Math.sin(t * 0.4 + i * 2.1) * 10;
      const wy = fy + Math.cos(t * 0.3 + i * 1.7) * 7;
      const pulse = 0.55 + 0.35 * Math.sin(t * 1.8 + i * 2.4);
      const fg = ctx.createRadialGradient(wx, wy, 0.5, wx, wy, 9);
      fg.addColorStop(0, `rgba(255,230,150,${pulse})`);
      fg.addColorStop(0.35, `rgba(255,210,110,${pulse * 0.45})`);
      fg.addColorStop(1, 'rgba(255,210,110,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(wx, wy, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,245,200,${pulse})`;
      ctx.beginPath(); ctx.arc(wx, wy, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  // Feathered sunlight washes (Rev 12): the old hard-edged diagonal
  // parallelograms read as crisp geometric bands. Each beam is now a
  // rotated rect filled with a gradient that fades smoothly to 0 at both
  // side edges, so the courtyard feels genuinely sunlit.
  for (let i = 0; i < 3; i++) {
    const x0 = 180 + i * 320;
    ctx.save();
    ctx.translate(x0 + 45, 0);
    ctx.rotate(Math.atan2(170, VIEW_H));
    const g = ctx.createLinearGradient(-45, 0, 45, 0);
    g.addColorStop(0, 'rgba(255,243,196,0)');
    g.addColorStop(0.32, 'rgba(255,243,196,0.06)');
    g.addColorStop(0.68, 'rgba(255,243,196,0.06)');
    g.addColorStop(1, 'rgba(255,243,196,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-45, -20, 90, VIEW_H + 40);
    ctx.restore();
  }
  // Butterflies hover over the blooming flower heads (Rev 13): the Rev 12
  // anchors sat on the bare bottom pavers below Beds 3/4. bloomHead reads
  // the exact drawn head position from the plant layout, so each butterfly
  // overlaps petals — a small wander keeps it over the bloom, never on the
  // gardener's straw hat (no gardener ever stands on a plot). Rev 14: each
  // butterfly anchors to the best bloom of its species (bestBloomHead), not
  // a fixed plot — fixed plot 12 is a stage-0 sprout on Days 6–7, while
  // plot 7 (Bed 2 bottom-right) is already a blooming sunflower on both
  // shot days, and plot 4 (Bed 2 top-left) is the best marigold.
  const headS = bestBloomHead(state.plots, PLOTS, 'sunflower');
  // Rev 15: the marigold butterfly prefers the opposite half from the
  // sunflower's anchor, so Shot 1 pairs a Bed 3 Marigold (bottom-left)
  // with the Bed 2 Sunflower (bottom-right) instead of crowding Bed 2.
  const headM = bestBloomHead(state.plots, PLOTS, 'marigold', headS ? (headS.x < 640 ? 'right' : 'left') : null);
  if (headM) drawButterfly(ctx, headM.x + 10 * Math.sin(t * 0.11), headM.y - 2 + 5 * Math.sin(t * 0.23), t);
  if (headS) drawButterfly(ctx, headS.x + 10 * Math.sin(t * 0.09 + 2), headS.y - 2 + 5 * Math.sin(t * 0.17 + 1), t + 3);
}

function drawButterfly(ctx, x, y, t) {
  const flap = Math.sin(t * 14) * 0.5 + 0.5;
  ctx.save();
  ctx.translate(x, y);
  // 1.5x (Rev 12): the old wings shrank to ~3-px stray dots at thumbnail
  // scale. Warm cream/amber inner-wing accents keep them reading as
  // butterflies, not pink specks.
  ctx.scale(1.5, 1.5);
  ctx.fillStyle = '#e8a0c0';
  ctx.beginPath(); ctx.ellipse(-4, -2 - flap * 2, 5, 3 + flap * 2, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(4, -2 - flap * 2, 5, 3 + flap * 2, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7c46a';
  ctx.beginPath(); ctx.ellipse(-4, -2 - flap * 2, 2.5, 1.8 + flap, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(4, -2 - flap * 2, 2.5, 1.8 + flap, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2c1c';
  ctx.beginPath(); ctx.ellipse(0, 0, 1.5, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
