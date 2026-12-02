// SUNDIAL PLOT — simulation.js
// Plant, water, refill, mulch, harvest, buy, sell, and the overnight
// advanceDay() with its Day-End Almanac ledger. Pure functions over state;
// the renderer only reads. Every rule here is visible in the UI.

import { CAN_CAPACITY, PLOTS, clamp, weatherOf, SEASON_DAYS } from './config.js';
import { cropById, growthStage, isRipe, orthogonalNeighbours } from './crops.js';

export function plotOf(state, id) { return state.plots[id]; }

function addPop(state, x, y, text, color, ttl = 3.0) {
  // Harvest pops live 3.0 s so several stay readable while the player
  // harvests ripe plots in a row (and the capture needs 4–5 in one frame).
  // Plant pops are short (1.6 s) so they do not linger over the hero shot.
  state.pops.push({ x, y, text, color: color || '#3a2c1c', ttl, max: ttl });
}

function toast(state, text) {
  state.toast = { text, ttl: 2.4 };
}

export function selectTool(state, tool) {
  state.selected = tool;
}

// --- Actions ---------------------------------------------------------------

export function plant(state, plotId) {
  const plot = plotOf(state, plotId);
  const tool = state.selected;
  if (!tool.startsWith('seed:')) return false;
  const cropId = tool.slice(5);
  const crop = cropById(cropId);
  if (!crop || !plot || plot.crop) return false;
  if (state.seeds[cropId] <= 0) { toast(state, `No ${crop.name} seeds left — buy more in the Satchel (I).`); return false; }
  state.seeds[cropId] -= 1;
  plot.crop = cropId;
  plot.grown = 0;
  state.stats.planted += 1;
  addPop(state, PLOTS[plotId].cx, PLOTS[plotId].cy - 30, `Planted ${crop.short}`, '#3a5c2b', 1.6);
  return true;
}

export function water(state, plotId) {
  const plot = plotOf(state, plotId);
  if (!plot || state.canPours <= 0) {
    if (state.canPours <= 0) toast(state, 'The can is empty — refill at the rain barrel.');
    return false;
  }
  state.canPours -= 1;
  plot.moisture = 100;
  plot.wateredToday = true;
  state.stats.watered += 1;
  return true;
}

export function refillCan(state) {
  if (state.canPours >= CAN_CAPACITY) { toast(state, 'The can is already full.'); return false; }
  state.canPours = CAN_CAPACITY;
  addPop(state, 1194, 560, 'Can refilled · 8 pours', '#2f7fb0');
  return true;
}

export function mulch(state, plotId) {
  const plot = plotOf(state, plotId);
  if (!plot || plot.mulched) return false;
  if (state.gold < 3) { toast(state, 'Mulch costs 3g — sell some harvest first.'); return false; }
  state.gold -= 3;
  plot.mulched = true;
  addPop(state, PLOTS[plotId].cx, PLOTS[plotId].cy - 30, 'Mulched · halves drying', '#8a6d2f');
  return true;
}

export function harvest(state, plotId) {
  const plot = plotOf(state, plotId);
  if (!plot || !plot.crop) return false;
  const crop = cropById(plot.crop);
  if (!isRipe(crop, plot.grown)) {
    toast(state, `${crop.name} is not ripe yet — stage ${Math.min(growthStage(crop, plot.grown) + 1, 3)} of 4.`);
    return false;
  }
  let count = crop.yield;
  if (crop.moistBonus && plot.moisture >= 50) count += 1;
  const neighbours = orthogonalNeighbours(plotId);
  const hasMarigold = neighbours.some((n) => state.plots[n].crop === 'marigold');
  const star = hasMarigold;
  let unitValue = crop.value;
  if (hasMarigold) unitValue = Math.round(unitValue * 1.25);
  const gold = count * unitValue;
  const entry = state.basket[crop.id] || { count: 0, gold: 0, stars: 0 };
  entry.count += count;
  entry.gold += gold;
  if (star) entry.stars += count;
  state.basket[crop.id] = entry;
  state.stats.harvested += count;
  addPop(state, PLOTS[plotId].cx, PLOTS[plotId].cy - 34, `+${count} ${crop.name} (+${gold}g)`, star ? '#b8860b' : '#3a5c2b');
  if (star) addPop(state, PLOTS[plotId].cx, PLOTS[plotId].cy - 56, '★ Marigold aura', '#b8860b');
  // Refresh the whole pop batch so a row of harvests stays readable
  // together: the capture shoots ~3.5 s after the first of five harvests,
  // so without this the earliest pops fade out before the frame.
  for (const p of state.pops) p.ttl = p.max;
  if (crop.regrow > 0) {
    plot.grown = Math.max(0, crop.days - crop.regrow);
  } else {
    plot.crop = null;
    plot.grown = 0;
  }
  return true;
}

