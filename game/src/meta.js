// Meta systems that live outside a single race: the 12 achievements, the
// Daily Challenge seed, and localStorage persistence for unlocks and
// time-trial ghosts. Pure logic with an injectable storage object, so the
// headless tests can drive every unlock condition without a browser.

import { DIFFICULTIES } from './config.js';
import { hashSeed, makeRng } from './rng.js';
import { TRACKS } from './tracks-data.js';

export const ACHIEVEMENTS = [
  { id: 'first-win', icon: '🏆', name: 'First Win', desc: 'Win any race' },
  { id: 'podium', icon: '🥉', name: 'Podium Finish', desc: 'Finish in the top 3' },
  { id: 'drift-king', icon: '👑', name: 'Drift King', desc: 'Land 10 tier-2 drift boosts' },
  { id: 'storm-survivor', icon: '⛈', name: 'Storm Survivor', desc: 'Block a Storm Call with a shield' },
  { id: 'cup-champion', icon: '🏅', name: 'Cup Champion', desc: 'Win the 3-race cup' },
  { id: 'photo-finish', icon: '📸', name: 'Photo Finish', desc: 'Win with 2nd place right on your bumper' },
  { id: 'item-master', icon: '🎁', name: 'Item Master', desc: 'Use 25 items across all races' },
  { id: 'comeback', icon: '🔥', name: 'Comeback Kid', desc: 'Fall to 8th after running top-4, still podium' },
  { id: 'ghost-buster', icon: '👻', name: 'Ghost Buster', desc: 'Beat your own time-trial ghost lap' },
  { id: 'daily-driver', icon: '📅', name: 'Daily Driver', desc: 'Finish a Daily Challenge' },
  { id: 'meteor-dodger', icon: '☄', name: 'Meteor Dodger', desc: 'Finish lap 3 without a meteor hit' },
  { id: 'speed-demon', icon: '🚀', name: 'Speed Demon', desc: 'Reach rocket-kart speed (16,000 u/s)' },
];

export const WEATHERS = [
  { id: 'clear', name: 'CLEAR SKIES', icon: '☀', grip: 1, centrifugal: 1, top: 1,
    desc: 'Perfect grip, no excuses' },
  { id: 'rain', name: 'RAIN', icon: '🌧', grip: 0.82, centrifugal: 1.16, top: 0.99,
    desc: 'Slippery steering, corners push harder' },
  { id: 'gusts', name: 'ASH GUSTS', icon: '💨', grip: 0.95, centrifugal: 1.34, top: 1,
    desc: 'Crosswind shoves you wide in every bend' },
  { id: 'heat', name: 'HEATWAVE', icon: '🔥', grip: 0.94, centrifugal: 1.05, top: 1.03,
    desc: 'Hot tarmac: faster, a little loose' },
];
export const WEATHER_BY_ID = Object.fromEntries(WEATHERS.map((w) => [w.id, w]));

// One challenge per calendar day, identical for everyone: the date string
// seeds the circuit, difficulty and weather. Same date -> same challenge,
// always; tomorrow reshuffles.
export function dailyChallenge(date = new Date()) {
  const dateKey = typeof date === 'string' ? date
    : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      + `-${String(date.getDate()).padStart(2, '0')}`;
  const rng = makeRng(hashSeed(`daily:${dateKey}`));
  const track = TRACKS[rng.int(0, TRACKS.length - 1)];
  const difficulty = DIFFICULTIES[rng.int(0, DIFFICULTIES.length - 1)];
  // Weather is weighted away from plain clear skies: a daily should bite.
  const weather = rng.weighted([
    { ...WEATHERS[0], weight: 1 }, { ...WEATHERS[1], weight: 2 },
    { ...WEATHERS[2], weight: 2 }, { ...WEATHERS[3], weight: 1.5 },
  ]);
  return {
    dateKey,
    trackId: track.id,
    trackName: track.name,
    difficultyId: difficulty.id,
    difficultyName: difficulty.name,
    weatherId: weather.id,
    weatherName: weather.name,
    seed: hashSeed(`daily-race:${dateKey}`),
    label: `DAILY ${dateKey} — ${track.name} • ${difficulty.name} • ${weather.icon} ${weather.name}`,
  };
}

const ACH_KEY = 'track-rebuilds-achievements-v1';
const ghostKey = (trackId, kartId) => `track-rebuilds-ghost-${trackId}-${kartId}`;

