// Race state: everything one race needs, created fresh by createRace().
// The simulation modules mutate this object; the renderer only reads it.
// No DOM anywhere in here, so Node tests can run whole races headlessly.

import { COUNTDOWN_SECONDS, DIFFICULTIES, SEG_LEN, TOTAL_LAPS } from './config.js';
import { PLAYER_KARTS, RIVALS } from './karts-data.js';
import { TRACK_BY_ID } from './tracks-data.js';
import { buildAllVariants } from './track-build.js';
import { hashSeed, makeRng } from './rng.js';
import { WEATHER_BY_ID } from './meta.js';

function makeRacer(def, isPlayer, gridSlot) {
  // Grid: two columns, staggered rows behind the finish line. The player
  // starts at the back (slot 7) so the whole field is there to overtake.
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? -0.55 : 0.55;
  const startDist = -(row * SEG_LEN * 6 + 500);
  return {
    name: def.name,
    color: def.color,
    accent: def.accent,
    isPlayer,
    skill: def.skill ?? 1,
    aggression: def.aggression ?? 0.6,
    line: def.line ?? 0,
    stats: def.stats ?? { speed: 1, accel: 1, handling: 1 },
    dist: startDist,          // cumulative distance, laps included
    x: col,                   // lateral position, road edge is |x| = 1
    speed: 0,
    steerVisual: 0,
    driftDir: 0,
    driftCharge: 0,
    lap: 1,
    lapStartTime: 0,
    lastLapTime: null,
    bestLapTime: null,
    position: gridSlot + 1,
    item: null,
    itemCharges: 0,
    rouletteT: 0,
    rouletteShown: null,
    boostT: 0,
    shieldT: 0,
    magnetT: 0,
    rocketT: 0,
    crownT: 0,
    spinT: 0,
    blindT: 0,
    stallT: 0,
    slipstream: 0,
    offroad: false,
    finished: false,
    finishTime: null,
    finishPosition: null,
    aiItemTimer: 2 + gridSlot,
    aiWobble: gridSlot * 1.7,
    bumpCooldown: 0,
  };
}

export function createRace(options = {}) {
  const track = TRACK_BY_ID[options.trackId ?? 'emberfall'];
  const kart = PLAYER_KARTS.find((k) => k.id === options.kartId) ?? PLAYER_KARTS[0];
  const difficulty = DIFFICULTIES.find((d) => d.id === options.difficultyId) ?? DIFFICULTIES[1];
  const rng = makeRng(options.seed ?? hashSeed(`${track.id}:${kart.id}:${difficulty.id}`));

  const mode = options.mode ?? (options.cup ? 'cup' : 'single');
  // Time trial is you, the morphing circuit and your own ghost: no rivals,
  // no items, no meteors — just the clock.
  const racers = mode === 'timetrial'
    ? [] : RIVALS.map((rival, i) => makeRacer(rival, false, i));
  const player = makeRacer(
    { name: 'YOU', color: kart.color, accent: kart.accent, stats: kart },
    true,
    7,
  );
  racers.push(player);

  return {
    mode,
    weather: WEATHER_BY_ID[options.weatherId] ?? WEATHER_BY_ID.clear,
    daily: options.daily ?? null, // dailyChallenge() result, mode 'daily'
    ghost: options.ghost ?? null, // {samples:[{t,d,x}], lapTime} best lap
    ghostRec: [],                 // current lap recording (time trial)
    ghostRecT: 0,
    ghostPos: null,               // {dist, x} playback position this frame
    ghostDelta: null,             // seconds vs ghost at same distance (<0 ahead)
    track,
    kart,
    difficulty,
    rng,
    variants: buildAllVariants(track),
    variant: null, // set below, lap 1
    racers,
    player,
    phase: 'countdown', // countdown | racing | finished
    countdownT: COUNTDOWN_SECONDS,
    countdownShown: 3,
    falseStart: false,
    time: 0,
    banner: null,       // {title, sub, t}
    hazards: [],        // dropped traps {dist, x, type, owner, ttl}
    meteors: [],        // lap-3 falling hazards {dist, x, t}
    meteorTimer: 4,
    lastStormAt: -Infinity, // AI rations Storm Call: one strike / 20s field-wide
    boxesTaken: new Map(), // "lap:seg:slot" -> respawn time
    particles: [],
    events: [],         // drained by main.js for audio
    standings: [...racers],
    cup: options.cup ?? null, // {raceIndex, points: {name: pts}}
    shotFreeze: false,
  };
}

export function currentVariant(state) {
  const lap = Math.min(state.player.lap, TOTAL_LAPS);
  return state.variants[lap - 1];
}

export function resetForShot(state) {
  state.variant = currentVariant(state);
  return state;
}
