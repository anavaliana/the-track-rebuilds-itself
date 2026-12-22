// Headless logic tests: whole races driven by the AI controller, every
// item fired, drift/off-road/false-start physics, morphing lap variants
// and cup points. Run: node tools/test-logic.mjs
import { TRACK_LEN, TOTAL_LAPS } from '../game/src/config.js';
import { ITEMS, rollItem } from '../game/src/items-data.js';
import { useItem, hitRacer } from '../game/src/items.js';
import { aiInput, aiTargetSpeed, cornerSpeedAhead, cornerSpeedLimit } from '../game/src/ai.js';
import { minimapPoints } from '../game/src/render-hud.js';
import { shotState } from '../game/src/shots.js';
import { segmentAt } from '../game/src/track-build.js';
import { MAX_SPEED, SEG_LEN } from '../game/src/config.js';
import { createRace } from '../game/src/state.js';
import { updateRace, finalStandings } from '../game/src/race.js';
import { variantChecksum } from '../game/src/track-build.js';
import { makeRng } from '../game/src/rng.js';
import { TRACKS } from '../game/src/tracks-data.js';
import { PLAYER_KARTS, RIVALS } from '../game/src/karts-data.js';
import {
  ACHIEVEMENTS, WEATHERS, createAchievementTracker, dailyChallenge,
  loadGhost, loadMeta, saveGhost, saveMeta,
} from '../game/src/meta.js';
import { ghostDeltaAt } from '../game/src/race.js';
import { checkPickup } from '../game/src/items.js';
import { achievementsLayout, menuLayout, MODES } from '../game/src/render-menu.js';

