// SUNDIAL PLOT — state.js
// Seeded PRNG, the full game state, and the overnight ledger shape.
// The simulation is deterministic: same seed + same inputs = same garden.

import { PLOTS, GARDENER_START, CAN_CAPACITY, FORECAST } from './config.js';
import { CROPS, CROP_ORDER } from './crops.js';

export const SEED = 20261202;

// mulberry32 — small, fast, deterministic.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(seed = SEED) {
  const rng = mulberry32(seed);
  const plots = PLOTS.map((p) => ({
    id: p.id,
    bed: p.bed,
    crop: null,       // crop id or null
    grown: 0,         // days of growth banked
    moisture: 45,     // 0..100, carries overnight
    fertility: 90,    // 0..100, carries overnight (a lone tomato drains 15/day and still ripens in 5 nights; below 30 a crop stalls)
    mulched: false,
    wateredToday: false,
  }));
  const seeds = {};
  for (const id of CROP_ORDER) seeds[id] = CROPS[id].stock;
  return {
    seed,
    rng,
    day: 1,
    phase: 'morning', // 'morning' | 'ledger' | 'festival'
    gold: 60,
    salesToday: 0,
    plots,
    seeds,
    basket: {},       // cropId -> { count, gold, stars }
    canPours: CAN_CAPACITY,
    selected: 'seed:radish',
    gardener: {
      x: GARDENER_START.x, y: GARDENER_START.y,
      tx: GARDENER_START.x, ty: GARDENER_START.y,
      facing: -1, walking: false, pouring: 0, pourTarget: null,
      actPlot: null, actKind: null,
    },
    drawer: null,     // null | 'calendar' | 'inventory'
    ledger: null,     // overnight ledger shown after End Day
    festival: null,   // festival summary after Day 12
    pops: [],         // floating harvest/gold text {x,y,text,color,ttl}
    toast: null,      // short hint line {text, ttl}
    hover: null,      // plot id under the mouse, or null
    stats: { planted: 0, watered: 0, harvested: 0, earned: 0, daysPlayed: 0 },
    forecast: FORECAST,
  };
}

// Serializable snapshot for the capture driver / debug hook (no functions).
export function snapshot(state) {
  return {
    day: state.day,
    phase: state.phase,
    gold: state.gold,
    canPours: state.canPours,
    selected: state.selected,
    drawer: state.drawer,
    weather: state.forecast[state.day - 1].weather,
    gardener: {
      x: Math.round(state.gardener.x), y: Math.round(state.gardener.y),
      walking: state.gardener.walking, pouring: state.gardener.pouring > 0,
      actPlot: state.gardener.actPlot,
    },
    plots: state.plots.map((p) => ({
      id: p.id, crop: p.crop, grown: p.grown,
      moisture: Math.round(p.moisture), fertility: Math.round(p.fertility),
      mulched: p.mulched,
    })),
    seeds: { ...state.seeds },
    basket: JSON.parse(JSON.stringify(state.basket)),
    ledger: state.ledger,
    festival: state.festival,
    pops: state.pops.map((p) => p.text),
    stats: { ...state.stats },
  };
}
