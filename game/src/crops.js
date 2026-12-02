// SUNDIAL PLOT — crops.js
// The six crop species: schedules, yields, values, and companion rules.
// Every number here is surfaced in the Seed & Harvest Inventory drawer.

export const CROPS = {
  radish: {
    id: 'radish', name: 'Crimson Radish', short: 'Radish',
    days: 2, regrow: 0, yield: 2, value: 3, price: 4, stock: 6,
    color: '#c0392b', bloom: '#d95f4b', leaf: '#3e7d32',
    blurb: 'Fast 2-day root. Two per harvest.',
    companion: null,
  },
  marigold: {
    id: 'marigold', name: 'French Marigold', short: 'Marigold',
    days: 3, regrow: 0, yield: 1, value: 8, price: 5, stock: 6,
    color: '#ff8c1a', bloom: '#ffb347', leaf: '#4a7c2f',
    blurb: 'Orange blooms. +25% value to neighbours.',
    companion: 'aura',
  },
  pea: {
    id: 'pea', name: 'Sugar Snap Pea', short: 'Pea',
    days: 4, regrow: 2, yield: 2, value: 4, price: 6, stock: 6,
    color: '#7fb069', bloom: '#a8d08d', leaf: '#4e7a3a',
    blurb: 'Regrows in 2 days. +15 fertility to neighbours.',
    companion: 'nitrogen',
  },
  carrot: {
    id: 'carrot', name: 'Golden Carrot', short: 'Carrot',
    days: 4, regrow: 0, yield: 1, value: 14, price: 7, stock: 6,
    color: '#e08a2e', bloom: '#f0a94e', leaf: '#5d8a3c',
    blurb: 'Bonus yield when soil is moist (50%+).',
    companion: null, moistBonus: true,
  },
  tomato: {
    id: 'tomato', name: 'Heirloom Tomato', short: 'Tomato',
    days: 5, regrow: 2, yield: 2, value: 14, price: 8, stock: 4,
    color: '#d23b2e', bloom: '#e85d4a', leaf: '#3f6b2f',
    blurb: 'Heavy feeder: -15 fertility a day. Regrows.',
    companion: null, feeder: true,
  },
  sunflower: {
    id: 'sunflower', name: 'Sunburst Sunflower', short: 'Sunflower',
    days: 6, regrow: 0, yield: 1, value: 20, price: 9, stock: 4,
    color: '#f2b705', bloom: '#ffd94a', leaf: '#557c33',
    blurb: 'Festival prize. Shades the east tile in heat.',
    companion: 'shade',
  },
};

export const CROP_ORDER = ['radish', 'marigold', 'pea', 'carrot', 'tomato', 'sunflower'];
export const CROP_KEYS = { 1: 'radish', 2: 'marigold', 3: 'pea', 4: 'carrot', 5: 'tomato', 6: 'sunflower' };

export function cropById(id) { return CROPS[id] || null; }

// Growth stage 0..3 from days grown; ripe once grown reaches the schedule.
export function growthStage(crop, grown) {
  if (grown >= crop.days) return 3;
  return Math.min(3, Math.floor((grown / crop.days) * 4));
}
export function isRipe(crop, grown) { return grown >= crop.days; }

// Orthogonal neighbours (up/down/left/right) on the 2x2-per-bed grid.
// Neighbours stay inside the same bed: beds are the social unit.
export function orthogonalNeighbours(plotId) {
  const bed = Math.floor(plotId / 4);
  const local = plotId % 4;
  const row = Math.floor(local / 2);
  const col = local % 2;
  const out = [];
  if (row > 0) out.push(bed * 4 + (row - 1) * 2 + col);
  if (row < 1) out.push(bed * 4 + (row + 1) * 2 + col);
  if (col > 0) out.push(bed * 4 + row * 2 + (col - 1));
  if (col < 1) out.push(bed * 4 + row * 2 + (col + 1));
  return out;
}

// The plot directly east of a plot (same row, next column), if it exists.
export function eastNeighbour(plotId) {
  const local = plotId % 4;
  const col = local % 2;
  return col === 0 ? plotId + 1 : null;
}