let passed = 0;
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ok  ${name}${detail ? ` — ${detail}` : ''}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`); }
}

console.log('content counts');
check('12 items', ITEMS.length === 12);
check('3 circuits', TRACKS.length === 3);
check('4 player karts', PLAYER_KARTS.length === 4);
check('7 named rivals', RIVALS.length === 7 && new Set(RIVALS.map((r) => r.name)).size === 7);

console.log('morphing laps');
for (const track of TRACKS) {
  const state = createRace({ trackId: track.id });
  const sums = state.variants.map(variantChecksum);
  check(`${track.id}: 3 lap variants all differ`,
    new Set(sums).size === 3, sums.join(' / '));
  const lap2 = state.variants[1].segments;
  check(`${track.id}: lap 2 has bridge + shortcut pads`,
    lap2.some((s) => s.bridge) && lap2.some((s) => s.boostPad));
  check(`${track.id}: lap 1 has no bridge`,
    !state.variants[0].segments.some((s) => s.bridge));
  const maxCurve = (v) => Math.max(...v.segments.map((s) => Math.abs(s.curve)));
  check(`${track.id}: lap 3 corners sharper than lap 1`,
    maxCurve(state.variants[2]) > maxCurve(state.variants[0]) * 1.2,
    `${maxCurve(state.variants[0]).toFixed(2)} -> ${maxCurve(state.variants[2]).toFixed(2)}`);
}

console.log('item rolls favour the back of the field');
{
  const avgPower = (position) => {
    const rng = makeRng(7);
    let sum = 0;
    for (let i = 0; i < 4000; i++) sum += rollItem(rng, position).power;
    return sum / 4000;
  };
  const front = avgPower(1);
  const back = avgPower(8);
  check('avg item power P8 > P1', back > front + 1.5,
    `P1 ${front.toFixed(2)} vs P8 ${back.toFixed(2)}`);
  const rng = makeRng(3);
  let leaderGotStorm = false;
  for (let i = 0; i < 4000; i++) {
    if (rollItem(rng, 1).id === 'storm-call') leaderGotStorm = true;
  }
  check('leader can never roll storm call', !leaderGotStorm);
}

console.log('all 12 items fire with a real effect');
for (const item of ITEMS) {
  const state = createRace({ seed: 11 });
  state.variant = state.variants[0];
  state.phase = 'racing';
  state.racers.forEach((r, i) => { r.dist = 20000 - i * 700; r.position = i + 1; });
  const user = state.racers[4];
  user.item = item.id;
  user.itemCharges = item.id === 'triple-boost' ? 3 : 0;
  const before = JSON.stringify(state.racers.map((r) => [r.dist, r.boostT, r.shieldT, r.spinT, r.blindT]));
  const used = useItem(state, user);
  const after = JSON.stringify(state.racers.map((r) => [r.dist, r.boostT, r.shieldT, r.spinT, r.blindT]));
  const trapDropped = state.hazards.length > 0;
  check(`${item.id} applies`, used === item.id && (before !== after || trapDropped
    || user.magnetT > 0 || user.rocketT > 0 || user.crownT > 0));
}
{
  const state = createRace({ seed: 5 });
  state.variant = state.variants[0];
  state.phase = 'racing';
  state.racers.forEach((r, i) => { r.dist = 30000 - i * 800; });
  const leader = state.racers[0];
  const back = state.racers[7];
  back.item = 'storm-call';
  useItem(state, back);
  check('storm call spins the leader', leader.spinT > 0);
  leader.shieldT = 5; leader.spinT = 0;
  check('shield blocks a hit', hitRacer(state, leader, 'storm') === 'shielded' && leader.spinT === 0);
}

console.log('countdown, false start, drift, off-road');
{
  const state = createRace({ seed: 9 });
  state.variant = state.variants[0];
  for (let i = 0; i < 200 && state.phase === 'countdown'; i++) {
    updateRace(state, { steer: 0, throttle: true, brake: false, drift: false }, 1 / 30);
  }
  check('false start stalls the player', state.phase === 'racing' && state.player.stallT > 0.5);
}
{
  const state = createRace({ seed: 9 });
  state.variant = state.variants[0];
  for (let i = 0; i < 200 && state.phase === 'countdown'; i++) {
    updateRace(state, { steer: 0, throttle: false, brake: false, drift: false }, 1 / 30);
  }
  check('clean start, no stall', state.phase === 'racing' && state.player.stallT === 0);
  // Drift: hold steer+drift at speed, then release for the boost.
  state.player.speed = 10000;
  state.player.dist = 40000;
  for (let i = 0; i < 30; i++) {
    updateRace(state, { steer: 1, throttle: true, brake: false, drift: true }, 1 / 30);
  }
  const charged = state.player.driftCharge;
  updateRace(state, { steer: 0, throttle: true, brake: false, drift: false }, 1 / 30);
  check('drift charges then boosts on release',
    charged > 0.5 && state.player.boostT > 0.3, `charge ${charged.toFixed(2)}`);
  // Off-road drag caps speed.
  state.player.x = 2.0;
  state.player.boostT = 0;
  state.player.speed = 11000;
  for (let i = 0; i < 90; i++) {
    updateRace(state, { steer: 0, throttle: true, brake: false, drift: false }, 1 / 30);
    state.player.x = 2.0;
  }
  check('off-road caps speed hard', state.player.speed < 4200,
    `${Math.round(state.player.speed)} u/s`);
}

console.log('full auto-driven race (AI drives the player kart)');
{
  const state = createRace({ trackId: 'emberfall', difficultyId: 'pro', seed: 1234 });
  state.variant = state.variants[0];
  const lapEvents = [];
  let steps = 0;
  while (state.phase !== 'finished' && steps < 30 * 420) {
    const input = state.phase === 'countdown'
      ? { steer: 0, throttle: false, brake: false, drift: false }
      : aiInput(state, state.player, 1 / 30);
    updateRace(state, input, 1 / 30);
    for (const e of state.events) if (e.type === 'lap') lapEvents.push(e.lap);
    state.events.length = 0;
    steps++;
  }
  check('player finishes the race', state.phase === 'finished',
    `P${state.player.finishPosition}, ${state.time.toFixed(1)}s`);
  check('race length is sane (90-300s)', state.time > 90 && state.time < 300,
    `${state.time.toFixed(1)}s for ${TOTAL_LAPS} laps`);
  check('lap morph events fired for lap 2 and 3',
    lapEvents.includes(2) && lapEvents.includes(3), lapEvents.join(','));
  const standings = finalStandings(state);
  check('standings cover 8 racers, positions 1-8',
    standings.length === 8 && standings.every((s, i) => s.position === i + 1));
  const aiFinishedOrClose = state.racers.filter(
    (r) => r.finished || r.dist > TRACK_LEN * TOTAL_LAPS - TRACK_LEN * 0.4).length;
  check('whole field reaches the finish area', aiFinishedOrClose === 8,
    `${aiFinishedOrClose}/8`);
  check('best lap recorded', state.player.bestLapTime > 25 && state.player.bestLapTime < 90,
    `${state.player.bestLapTime?.toFixed(1)}s`);
}

console.log('cup points');
{
  const cup = { raceIndex: 0, points: {}, awarded: false };
  const state = createRace({ seed: 21, cup });
  state.variant = state.variants[0];
  state.phase = 'racing';
  state.racers.forEach((r, i) => { r.dist = TRACK_LEN * TOTAL_LAPS - 3000 - i * 900; r.speed = 11000; });
  for (let i = 0; i < 30 * 30 && state.phase !== 'finished'; i++) {
    updateRace(state, { steer: 0, throttle: true, brake: false, drift: false }, 1 / 30);
    state.events.length = 0;
  }
  const total = Object.values(cup.points).reduce((a, b) => a + b, 0);
  check('cup points awarded to all 8 (sum 58)', total === 58, `sum ${total}`);
}

console.log('AI corner braking, rubber band, storm rationing');
{
  check('corner limit: hairpin < bend < straight',
    cornerSpeedLimit(5) < cornerSpeedLimit(3)
    && cornerSpeedLimit(3) < cornerSpeedLimit(0)
    && cornerSpeedLimit(0) === MAX_SPEED,
    `${Math.round(cornerSpeedLimit(5))} / ${Math.round(cornerSpeedLimit(3))} / ${MAX_SPEED}`);
  // Place a kart at top speed 25 segments before the sharpest lap-3 corner:
  // the AI must lift or brake, and must not brake on a straight at low speed.
  const state = createRace({ seed: 31 });
  state.variant = state.variants[2];
  state.phase = 'racing';
  state.time = 100;
  const segs = state.variant.segments;
  let sharpIdx = 0;
  segs.forEach((seg, i) => {
    if (Math.abs(seg.curve) > Math.abs(segs[sharpIdx].curve)) sharpIdx = i;
  });
  const racer = state.racers[0];
  racer.dist = (sharpIdx - 25) * SEG_LEN;
  racer.speed = MAX_SPEED;
  racer.item = null;
  const fast = aiInput(state, racer, 1 / 30);
  check('AI lifts/brakes before a hairpin at top speed',
    fast.brake || !fast.throttle,
    `allowed ${Math.round(cornerSpeedAhead(state, racer))} vs speed ${MAX_SPEED}`);
  racer.speed = 5000;
  const slow = aiInput(state, racer, 1 / 30);
  check('AI does not brake when already slow for the corner', !slow.brake);
  // Rubber band is bounded and monotonic: behind = braver, ahead = lazier,
  // never more than ~5% either way however big the gap.
  const legend = createRace({ difficultyId: 'legend', seed: 31 });
  legend.variant = legend.variants[0];
  legend.phase = 'racing';
  const rival = legend.racers[0];
  rival.dist = legend.player.dist;
  const even = aiTargetSpeed(legend, rival, MAX_SPEED);
  rival.dist = legend.player.dist - TRACK_LEN; // same corner, band clamped
  const behind = aiTargetSpeed(legend, rival, MAX_SPEED);
  rival.dist = legend.player.dist + TRACK_LEN;
  const ahead = aiTargetSpeed(legend, rival, MAX_SPEED);
  check('rubber band bounded within 6% and monotonic',
    behind > even && even > ahead
    && behind / even < 1.06 && ahead / even > 0.94,
    `behind ${behind.toFixed(0)} even ${even.toFixed(0)} ahead ${ahead.toFixed(0)}`);
  // Storm rationing: held during the 20s field-wide cooldown and by leader.
  const stormState = createRace({ seed: 31 });
  stormState.variant = stormState.variants[0];
  stormState.phase = 'racing';
  stormState.time = 50;
  stormState.lastStormAt = 45;
  const holder = stormState.racers[3];
  holder.item = 'storm-call';
  holder.position = 4;
  holder.aiItemTimer = 0;
  check('AI holds Storm Call during cooldown',
    aiInput(stormState, holder, 1 / 30).useItem === false);
  stormState.lastStormAt = 20;
  holder.aiItemTimer = 0;
  check('AI fires Storm Call after cooldown',
    aiInput(stormState, holder, 1 / 30).useItem === true);
  holder.position = 1;
  holder.aiItemTimer = 0;
  check('leader AI never wastes Storm Call',
    aiInput(stormState, holder, 1 / 30).useItem === false);
}

console.log('minimap loops and staged shots');
{
  for (const track of TRACKS) {
    const pts = minimapPoints(track);
    let maxJump = 0;
    pts.forEach((pt, i) => {
      const next = pts[(i + 1) % pts.length];
      maxJump = Math.max(maxJump, Math.hypot(next[0] - pt[0], next[1] - pt[1]));
    });
    check(`${track.id}: minimap is a smooth closed loop in its box`,
      pts.length >= 100 && maxJump < 24
      && pts.every(([x, y]) => x > -6 && x < 156 && y > -6 && y < 110),
      `${pts.length} pts, max step ${maxJump.toFixed(1)}px`);
  }
  const cover = shotState('cover');
  const coverGaps = cover.racers.map((r) => r.dist - cover.player.dist);
  check('cover shot: all 8 karts in frame ahead of/at player',
    coverGaps.every((g) => g >= 0 && g <= 5600)
    && new Set(cover.racers.map((r) => r.name)).size === 8,
    coverGaps.map(Math.round).join(','));
  const bridge = shotState('bridge');
  const bridgeSeg = segmentAt(bridge.variant,
    ((bridge.player.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN);
  check('bridge shot: player is actually on the bridge', bridgeSeg.bridge === true,
    `segment ${bridgeSeg.index}`);
  const lap2 = bridge.variant.segments;
  const bridgeEnd = Math.max(...lap2.filter((seg) => seg.bridge).map((seg) => seg.index));
  const shortcutStart = lap2.findIndex((seg) => seg.shortcut);
  check('emberfall shortcut ramp opens just past the bridge exit',
    shortcutStart > bridgeEnd && shortcutStart - bridgeEnd <= 120,
    `bridge ends ${bridgeEnd}, shortcut ${shortcutStart}`);
}

console.log('legend auto-drive balance (full races, 6 seeds)');
{
  const positions = [];
  let allFinished = true;
  let stormsOk = true;
  for (const seed of [111, 222, 333, 444, 555, 666]) {
    const state = createRace({ trackId: 'emberfall', difficultyId: 'legend', seed });
    state.variant = state.variants[0];
    let steps = 0;
    const stormTimes = [];
    while (state.phase !== 'finished' && steps < 30 * 420) {
      const input = state.phase === 'countdown'
        ? { steer: 0, throttle: false, brake: false, drift: false }
        : aiInput(state, state.player, 1 / 30);
      updateRace(state, input, 1 / 30);
      for (const e of state.events) if (e.type === 'storm') stormTimes.push(state.time);
      state.events.length = 0;
      steps++;
    }
    positions.push(state.player.finishPosition);
    if (state.phase !== 'finished' || state.time < 100 || state.time > 200) allFinished = false;
    const gaps = stormTimes.slice(1).map((t, i) => t - stormTimes[i]);
    if (stormTimes.length > 6 || gaps.some((g) => g < 15)) stormsOk = false;
  }
  const avg = positions.reduce((a, b) => a + b, 0) / positions.length;
  check('legend: auto-driven player finishes every race in sane time', allFinished,
    `positions ${positions.join(',')}`);
  check('legend: challenging but winnable (avg position <= 6.5, a podium in 6)',
    avg <= 6.5 && Math.min(...positions) <= 3, `avg P${avg.toFixed(2)}`);
  check('legend: storms rationed in every race (>=15s apart, <=6 total)', stormsOk);
}

console.log('adversarial regressions');
{
  // Storm Call must never be wasted on a finished leader.
  const state = createRace({ seed: 5 });
  state.variant = state.variants[0];
  state.phase = 'racing';
  state.racers.forEach((r, i) => { r.dist = 100000 - i * 1000; });
  state.racers[0].finished = true;
  state.racers[0].finishPosition = 1;
  state.player.dist = 90000;
  state.player.item = 'storm-call';
  useItem(state, state.player);
  check('storm skips finished leader, hits next racer',
    state.racers[0].spinT === 0 && state.racers[1].spinT > 0);
  // Item use while spinning / finished is refused, item kept.
  state.player.item = 'ember-boost';
  state.player.spinT = 1;
  check('item refused while spinning', useItem(state, state.player) === null
    && state.player.item === 'ember-boost');
  state.player.spinT = 0;
  state.player.finished = true;
  check('item refused after finish', useItem(state, state.player) === null
    && state.player.item === 'ember-boost');
  // Cup points award exactly once even if finish logic re-runs.
  const cup = { raceIndex: 0, points: {}, awarded: false };
  const cupState = createRace({ seed: 21, cup });
  cupState.variant = cupState.variants[0];
  cupState.phase = 'racing';
  cupState.racers.forEach((r, i) => {
    r.dist = TRACK_LEN * TOTAL_LAPS - 3000 - i * 900; r.speed = 11000;
  });
  for (let i = 0; i < 30 * 30 && cupState.phase !== 'finished'; i++) {
    updateRace(cupState, { steer: 0, throttle: true, brake: false, drift: false }, 1 / 30);
    cupState.events.length = 0;
  }
  const once = JSON.stringify(cup.points);
  for (let i = 0; i < 90; i++) {
    updateRace(cupState, { steer: 0, throttle: true, brake: false, drift: false }, 1 / 30);
    cupState.events.length = 0;
  }
  // Drift + item + collision in the same moment: the hit wins, drift
  // charge is wiped and no drift boost is cashed while spinning.
  const clash = createRace({ seed: 31 });
  clash.variant = clash.variants[0];
  clash.phase = 'racing';
  clash.player.speed = 9500;
  clash.player.driftDir = 1;
  clash.player.driftCharge = 1.4;
  clash.player.item = 'ember-boost';
  useItem(clash, clash.player);
  hitRacer(clash, clash.player, 'ram', clash.racers[0]);
  clash.events.length = 0;
  for (let i = 0; i < 30; i++) {
    updateRace(clash,
      { steer: 1, throttle: true, brake: false, drift: true }, 1 / 30);
  }
  check('drift+item+collision: spin wipes drift, no drift boost',
    clash.player.spinT > 0 && clash.player.driftCharge === 0
    && !clash.events.some((e) => e.type === 'drift-boost'));
  check('cup points awarded once, never twice',
    JSON.stringify(cup.points) === once
    && Object.values(cup.points).reduce((a, b) => a + b, 0) === 58);
}

console.log('daily challenge');
{
  const a = dailyChallenge('2026-12-23');
  const b = dailyChallenge('2026-12-23');
  check('same date -> identical daily challenge',
    JSON.stringify(a) === JSON.stringify(b), a.label);
  const seen = new Set();
  let valid = true;
  for (let d = 1; d <= 60; d++) {
    const date = `2027-${String(1 + Math.floor(d / 28)).padStart(2, '0')}-${String((d % 28) + 1).padStart(2, '0')}`;
    const daily = dailyChallenge(date);
    seen.add(`${daily.trackId}:${daily.difficultyId}:${daily.weatherId}`);
    if (!TRACKS.some((t) => t.id === daily.trackId)
      || !WEATHERS.some((w) => w.id === daily.weatherId)
      || !['rookie', 'pro', 'legend'].includes(daily.difficultyId)) valid = false;
  }
  check('60 days of dailies are all valid combos', valid);
  check('daily reshuffles across days', seen.size >= 8, `${seen.size} combos in 60 days`);
  // Weather is a real physics effect: rain steering moves the kart less.
  const steerDist = (weatherId) => {
    const state = createRace({ seed: 9, weatherId });
    state.variant = state.variants[0];
    state.phase = 'racing';
    state.player.speed = 10000;
    for (let i = 0; i < 30; i++) {
      updateRace(state, { steer: 1, throttle: true, brake: false, drift: false }, 1 / 30);
      state.events.length = 0;
      state.player.speed = 10000;
    }
    return state.player.x;
  };
  check('rain grip < clear grip (weather changes physics)',
    steerDist('rain') < steerDist('clear') - 0.05,
    `rain ${steerDist('rain').toFixed(2)} vs clear ${steerDist('clear').toFixed(2)}`);
}

console.log('time trial + ghost');
{
  const state = createRace({ seed: 77, mode: 'timetrial' });
  state.variant = state.variants[0];
  check('time trial is solo (1 kart, no rivals)', state.racers.length === 1);
  check('time trial has no item pickups',
    checkPickup(state, state.player, state.variant) === false);
  // Auto-drive a full TT: ghost recorded on lap 1, delta live after that.
  let ghostEvents = 0;
  let sawDelta = false;
  let sawGhostPos = false;
  let steps = 0;
  while (state.phase !== 'finished' && steps < 30 * 420) {
    const input = state.phase === 'countdown'
      ? { steer: 0, throttle: false, brake: false, drift: false }
      : aiInput(state, state.player, 1 / 30);
    updateRace(state, input, 1 / 30);
    for (const e of state.events) if (e.type === 'ghost-best') ghostEvents++;
    state.events.length = 0;
    if (state.player.lap >= 2 && state.ghostDelta != null) sawDelta = true;
    if (state.ghostPos) sawGhostPos = true;
    steps++;
  }
  check('time trial finishes solo', state.phase === 'finished',
    `${state.time.toFixed(1)}s`);
  check('ghost recorded from best lap', Boolean(state.ghost?.samples.length > 100)
    && ghostEvents >= 1, `${state.ghost?.samples.length} samples`);
  check('live ghost delta + playback position during lap 2+',
    sawDelta && sawGhostPos);
  // Delta sign: ahead of ghost pace = negative, behind = positive.
  const ghost = { lapTime: 50, samples: [
    { t: 0, d: 0, x: 0 }, { t: 25, d: TRACK_LEN / 2, x: 0 }, { t: 50, d: TRACK_LEN, x: 0 },
  ] };
  check('ghost delta sign (ahead negative, behind positive)',
    ghostDeltaAt(ghost, 20, TRACK_LEN / 2) === -5
    && ghostDeltaAt(ghost, 30, TRACK_LEN / 2) === 5);
  // Ghost persistence round-trips through storage.
  const store = new Map();
  const fake = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  saveGhost('emberfall', 'ember', state.ghost, fake);
  const loaded = loadGhost('emberfall', 'ember', fake);
  check('ghost persists to storage and reloads',
    loaded && Math.abs(loaded.lapTime - state.ghost.lapTime) < 0.01
    && loaded.samples.length === state.ghost.samples.length);
  check('corrupt ghost storage reads as no ghost',
    loadGhost('emberfall', 'ember', { getItem: () => '{nope' }) === null);
}

console.log('achievements (12)');
{
  check('exactly 12 achievements', ACHIEVEMENTS.length === 12,
    ACHIEVEMENTS.map((a) => a.id).join(', '));
  check('achievement ids unique',
    new Set(ACHIEVEMENTS.map((a) => a.id)).size === 12);
  const store = new Map();
  const fake = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  const meta = loadMeta(fake);
  const tracker = createAchievementTracker(meta, fake);
  const fakeState = (mode, pos, gap = 9000) => ({
    mode, phase: 'racing', time: 60,
    racers: [{ isPlayer: true }, { isPlayer: false, dist: 100000 - gap }],
    player: {
      isPlayer: true, position: pos, finishPosition: pos, lap: 3,
      dist: 100000, speed: 0,
    },
  });
  tracker.beginRace();
  for (let i = 0; i < 10; i++) {
    tracker.observe({ type: 'drift-boost', tier: 2, racer: { isPlayer: true } });
  }
  for (let i = 0; i < 25; i++) {
    tracker.observe({ type: 'item-used', racer: { isPlayer: true } });
  }
  tracker.observe({ type: 'shield-block', kind: 'storm', racer: { isPlayer: true } });
  tracker.observe({ type: 'ghost-beaten', racer: { isPlayer: true } });
  const speedState = fakeState('single', 5);
  speedState.player.speed = 16500;
  tracker.tick(speedState);
  // Comeback: top-4, fall to last of 8, then podium.
  tracker.beginRace();
  const cb = fakeState('single', 3);
  cb.racers = Array.from({ length: 8 }, (_, i) => ({ isPlayer: i === 0 }));
  tracker.tick(cb);
  cb.player.position = 8;
  tracker.tick(cb);
  tracker.finish(fakeState('single', 1, 900), { cupChampion: true });
  tracker.finish(fakeState('daily', 4));
  const unlocked = meta.unlocked;
  const expected = ['drift-king', 'item-master', 'storm-survivor', 'ghost-buster',
    'speed-demon', 'comeback', 'first-win', 'podium', 'photo-finish',
    'cup-champion', 'meteor-dodger', 'daily-driver'];
  check('all 12 achievements unlock via their conditions',
    expected.every((id) => unlocked.has(id)) && unlocked.size === 12,
    `${unlocked.size}/12`);
  check('unlocks toast exactly once each', tracker.drainUnlocked().length === 12
    && tracker.drainUnlocked().length === 0);
  // Re-finishing does not re-unlock or double-toast.
  tracker.finish(fakeState('single', 1, 100), { cupChampion: true });
  check('no double unlock on repeat finish', tracker.drainUnlocked().length === 0);
  const reloaded = loadMeta(fake);
  check('achievements + stats persist in storage',
    reloaded.unlocked.size === 12 && reloaded.stats.driftTier2 === 10
    && reloaded.stats.itemsUsed === 25);
  saveMeta({ unlocked: new Set(['bogus-id']), stats: {} }, fake);
  check('unknown stored achievement ids are filtered',
    loadMeta(fake).unlocked.size === 0);
  // Meteor hit blocks Meteor Dodger.
  const meta2 = loadMeta(null);
  const tracker2 = createAchievementTracker(meta2, null);
  tracker2.beginRace();
  tracker2.observe({ type: 'hit', kind: 'meteor', racer: { isPlayer: true } });
  tracker2.finish(fakeState('single', 5));
  check('meteor hit blocks Meteor Dodger', !meta2.unlocked.has('meteor-dodger'));
}

console.log('menu modes');
{
  check('4 modes in menu', MODES.length === 4
    && MODES.map((m) => m.id).join(',') === 'single,cup,timetrial,daily');
  const ids = menuLayout().map((r) => r.id);
  check('menu layout has modes, achievements, start',
    ['mode:single', 'mode:cup', 'mode:timetrial', 'mode:daily',
      'achievements', 'start'].every((id) => ids.includes(id)), ids.join(' '));
  const panelIds = achievementsLayout().map((r) => r.id);
  check('achievements panel blocks underlying menu clicks',
    panelIds.length === 1 && panelIds[0] === 'ach-close');
  const regions = menuLayout();
  const overlapFree = regions.every((a, i) => regions.every((b, j) => i >= j
    || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y));
  check('menu regions do not overlap', overlapFree);
}


console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
