// Staged screenshot states (?shot=cover|bridge|storm|finish). Each one is
// a genuinely reachable race moment, posed and frozen: the start grid
// under the headline, lap 2 on the lava bridge mid-roulette, lap 3 in the
// ash storm with a storm call landing, and the winning finish. The same
// renderer draws them; nothing is composited.

import { SEG_LEN, TRACK_LEN } from './config.js';
import { ITEM_BY_ID } from './items-data.js';
import { createRace, currentVariant } from './state.js';
import { showBanner } from './race.js';
import { spawnConfetti, spawnLightning, updateFx } from './fx.js';

function settleStandings(state) {
  const order = [...state.racers].sort((a, b) => b.dist - a.dist);
  order.forEach((racer, i) => { racer.position = i + 1; });
  state.standings = order;
}

// Place rivals at offsets (world units) relative to the player.
function placeField(state, offsets, lanes) {
  const rivals = state.racers.filter((r) => !r.isPlayer);
  rivals.forEach((racer, i) => {
    racer.dist = state.player.dist + (offsets[i] ?? -4000 - i * 900);
    racer.x = lanes[i] ?? (i % 2 ? 0.5 : -0.5);
    racer.speed = 10500;
  });
  settleStandings(state);
}

export function shotState(name) {
  const state = createRace({ trackId: 'emberfall', kartId: 'ember', difficultyId: 'pro', seed: 42 });
  state.shotFreeze = true;
  const player = state.player;

  if (name === 'cover') {
    // The grid under the headline: all eight karts spread across two
    // columns so every name reads, centre lane left open for the item-box
    // row ahead (segment 224) and the countdown number above it.
    player.dist = 224 * SEG_LEN - 6100;
    player.x = 0;
    const grid = [
      [5000, -0.28], [3900, 0.55], [3900, -0.58], [2700, 0.68],
      [1500, -0.62], [2700, -0.68], [1500, 0.62],
    ];
    state.racers.filter((r) => !r.isPlayer).forEach((racer, i) => {
      racer.dist = player.dist + grid[i][0];
      racer.x = grid[i][1];
      racer.speed = 0;
    });
    state.phase = 'countdown';
    state.countdownT = 3.4; // shows "3"
    state.variant = currentVariant(state);
    settleStandings(state);
    return state;
  }

  state.phase = 'racing';

  if (name === 'bridge') {
    // On the bridge itself (segments bridge[0]*8 .. bridge[1]*8), near the
    // exit: lava below both rails, SHORTCUT sign and ramp arch ahead.
    player.lap = 2;
    player.dist = TRACK_LEN + (state.track.bridge[1] * 8 - 18) * SEG_LEN;
    player.x = -0.15;
    player.speed = 12400;
    player.boostT = 1;
    player.driftDir = 1;
    player.driftCharge = 0.8;
    player.steerVisual = 0.7;
    player.rouletteT = 0.5;
    player.rouletteShown = ITEM_BY_ID['storm-call'];
    state.time = 74.2;
    state.variant = currentVariant(state);
    placeField(state,
      [2600, 1500, -500, -1700, -3000, -4600, -6200],
      [-0.45, 0.42, 0.55, -0.5, 0.3, -0.35, 0.5]);
    showBanner(state, state.variant.morph.banner, state.variant.morph.sub);
    return state;
  }

  if (name === 'storm') {
    player.lap = 3;
    player.dist = TRACK_LEN * 2 + 496 * SEG_LEN;
    player.x = 0.1;
    player.speed = 13100;
    player.crownT = 5;
    player.boostT = 0.8;
    player.driftDir = -1;
    player.driftCharge = 1.5;
    player.steerVisual = -0.8;
    player.item = 'ember-boost';
    state.time = 148.6;
    state.variant = currentVariant(state);
    placeField(state,
      [1700, -900, -2100, -3400, -5000, -6800, -8600],
      [-0.3, 0.5, -0.55, 0.35, -0.3, 0.55, -0.45]);
    const leader = state.standings[0];
    leader.spinT = 1.1;
    leader.speed = 2600;
    spawnLightning(state, leader);
    state.meteors.push({ dist: player.dist + SEG_LEN * 62, x: -0.55, t: 0.62, fallTime: 1.15 });
    showBanner(state, state.variant.morph.banner, state.variant.morph.sub);
    return state;
  }

  // finish: crossing the line first, confetti up, standings panel on.
  player.lap = 3;
  player.dist = TRACK_LEN * 3 - 2800;
  player.x = 0;
  player.speed = 12600;
  player.boostT = 0.8;
  player.finished = true;
  player.finishTime = 171.4;
  player.finishPosition = 1;
  player.bestLapTime = 54.8;
  state.time = 171.4;
  state.phase = 'finished';
  state.variant = currentVariant(state);
  placeField(state,
    [-1500, -2700, -4100, -5600, -7300, -9200, -11300],
    [-0.5, 0.45, -0.35, 0.55, -0.5, 0.3, -0.4]);
  player.position = 1;
  state.standings = [player, ...state.standings.filter((r) => r !== player)];
  state.standings.forEach((racer, i) => { racer.position = i + 1; });
  spawnConfetti(state);
  spawnConfetti(state);
  for (let i = 0; i < 42; i++) updateFx(state, 1 / 30);
  showBanner(state, '1st — YOU CROSS FIRST!', 'The track stops rebuilding. For now.');
  return state;
}