function safeStorage(storage) {
  if (storage) return storage;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function loadMeta(storage) {
  const store = safeStorage(storage);
  try {
    const raw = store?.getItem(ACH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        unlocked: new Set((parsed.unlocked ?? [])
          .filter((id) => ACHIEVEMENTS.some((a) => a.id === id))),
        stats: { driftTier2: 0, itemsUsed: 0, ...(parsed.stats ?? {}) },
      };
    }
  } catch { /* corrupted/blocked storage: start fresh, never crash */ }
  return { unlocked: new Set(), stats: { driftTier2: 0, itemsUsed: 0 } };
}

export function saveMeta(meta, storage) {
  const store = safeStorage(storage);
  try {
    store?.setItem(ACH_KEY, JSON.stringify({
      unlocked: [...meta.unlocked], stats: meta.stats,
    }));
  } catch { /* private mode etc: unlocks simply do not persist */ }
}

export function loadGhost(trackId, kartId, storage) {
  const store = safeStorage(storage);
  try {
    const raw = store?.getItem(ghostKey(trackId, kartId));
    if (!raw) return null;
    const ghost = JSON.parse(raw);
    if (!Array.isArray(ghost.samples) || ghost.samples.length < 10
      || !Number.isFinite(ghost.lapTime)) return null;
    return ghost;
  } catch { return null; }
}

export function saveGhost(trackId, kartId, ghost, storage) {
  const store = safeStorage(storage);
  try {
    // Round samples so a best lap stays a few KB in localStorage.
    const samples = ghost.samples.map((s) => ({
      t: Math.round(s.t * 100) / 100,
      d: Math.round(s.d),
      x: Math.round(s.x * 100) / 100,
    }));
    store?.setItem(ghostKey(trackId, kartId),
      JSON.stringify({ lapTime: ghost.lapTime, samples }));
    return true;
  } catch { return false; }
}

// Watches race events + per-frame state and unlocks achievements exactly
// once. main.js feeds it; tests feed it synthetic events. Newly unlocked
// achievements queue up for the toast renderer via drainUnlocked().
export function createAchievementTracker(meta, storage) {
  const queue = [];
  let race = null; // per-race flags, reset by beginRace()

  function unlock(id) {
    if (meta.unlocked.has(id)) return false;
    meta.unlocked.add(id);
    queue.push(ACHIEVEMENTS.find((a) => a.id === id));
    saveMeta(meta, storage);
    return true;
  }

  return {
    meta,
    beginRace() {
      race = { wasTop4: false, fellToLast: false, meteorHit: false, maxSpeed: 0 };
    },
    observe(event) {
      if (!race) this.beginRace();
      const mine = event.racer?.isPlayer;
      if (event.type === 'drift-boost' && mine && event.tier === 2) {
        meta.stats.driftTier2 += 1;
        if (meta.stats.driftTier2 >= 10) unlock('drift-king');
        saveMeta(meta, storage);
      } else if (event.type === 'item-used' && mine) {
        meta.stats.itemsUsed += 1;
        if (meta.stats.itemsUsed >= 25) unlock('item-master');
        saveMeta(meta, storage);
      } else if (event.type === 'shield-block' && mine && event.kind === 'storm') {
        unlock('storm-survivor');
      } else if (event.type === 'hit' && mine && event.kind === 'meteor') {
        race.meteorHit = true;
      } else if (event.type === 'ghost-beaten') {
        unlock('ghost-buster');
      }
    },
    tick(state) {
      if (!race) this.beginRace();
      if (state.phase !== 'racing') return;
      const p = state.player;
      race.maxSpeed = Math.max(race.maxSpeed, p.speed);
      if (race.maxSpeed >= 16000) unlock('speed-demon');
      if (state.racers.length > 1 && state.time > 8) {
        if (p.position <= 4) race.wasTop4 = true;
        else if (race.wasTop4 && p.position >= state.racers.length) {
          race.fellToLast = true;
        }
      }
    },
    // cupChampion: true only when this finish also sealed the cup.
    finish(state, { cupChampion = false } = {}) {
      if (!race) this.beginRace();
      const p = state.player;
      const pos = p.finishPosition ?? p.position;
      if (state.mode === 'daily') unlock('daily-driver');
      if (state.mode !== 'timetrial') {
        if (pos === 1) unlock('first-win');
        if (pos <= 3) unlock('podium');
        if (pos <= 3 && race.fellToLast) unlock('comeback');
        if (pos === 1) {
          const second = state.racers
            .filter((r) => !r.isPlayer)
            .sort((a, b) => b.dist - a.dist)[0];
          if (second && p.dist - second.dist < 2500) unlock('photo-finish');
        }
      }
      if (cupChampion) unlock('cup-champion');
      if (p.lap >= 3 && !race.meteorHit) unlock('meteor-dodger');
      saveMeta(meta, storage);
    },
    drainUnlocked() {
      const out = [...queue];
      queue.length = 0;
      return out;
    },
  };
}
