# SUNDIAL PLOT — a 12-day kitchen garden

[![Competition](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![Rank](https://make.fun/badge/best-gardening-game-20261201-2200/jnesarimas-create/sundial-plot-gardening-game/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![Reward](https://make.fun/badge/best-gardening-game-20261201-2200/jnesarimas-create/sundial-plot-gardening-game/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)

A sunlit walled kitchen garden in crisp procedural Canvas 2D. Four raised
cedar beds, six crops on different schedules, soil and water that carry
between days, and a 12-day season ending in the Harvest Festival.

## Play

- **Click a plot** — the gardener walks over and uses the selected tool.
- **1–6** select seeds (Radish 2d, Marigold 3d, Pea 4d, Carrot 4d, Tomato 5d,
  Sunflower 6d). **W** watering can (8 pours, refill at the rain barrel),
  **H** trowel/harvest, **M** mulch (3g, halves overnight drying).
- **C** Season Calendar, **I** Seed & Harvest Satchel, **E** End Day.
- **Arrows** walk directly; **Space** uses the selected tool on the nearest
  plot. **Esc** closes drawers.
- Peas feed neighbouring plots +15 fertility a day; Marigolds pay +25% to
  neighbours; Tomatoes drain 15 fertility a day; Sunflowers shade the tile
  to their east in a Heatwave. Rain (Day 10) waters every plot +50.

## Architecture

```
game/
  index.html        static shell, zero external links/fonts
  style.css         letterboxed 1280x720 stage
  src/
    main.js         bootstrap, fixed-timestep loop, debug hook
    config.js       palette, geometry, 12-day forecast
    crops.js        6 species, schedules, companion rules
    state.js        seeded PRNG, game state, snapshots
    simulation.js   plant/water/mulch/harvest, overnight + ledger
    input.js        keyboard + click-to-walk-and-act
    render-world.js courtyard, beds, 4 soil states, barrel, sundial
    render-plants.js 4-stage botanicals, gardener, watering can, pops
    ui.js           HUD, calendar + satchel drawers, ledger, tooltip
    audio.js        procedural Web Audio effects (no files)
main.ts             Node 22 entry: copies game/ + screenshots/, writes dossier.json
scripts/capture.mjs deterministic Playwright real-play capture (Days 1–9)
```

## Verify

```sh
node scripts/capture.mjs            # re-capture the 4 screenshots (real play)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build dossier.json
node scripts/check-gates.mjs out    # all 5 gates: game_files, references,
                                    # screenshots, dossier_matches, js_parses
```

## Screenshots

- `01-hero-watering.png` — Day 6, mid-pour on a Bed 2 pea (wet tile beside dry loam)
- `02-season-calendar.png` — Day 7, calendar drawer + ripe tomato hover card
- `03-seed-harvest-inventory.png` — Day 8, harvest pops + satchel drawer
- `04-day-end-growth.png` — Day 9 dusk, Day-End Almanac ledger

Entry for make.fun bounty `best-gardening-game-20261201-2200` (SUNDIAL PLOT).
