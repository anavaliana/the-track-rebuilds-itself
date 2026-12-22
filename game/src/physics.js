// Kart movement: throttle, steering, centrifugal push in corners, drift
// charging, off-road drag, slipstream, boost pads and kart-to-kart bumps.
// One fixed-step function per kart; race.js calls it for the whole field.

import {
  ACCEL, BOOST_SPEED, BRAKE, CROWN_SPEED, DECEL, MAX_SPEED, OFFROAD_DECEL,
  OFFROAD_LIMIT, ROCKET_SPEED, STEER_RATE, TRACK_LEN, clamp,
} from './config.js';
import { aiInput, aiTargetSpeed } from './ai.js';
import { checkPickup, hitRacer, tickRoulette, useItem } from './items.js';
import { segmentAt } from './track-build.js';

function tickTimers(racer, dt) {
  for (const key of ['boostT', 'shieldT', 'magnetT', 'rocketT', 'crownT',
    'spinT', 'blindT', 'stallT', 'bumpCooldown']) {
    if (racer[key] > 0) racer[key] = Math.max(0, racer[key] - dt);
  }
  if (racer.jumpT > 0) racer.jumpT = Math.max(0, racer.jumpT - dt);
}

function slipstreamBonus(state, racer) {
  let best = 0;
  for (const other of state.racers) {
    if (other === racer) continue;
    const gap = other.dist - racer.dist;
    if (gap > 420 && gap < 2800 && Math.abs(other.x - racer.x) < 0.42) {
      best = Math.max(best, 1 - gap / 2800);
    }
  }
  racer.slipstream = best;
  return best * (racer.magnetT > 0 ? 1500 : 750);
}

