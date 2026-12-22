// Item behaviour: pickup, the roulette roll, all 12 effects, dropped traps
// and what happens when a kart gets hit. Pure simulation — visual/audio
// feedback is pushed onto state.events for main.js and the renderer.

import { ROULETTE_SECONDS, SEG_COUNT, SEG_LEN, TRACK_LEN } from './config.js';
import { ITEMS, rollItem } from './items-data.js';
import { segmentAt } from './track-build.js';

export function sortedByDist(state) {
  return [...state.racers].sort((a, b) => b.dist - a.dist);
}

// One hit lands on `target`. Shield, crown and rocket each refuse it in
// their own way; otherwise the kart spins and loses most of its speed.
export function hitRacer(state, target, kind, source = null) {
  if (target.finished) return 'finished';
  if (target.crownT > 0 || target.rocketT > 0) {
    state.events.push({ type: 'shrugged', racer: target, kind });
    return 'immune';
  }
  if (target.shieldT > 0) {
    target.shieldT = 0;
    state.events.push({ type: 'shield-block', racer: target, kind });
    return 'shielded';
  }
  if (target.spinT > 0) return 'already-spinning';
  target.spinT = kind === 'storm' ? 1.7 : 1.25;
  target.speed *= 0.22;
  target.driftCharge = 0;
  target.driftDir = 0;
  state.events.push({ type: 'hit', racer: target, kind, source });
  return 'spun';
}

function dropTrap(state, racer, type) {
  state.hazards.push({
    dist: racer.dist - SEG_LEN * 0.9,
    x: racer.x,
    type,
    owner: racer,
    ttl: 30,
    age: 0,
  });
  state.events.push({ type: 'drop', racer, kind: type });
}

// Fire the held item. Returns the item id used, or null if hands are empty.
// Triple Boost keeps its remaining charges in the item slot.
export function useItem(state, racer) {
  if (!racer.item || racer.spinT > 0 || racer.finished) return null;
  const id = racer.item;
  const order = sortedByDist(state);
  const myIndex = order.indexOf(racer);

  switch (id) {
    case 'ember-boost':
      racer.boostT = Math.max(racer.boostT, 1.25);
      break;
    case 'triple-boost':
      racer.boostT = Math.max(racer.boostT, 1.05);
      racer.itemCharges -= 1;
      if (racer.itemCharges > 0) {
        state.events.push({ type: 'boost', racer, kind: id });
        return id;
      }
      break;
    case 'ash-cloud': {
      let blinded = 0;
      for (const other of order.slice(0, myIndex)) {
        if (other.finished) continue;
        if (other.dist - racer.dist < 65000) {
          if (other.shieldT > 0) { other.shieldT = 0; continue; }
          if (other.crownT <= 0 && other.rocketT <= 0) { other.blindT = 2.6; blinded++; }
        }
      }
      state.events.push({ type: 'ash', racer, blinded });
      break;
    }
    case 'oil-slick':
      dropTrap(state, racer, 'oil');
      break;
    case 'peel-trap':
      dropTrap(state, racer, 'peel');
      break;
    case 'shield':
      racer.shieldT = 9;
      break;
    case 'magnet':
      racer.magnetT = 6;
      break;
    case 'storm-call': {
      state.lastStormAt = state.time;
      // Strike the leader still racing — never waste the bolt on a kart
      // that already finished (or on yourself when you lead).
      const target = order.find((r) => r !== racer && !r.finished);
      if (target) {
        state.events.push({ type: 'storm', racer, target });
        hitRacer(state, target, 'storm', racer);
      } else {
        racer.boostT = Math.max(racer.boostT, 0.9);
        state.events.push({ type: 'storm-miss', racer });
      }
      break;
    }
    case 'rocket-kart':
      racer.rocketT = 3.1;
      racer.spinT = 0;
      racer.blindT = 0;
      break;
    case 'swap-gate': {
      const ahead = order[myIndex - 1];
      if (ahead && ahead.dist - racer.dist < 3000) {
        const myDist = racer.dist; const myX = racer.x;
        racer.dist = ahead.dist; racer.x = ahead.x;
        ahead.dist = myDist; ahead.x = myX;
        state.events.push({ type: 'swap', racer, target: ahead });
      } else {
        racer.boostT = Math.max(racer.boostT, 0.9);
        state.events.push({ type: 'swap-miss', racer });
      }
      break;
    }
    case 'comet-crown':
      racer.crownT = 6;
      racer.spinT = 0;
      break;
    case 'phoenix-heart':
      racer.spinT = 0;
      racer.blindT = 0;
      racer.shieldT = Math.max(racer.shieldT, 5);
      racer.boostT = Math.max(racer.boostT, 0.8);
      break;
    default:
      return null;
  }
  racer.item = null;
  racer.itemCharges = 0;
  state.events.push({ type: 'item-used', racer, kind: id });
  if (id.includes('boost')) state.events.push({ type: 'boost', racer, kind: id });
  return id;
}

// Item boxes: floating rows on the track. Crossing a row with empty hands
// starts the roulette; the item itself is rolled immediately (position
// weighted) and revealed when the roulette stops.
export function checkPickup(state, racer, variant) {
  if (racer.item || racer.rouletteT > 0 || racer.finished
    || state.mode === 'timetrial') return false;
  const zInLap = ((racer.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  const seg = segmentAt(variant, zInLap);
  if (!seg.itemRow) return false;
  const reach = racer.magnetT > 0 ? 0.58 : 0.36;
  for (let slot = 0; slot < seg.itemRow.length; slot++) {
    if (Math.abs(racer.x - seg.itemRow[slot]) > reach) continue;
    const key = `${racer.lap}:${seg.index}:${slot}`;
    const respawnAt = state.boxesTaken.get(key) ?? -Infinity;
    if (state.time < respawnAt) continue;
    state.boxesTaken.set(key, state.time + 9);
    racer.pendingItem = rollItem(state.rng, racer.position);
    racer.rouletteT = ROULETTE_SECONDS;
    state.events.push({ type: 'pickup', racer });
    return true;
  }
  return false;
}

export function tickRoulette(state, racer, dt) {
  if (racer.rouletteT <= 0) return;
  racer.rouletteT -= dt;
  const cycle = Math.floor(state.time * 14) % ITEMS.length;
  racer.rouletteShown = ITEMS[cycle];
  if (racer.rouletteT <= 0 && racer.pendingItem) {
    racer.item = racer.pendingItem.id;
    racer.itemCharges = racer.item === 'triple-boost' ? 3 : 0;
    racer.rouletteShown = racer.pendingItem;
    racer.pendingItem = null;
    state.events.push({ type: 'item-ready', racer, kind: racer.item });
  }
}

// Dropped traps and lap-3 meteors. Returns how many karts were spun.
export function tickHazards(state, dt) {
  let spun = 0;
  for (const h of state.hazards) { h.ttl -= dt; h.age += dt; }
  state.hazards = state.hazards.filter((h) => h.ttl > 0);
  for (const racer of state.racers) {
    if (racer.finished || racer.speed < 800) continue;
    for (const h of state.hazards) {
      if (h.owner === racer && h.age < 1.2) continue;
      if (Math.abs(racer.dist - h.dist) < SEG_LEN * 0.55 && Math.abs(racer.x - h.x) < 0.34) {
        if (hitRacer(state, racer, h.type, h.owner) === 'spun') spun++;
        h.ttl = 0;
      }
    }
  }
  state.hazards = state.hazards.filter((h) => h.ttl > 0);
  return spun;
}

export { SEG_COUNT };
