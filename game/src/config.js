// SUNDIAL PLOT — config.js
// Palette tokens, fixed 1280x720 stage geometry, bed/plot layout, and the
// 12-day season forecast. Every module imports geometry from here so the
// renderer, input hit-testing, and the capture driver all agree on positions.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HUD_H = 52;
export const TOOLBAR_H = 64;
export const GARDEN_TOP = HUD_H;
export const GARDEN_BOTTOM = VIEW_H - TOOLBAR_H; // 656

export const PALETTE = {
  skyMorning: ['#ffe9b0', '#ffd98a'],
  skyDusk: ['#ff9a5c', '#e86a6a'],
  gravel: '#d9c9a8',
  gravelDark: '#c4b28a',
  limestone: '#e8dcc8',
  wall: '#b8a888',
  wallDark: '#9a8a6c',
  cedar: '#8a5a33',
  cedarLight: '#a9743f',
  cedarDark: '#6e4525',
  soilParched: '#c9a06b',
  soilDry: '#a97c50',
  soilWet: '#6b4a2f',
  soilWetDark: '#54371f',
  straw: '#e3c878',
  leaf: '#4e7a3a',
  leafDark: '#3a5c2b',
  parchment: '#f6ead0',
  parchmentDark: '#e8d5ae',
  ink: '#3a2c1c',
  inkSoft: '#6b563e',
  terracotta: '#c96f4a',
  copper: '#b87333',
  copperLight: '#d99a4e',
  brass: '#d4af37',
  gold: '#f2b705',
  water: '#4fa8d8',
  waterDark: '#2f7fb0',
};

// 12-day season. weather drives overnight moisture: sun -35, heatwave -55,
// rain +50 (cap 100), cloudy -35. Festival is the Day 12 finale.
export const SEASON_DAYS = 12;
export const FORECAST = [
  { day: 1, weather: 'sunny', label: 'Sunny', icon: '☀' },
  { day: 2, weather: 'sunny', label: 'Sunny', icon: '☀' },
  { day: 3, weather: 'sunny', label: 'Sunny', icon: '☀' },
  { day: 4, weather: 'cloudy', label: 'Cloudy', icon: '☁' },
  { day: 5, weather: 'sunny', label: 'Sunny', icon: '☀' },
  { day: 6, weather: 'sunny', label: 'Sunny', icon: '☀' },
  { day: 7, weather: 'sunny', label: 'Sunny', icon: '☀' },
  { day: 8, weather: 'cloudy', label: 'Cloudy', icon: '☁' },
  { day: 9, weather: 'heatwave', label: 'Heatwave', icon: '♨' },
  { day: 10, weather: 'rain', label: 'Rain', icon: '☂' },
  { day: 11, weather: 'sunny', label: 'Sunny', icon: '☀' },
  { day: 12, weather: 'festival', label: 'Harvest Festival', icon: '✦' },
];

export function weatherOf(day) {
  return FORECAST[Math.min(Math.max(day, 1), SEASON_DAYS) - 1];
}

// Four raised cedar beds, 2x2 grid, each holding 2x2 plots (16 plots total).
export const BED_W = 560;
export const BED_H = 236;
export const BED_POSITIONS = [
  { id: 0, name: 'Bed 1 · North-West', x: 44, y: 64 },
  { id: 1, name: 'Bed 2 · North-East', x: 676, y: 64 },
  { id: 2, name: 'Bed 3 · South-West', x: 44, y: 324 },
  { id: 3, name: 'Bed 4 · South-East', x: 676, y: 324 },
];

const PLOT_PAD = 12;
const PLOT_GAP = 8;
export const PLOT_W = (BED_W - PLOT_PAD * 2 - PLOT_GAP) / 2; // 264
export const PLOT_H = (BED_H - PLOT_PAD * 2 - PLOT_GAP) / 2; // 102

// Plots are numbered 0..15: bed * 4 + row * 2 + col.
export function buildPlots() {
  const plots = [];
  for (const bed of BED_POSITIONS) {
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const x = bed.x + PLOT_PAD + col * (PLOT_W + PLOT_GAP);
        const y = bed.y + PLOT_PAD + row * (PLOT_H + PLOT_GAP);
        plots.push({
          id: bed.id * 4 + row * 2 + col,
          bed: bed.id,
          row,
          col,
          x,
          y,
          w: PLOT_W,
          h: PLOT_H,
          cx: x + PLOT_W / 2,
          cy: y + PLOT_H / 2,
        });
      }
    }
  }
  return plots;
}

export const PLOTS = buildPlots();
export function plotById(id) { return PLOTS[id]; }

// Rain barrel (water refill) and brass sundial, on the bottom path strip.
export const BARREL = { x: 1152, y: 572, w: 84, h: 64, cx: 1194, cy: 604 };
export const SUNDIAL = { x: 84, y: 584, r: 32, cx: 118, cy: 600 };

export const GARDENER_START = { x: 640, y: 612 };
export const WALK_SPEED = 460; // px per second

export const CAN_CAPACITY = 8;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