export function stepRacer(state, racer, input, dt) {
  tickTimers(racer, dt);
  tickRoulette(state, racer, dt);
  const variant = state.variant;
  const zInLap = ((racer.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  const seg = segmentAt(variant, zInLap);
  const speedRatio = clamp(racer.speed / MAX_SPEED, 0, 1.4);

  if (input.useItem) useItem(state, racer);

  // --- target speed -------------------------------------------------------
  const weather = state.weather ?? { grip: 1, centrifugal: 1, top: 1 };
  let target = (racer.isPlayer
    ? MAX_SPEED * racer.stats.speed
    : aiTargetSpeed(state, racer, MAX_SPEED)) * weather.top;
  if (racer.boostT > 0) target = Math.max(target, BOOST_SPEED);
  if (racer.crownT > 0) target = Math.max(target, CROWN_SPEED);
  if (racer.rocketT > 0) target = ROCKET_SPEED;
  target += slipstreamBonus(state, racer);
  racer.offroad = Math.abs(racer.x) > 1 && !seg.bridge;
  if (racer.offroad && racer.rocketT <= 0) target = Math.min(target, OFFROAD_LIMIT);
  if (racer.spinT > 0 || racer.stallT > 0) target = Math.min(target, 900);

  // --- longitudinal -------------------------------------------------------
  if (racer.finished) {
    racer.speed = Math.max(4200, racer.speed - DECEL * dt);
  } else if (input.brake) {
    racer.speed = Math.max(0, racer.speed - BRAKE * dt);
  } else if (input.throttle || racer.rocketT > 0 || !racer.isPlayer) {
    const rate = (racer.offroad ? OFFROAD_DECEL : ACCEL * racer.stats.accel);
    if (racer.speed < target) racer.speed = Math.min(target, racer.speed + rate * dt);
    else racer.speed = Math.max(target, racer.speed - DECEL * 1.6 * dt);
  } else {
    racer.speed = Math.max(0, racer.speed - DECEL * dt);
  }

  // --- steering -----------------------------------------------------------
  let steer = clamp(input.steer ?? 0, -1, 1);
  if (racer.rocketT > 0) {
    const line = clamp(-seg.curve * 0.09, -0.8, 0.8);
    steer = clamp((line - racer.x) * 3, -1, 1);
  }
  if (racer.blindT > 0 && racer.isPlayer) {
    steer += Math.sin(state.time * 7) * 0.35;
  }
  const drifting = input.drift && Math.abs(steer) > 0.3 && racer.speed > 5800
    && racer.spinT <= 0 && racer.rocketT <= 0;
  if (drifting) {
    racer.driftDir = Math.sign(steer);
    racer.driftCharge += dt * (racer.stats.handling > 1.1 ? 1.6 : 1);
    racer.speed = Math.max(5200, racer.speed - 500 * dt);
  } else if (racer.driftDir !== 0) {
    // Drift released: cash the charge in as a boost, tiered by hold time.
    if (racer.driftCharge >= 1.35) {
      racer.boostT = Math.max(racer.boostT, 1.15);
      state.events.push({ type: 'drift-boost', racer, tier: 2 });
    } else if (racer.driftCharge >= 0.5) {
      racer.boostT = Math.max(racer.boostT, 0.55);
      state.events.push({ type: 'drift-boost', racer, tier: 1 });
    }
    racer.driftDir = 0;
    racer.driftCharge = 0;
  }
  racer.steerVisual += ((drifting ? steer * 1.6 : steer) - racer.steerVisual) * Math.min(1, dt * 10);

  if (racer.spinT <= 0 && racer.stallT <= 0) {
    const steerPower = STEER_RATE * racer.stats.handling * weather.grip
      * clamp(speedRatio, 0.18, 1.12) * (drifting ? 1.45 : 1);
    racer.x += steer * steerPower * dt;
    // Corners throw the kart outward; that is what drifting fights.
    // Daily-challenge weather (rain, ash gusts) shoves harder still.
    racer.x -= seg.curve * speedRatio * speedRatio * 0.082
      * weather.centrifugal * dt;
  }
  racer.x = clamp(racer.x, -2.6, 2.6);
  if (seg.bridge) racer.x = clamp(racer.x, -1.25, 1.25); // bridge rails

  // --- advance ------------------------------------------------------------
  racer.dist += racer.speed * dt;

  // Shortcut ramp boost pads (lap 2+): a jump and a kick.
  const newSeg = segmentAt(variant, ((racer.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN);
  if (newSeg.boostPad && Math.abs(racer.x) < 0.85 && racer.speed > 3000) {
    if (racer.boostT < 0.65) {
      racer.boostT = 0.85;
      racer.jumpT = 0.55;
      state.events.push({ type: 'ramp', racer });
    }
  }
  checkPickup(state, racer, variant);
}

// Kart-to-kart contact: shove apart, scrub speed, and a crowned or rocket
// kart simply bowls the other one over.
export function resolveBumps(state) {
  const racers = state.racers;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i]; const b = racers[j];
      const dDist = a.dist - b.dist;
      if (Math.abs(dDist) > 300 || Math.abs(a.x - b.x) > 0.44) continue;
      if (a.crownT > 0 || a.rocketT > 0) { hitRacer(state, b, 'ram', a); continue; }
      if (b.crownT > 0 || b.rocketT > 0) { hitRacer(state, a, 'ram', b); continue; }
      const push = (a.x <= b.x ? -1 : 1) * 0.05;
      a.x += push; b.x -= push;
      const slower = a.speed < b.speed ? a : b;
      const faster = slower === a ? b : a;
      if (Math.abs(a.speed - b.speed) > 1400 && faster.bumpCooldown <= 0) {
        faster.speed *= 0.94;
        faster.bumpCooldown = 0.6;
        state.events.push({ type: 'bump', racer: faster, other: slower });
      }
    }
  }
}

export function stepField(state, playerInput, dt) {
  for (const racer of state.racers) {
    const input = racer.isPlayer ? playerInput : aiInput(state, racer, dt);
    stepRacer(state, racer, input, dt);
  }
  resolveBumps(state);
}