export function buySeed(state, cropId) {
  const crop = cropById(cropId);
  if (!crop) return false;
  if (state.gold < crop.price) { toast(state, `Need ${crop.price}g for ${crop.name} seeds.`); return false; }
  state.gold -= crop.price;
  state.seeds[cropId] += 1;
  return true;
}

export function sellAll(state) {
  let total = 0;
  let items = 0;
  for (const id of Object.keys(state.basket)) {
    total += state.basket[id].gold;
    items += state.basket[id].count;
  }
  if (total <= 0) { toast(state, 'The harvest basket is empty — nothing to sell.'); return false; }
  state.gold += total;
  state.salesToday += total;
  state.stats.earned += total;
  state.basket = {};
  addPop(state, 640, 300, `Sold harvest · +${total}g`, '#b8860b');
  return true;
}

// --- Overnight ------------------------------------------------------------

// Runs the night after `state.day` ends and returns the Almanac ledger.
// Weather of the day just played drives moisture; peas feed neighbours,
// tomatoes drain their own fertility, sunflowers shade the east tile.
export function advanceDay(state) {
  const today = weatherOf(state.day);
  const tomorrow = weatherOf(Math.min(state.day + 1, SEASON_DAYS));
  const ledger = {
    day: state.day,
    weather: today.weather,
    tomorrow: tomorrow.weather,
    tomorrowLabel: tomorrow.label,
    plotsDamp: 0,
    fertilityRestored: 0,
    fertilityPlots: 0,
    cropsAdvanced: 0,
    cropsRipe: 0,
    starved: 0,
    earnings: state.salesToday,
  };

  // Pea nitrogen: +15 fertility to orthogonal neighbours (computed first).
  const fertilityDelta = new Array(state.plots.length).fill(0);
  for (const plot of state.plots) {
    if (plot.crop === 'pea') {
      for (const n of orthogonalNeighbours(plot.id)) fertilityDelta[n] += 15;
    }
  }

  for (const plot of state.plots) {
    // Growth: a crop advances one day when it has water and fertility.
    if (plot.crop) {
      const crop = cropById(plot.crop);
      const before = plot.grown;
      if (plot.moisture > 0 && plot.fertility >= 30) {
        plot.grown = Math.min(crop.days, plot.grown + 1);
        if (plot.grown > before) ledger.cropsAdvanced += 1;
      } else if (plot.fertility < 30) {
        ledger.starved += 1;
      }
      if (isRipe(crop, plot.grown)) ledger.cropsRipe += 1;
    }
    // Moisture: sun -35, heatwave -55, rain +50; mulch halves drying.
    let loss;
    if (today.weather === 'rain') loss = -50;
    else if (today.weather === 'heatwave') loss = 55;
    else loss = 35;
    // Sunflower shade: the east tile of a sunflower loses less in heat.
    if (today.weather === 'heatwave') {
      const west = plot.id % 4 === 1 ? state.plots[plot.id - 1] : null;
      if (west && west.crop === 'sunflower') loss = 25;
    }
    if (loss > 0 && plot.mulched) loss = Math.floor(loss / 2);
    plot.moisture = clamp(plot.moisture - loss, 0, 100);
    if (plot.moisture >= 50) ledger.plotsDamp += 1;
    // Fertility: pea bonus, tomato feeding, slow recovery.
    plot.fertility = clamp(plot.fertility + fertilityDelta[plot.id], 0, 100);
    if (plot.crop === 'tomato') plot.fertility = clamp(plot.fertility - 15, 0, 100);
    if (!plot.crop) plot.fertility = clamp(plot.fertility + 5, 0, 100);
    ledger.fertilityRestored += fertilityDelta[plot.id];
    plot.wateredToday = false;
  }
  ledger.fertilityPlots = fertilityDelta.reduce((n, d) => n + (d > 0 ? 1 : 0), 0);

  state.day += 1;
  state.stats.daysPlayed += 1;
  state.salesToday = 0;
  // Clear transient day-state before the ledger opens: otherwise the
  // gardener freezes mid-pour behind the modal and a stale toast clips
  // at the modal's right edge (Rev 4 shot 04 bug).
  state.gardener.pouring = 0;
  state.gardener.pourTarget = null;
  state.pops = [];
  state.toast = null;
  state.ledger = ledger;
  state.phase = 'ledger';
  return ledger;
}

export function beginNextDay(state) {
  state.ledger = null;
  if (state.day > SEASON_DAYS) {
    state.phase = 'festival';
    state.festival = {
      gold: state.gold,
      earned: state.stats.earned,
      planted: state.stats.planted,
      harvested: state.stats.harvested,
      watered: state.stats.watered,
    };
    return;
  }
  state.phase = 'morning';
}

// End the day from the play phase; returns the ledger or null.
export function endDay(state) {
  if (state.phase !== 'morning') return null;
  return advanceDay(state);
}
