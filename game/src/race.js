// Race direction: countdown and false starts, lap counting, the track
// rebuilding itself under the player each lap, lap-3 meteors, positions,
// the finish, standings and cup points. updateRace() is the one entry
// point both the browser loop and the headless tests drive.

import { BANNER_SECONDS, POINTS_TABLE, SEG_LEN, TOTAL_LAPS, TRACK_LEN } from './config.js';
import { tickHazards } from './items.js';
import { stepField } from './physics.js';
import { spawnConfetti, spawnLightning, spawnParticles, updateFx } from './fx.js';
import { currentVariant } from './state.js';

export function showBanner(state, title, sub) {
  state.banner = { title, sub, t: BANNER_SECONDS };
}

function updatePositions(state) {
  const order = [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishPosition - b.finishPosition;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  order.forEach((racer, i) => { racer.position = i + 1; });
  state.standings = order;
  return order;
}

function awardCupPoints(state) {
  if (!state.cup || state.cup.awarded) return;
  state.cup.awarded = true;
  updatePositions(state).forEach((racer, i) => {
    state.cup.points[racer.name] = (state.cup.points[racer.name] ?? 0) + POINTS_TABLE[i];
  });
}

function checkLapsAndFinish(state) {
  for (const racer of state.racers) {
    if (racer.finished) continue;
    const lapNow = Math.floor(Math.max(0, racer.dist) / TRACK_LEN) + 1;
    if (racer.dist >= TOTAL_LAPS * TRACK_LEN) {
      racer.finished = true;
      racer.finishTime = state.time;
      const already = state.racers.filter((r) => r.finished && r !== racer).length;
      racer.finishPosition = already + 1;
      racer.lastLapTime = state.time - racer.lapStartTime;
      if (racer.bestLapTime == null || racer.lastLapTime < racer.bestLapTime) {
        racer.bestLapTime = racer.lastLapTime;
      }
      state.events.push({ type: 'finished', racer });
      if (racer.isPlayer) {
        finalizeGhostLap(state, racer.lastLapTime);
        state.phase = 'finished';
        awardCupPoints(state);
        if (racer.finishPosition === 1) spawnConfetti(state);
        showBanner(state,
          state.mode === 'timetrial' ? 'TIME TRIAL COMPLETE!'
            : racer.finishPosition === 1 ? '1st — YOU CROSS FIRST!'
              : `FINISH — ${racer.finishPosition} of ${state.racers.length}`,
          state.mode === 'timetrial'
            ? 'Your best lap is saved as the ghost to beat.'
            : 'The track stops rebuilding. For now.');
      }
      continue;
    }
    if (lapNow > racer.lap && racer.dist > 0) {
      racer.lastLapTime = state.time - racer.lapStartTime;
      if (racer.bestLapTime == null || racer.lastLapTime < racer.bestLapTime) {
        racer.bestLapTime = racer.lastLapTime;
      }
      racer.lapStartTime = state.time;
      racer.lap = Math.min(lapNow, TOTAL_LAPS);
      if (racer.isPlayer) {
        finalizeGhostLap(state, racer.lastLapTime);
        // THE LAW: the circuit rebuilds itself under you.
        state.variant = currentVariant(state);
        const morph = state.variant.morph;
        showBanner(state, morph.banner, morph.sub);
        state.events.push({ type: 'lap', racer, lap: racer.lap });
        spawnParticles(state, {
          kind: 'ring', dist: racer.dist + SEG_LEN * 4, x: 0, count: 40,
          colors: ['#ffd23e', '#ff7a2a', '#22ffe0'], spread: 700, lift: 420, ttl: 1.2,
        });
      }
    }
  }
}


// --- time-trial ghost -------------------------------------------------------
// Record the player's lap as (lapTime, lapDistance, x) samples every 0.1s.
// A lap that beats the stored ghost replaces it (event 'ghost-best' lets
// main.js persist it; 'ghost-beaten' feeds the achievement). Playback
// interpolates the ghost at the current lap time, and the live delta is
// how long the ghost needed to reach the player's current distance minus
// the player's lap time — negative means you are ahead of yourself.
function lapLocalDist(racer) {
  return ((racer.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
}

function sampleAt(samples, key, value) {
  if (!samples.length) return null;
  if (value <= samples[0][key]) return samples[0];
  const last = samples[samples.length - 1];
  if (value >= last[key]) return last;
  let lo = 0; let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid][key] <= value) lo = mid; else hi = mid;
  }
  const a = samples[lo]; const b = samples[hi];
  const span = b[key] - a[key] || 1;
  const f = (value - a[key]) / span;
  return { t: a.t + (b.t - a.t) * f, d: a.d + (b.d - a.d) * f, x: a.x + (b.x - a.x) * f };
}

export function ghostDeltaAt(ghost, lapTime, lapDist) {
  if (!ghost?.samples?.length) return null;
  const atDist = sampleAt(ghost.samples, 'd', lapDist);
  return lapTime - atDist.t;
}

function tickGhost(state, dt) {
  if (state.mode !== 'timetrial' || state.phase !== 'racing') return;
  const p = state.player;
  const lapTime = state.time - p.lapStartTime;
  const d = lapLocalDist(p);
  // Recording starts once the kart is actually on the lap (past the line),
  // so grid offset never pollutes the samples.
  if (p.dist >= (p.lap - 1) * TRACK_LEN) {
    state.ghostRecT += dt;
    if (state.ghostRecT >= 0.1 || state.ghostRec.length === 0) {
      state.ghostRecT = 0;
      state.ghostRec.push({ t: lapTime, d, x: p.x });
    }
  }
  if (state.ghost?.samples?.length) {
    const atTime = sampleAt(state.ghost.samples, 't', lapTime);
    state.ghostPos = lapTime <= state.ghost.lapTime + 0.5
      ? { dist: (p.lap - 1) * TRACK_LEN + atTime.d, x: atTime.x }
      : null;
    state.ghostDelta = ghostDeltaAt(state.ghost, lapTime, d);
  } else {
    state.ghostPos = null;
    state.ghostDelta = null;
  }
}

function finalizeGhostLap(state, lapTime) {
  if (state.mode !== 'timetrial') return;
  const samples = state.ghostRec;
  state.ghostRec = [];
  state.ghostRecT = 0;
  if (samples.length < 20 || !(lapTime > 5)) return;
  const hadGhost = Boolean(state.ghost?.samples?.length);
  if (!hadGhost || lapTime < state.ghost.lapTime) {
    state.ghost = { samples, lapTime };
    state.events.push({ type: 'ghost-best', ghost: state.ghost });
    if (hadGhost) state.events.push({ type: 'ghost-beaten', racer: state.player });
  }
}

function tickMeteors(state, dt) {
  if (state.player.lap < 3 || state.phase !== 'racing'
    || state.mode === 'timetrial') return;
  state.meteorTimer -= dt;
  if (state.meteorTimer <= 0) {
    state.meteorTimer = state.rng.range(2.6, 4.6);
    const target = state.rng.pick(state.racers);
    state.meteors.push({
      dist: target.dist + SEG_LEN * state.rng.range(52, 82),
      x: state.rng.range(-0.8, 0.8),
      t: 0,
      fallTime: 1.15,
    });
    state.events.push({ type: 'meteor-incoming' });
  }
  for (const m of state.meteors) {
    m.t += dt;
    if (m.t >= m.fallTime && !m.landed) {
      m.landed = true;
      state.hazards.push({
        dist: m.dist, x: m.x, type: 'meteor', owner: null, ttl: 7, age: 2,
      });
      spawnParticles(state, {
        kind: 'spark', dist: m.dist, x: m.x, count: 30,
        colors: ['#ff7a2a', '#ffd23e', '#9aa3b2'], spread: 520, lift: 380,
      });
      state.events.push({ type: 'meteor-land', dist: m.dist });
    }
  }
  state.meteors = state.meteors.filter((m) => m.t < m.fallTime + 0.4);
}

function consumeFxEvents(state) {
  for (const e of state.events) {
    if (e.type === 'storm' && e.target) spawnLightning(state, e.target);
    if (e.type === 'hit' && e.racer) {
      spawnParticles(state, {
        kind: 'spark', dist: e.racer.dist, x: e.racer.x, count: 18,
        colors: ['#ffffff', '#ffd23e'], spread: 380, lift: 260,
      });
    }
    if (e.type === 'pickup' && e.racer) {
      spawnParticles(state, {
        kind: 'spark', dist: e.racer.dist, x: e.racer.x, count: 12,
        colors: ['#ffd23e', '#ff2e88', '#37c8e8'], spread: 300, lift: 300,
      });
    }
  }
}

export function updateRace(state, playerInput, dt) {
  if (!state.variant) state.variant = currentVariant(state);
  if (state.banner) {
    state.banner.t -= dt;
    if (state.banner.t <= 0) state.banner = null;
  }
  updateFx(state, dt);

  if (state.phase === 'countdown') {
    if (playerInput.throttle && state.countdownT > 0.55) state.falseStart = true;
    state.countdownT -= dt;
    const shown = Math.ceil(state.countdownT - 0.6);
    if (shown !== state.countdownShown && shown >= 0) {
      state.countdownShown = shown;
      state.events.push({ type: shown === 0 ? 'go' : 'countdown-beep', n: shown });
    }
    if (state.countdownT <= 0.6 && state.phase === 'countdown') {
      state.phase = 'racing';
      state.time = 0;
      for (const racer of state.racers) {
        racer.lapStartTime = 0;
        if (!racer.isPlayer) racer.stallT = state.rng.range(0, 0.45);
      }
      if (state.falseStart) {
        state.player.stallT = 1.35;
        showBanner(state, 'FALSE START!', 'You jumped the lights — engine stalled.');
        state.events.push({ type: 'false-start' });
      } else {
        const morph = state.variant.morph;
        showBanner(state, morph.banner, morph.sub);
      }
    }
    updatePositions(state);
    return state;
  }

  state.time += dt;
  stepField(state, playerInput, dt);
  tickHazards(state, dt);
  tickMeteors(state, dt);
  checkLapsAndFinish(state);
  tickGhost(state, dt);
  updatePositions(state);
  consumeFxEvents(state);
  return state;
}

export function finalStandings(state) {
  return updatePositions(state).map((racer, i) => ({
    position: i + 1,
    name: racer.name,
    isPlayer: racer.isPlayer,
    color: racer.color,
    time: racer.finishTime,
    bestLap: racer.bestLapTime,
    points: POINTS_TABLE[i],
  }));
}
