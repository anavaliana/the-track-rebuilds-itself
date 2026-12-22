// Rival brains. Each AI picks a target line (its personality offset, bent
// by the corner ahead), brakes for sharp corners it can see coming, avoids
// traps, decides when to fire its item, and gets a gentle rubber-band so
// the pack stays a race instead of a parade. The same controller can drive
// the player kart in headless tests, which is how we prove a full race is
// finishable — including on Legend.

import { MAX_SPEED, SEG_LEN, TRACK_LEN, clamp } from './config.js';
import { segmentAt } from './track-build.js';

// How fast a kart may take a corner of this sharpness. Gentle bends are
// flat-out; the lap-3 hairpins (curve ~5) demand a real lift.
export function cornerSpeedLimit(curve) {
  const sharp = Math.max(0, Math.abs(curve) - 1.2);
  return MAX_SPEED * clamp(1 - sharp * 0.085, 0.62, 1);
}

// The fastest the kart may be going *right now* given every corner in the
// next ~85 segments: a far corner allows more speed than the same corner
// at the bumper, by braking-distance physics (v² = vCorner² + 2·a·d).
export function cornerSpeedAhead(state, racer) {
  const variant = state.variant;
  const zInLap = ((racer.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  let allowed = Infinity;
  for (let k = 0; k <= 84; k += 6) {
    const seg = segmentAt(variant, zInLap + SEG_LEN * k);
    const limit = cornerSpeedLimit(seg.curve);
    if (limit >= MAX_SPEED) continue;
    const distAhead = k * SEG_LEN;
    allowed = Math.min(allowed, Math.sqrt(limit * limit + 2 * 6500 * distAhead));
  }
  return allowed;
}

export function aiInput(state, racer, dt) {
  const variant = state.variant;
  const zInLap = ((racer.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  const ahead = segmentAt(variant, zInLap + SEG_LEN * 48);
  const here = segmentAt(variant, zInLap);

  // Racing line: personality offset, pulled to the inside of the next bend.
  let targetX = racer.line - clamp(ahead.curve, -4, 4) * 0.11;
  targetX += Math.sin(state.time * 0.7 + racer.aiWobble) * 0.08;

  // Dodge the nearest trap or rival directly ahead.
  for (const h of state.hazards) {
    const gap = h.dist - racer.dist;
    if (gap > 0 && gap < SEG_LEN * 40 && Math.abs(h.x - racer.x) < 0.5) {
      targetX = h.x + (racer.x >= h.x ? 0.85 : -0.85);
    }
  }
  for (const other of state.racers) {
    if (other === racer) continue;
    const gap = other.dist - racer.dist;
    if (gap > 0 && gap < SEG_LEN * 16 && Math.abs(other.x - racer.x) < 0.42) {
      targetX = other.x + (racer.x >= other.x ? 0.8 : -0.8);
    }
  }
  // Aim for an item box when empty-handed and a row is coming up.
  if (!racer.item && racer.rouletteT <= 0) {
    for (let k = 16; k < 130; k += 8) {
      const seg = segmentAt(variant, zInLap + SEG_LEN * k);
      if (seg.itemRow) {
        let best = seg.itemRow[0];
        for (const bx of seg.itemRow) {
          if (Math.abs(bx - racer.x) < Math.abs(best - racer.x)) best = bx;
        }
        targetX = best;
        break;
      }
    }
  }
  targetX = clamp(targetX, -0.92, 0.92);

  const steer = clamp((targetX - racer.x) * 2.4, -1, 1);
  const cornerLoad = Math.abs(here.curve) + Math.abs(ahead.curve) * 0.6;
  const wantsDrift = cornerLoad > 4.6 && Math.abs(steer) > 0.55 && racer.speed > 7000;

  // Brake for the corner ahead, not in it: if current speed would arrive
  // at the sharpest visible bend faster than that bend allows, brake now.
  // Boost/rocket/crown karts are exempt — that is the point of the item.
  const allowed = cornerSpeedAhead(state, racer);
  const exempt = racer.boostT > 0 || racer.rocketT > 0 || racer.crownT > 0;
  // Lift first (coast), brake hard only when well over the corner's limit:
  // smooth entries instead of a brake/throttle sawtooth.
  const braking = !exempt && racer.speed > allowed + 900;
  const lifting = !exempt && racer.speed > allowed + 150;

  // Item use: on a timer scaled by aggression, sooner for defensive items.
  // Storm Call is rationed: one lightning strike per 20 seconds across the
  // whole field, and the leader never wastes one on second place.
  racer.aiItemTimer -= dt * (0.5 + racer.aggression);
  let useItemNow = false;
  if (racer.item && racer.aiItemTimer <= 0) {
    const stormHeld = racer.item === 'storm-call'
      && (racer.position <= 1 || state.time - (state.lastStormAt ?? -Infinity) < 20);
    if (stormHeld) {
      racer.aiItemTimer = 0.4; // check again shortly, keep holding it
    } else {
      useItemNow = true;
      racer.aiItemTimer = state.rng.range(3.0, 6.5) / state.difficulty.aiItemRate;
    }
  }

  return {
    steer,
    throttle: !braking && !lifting,
    brake: braking,
    drift: wantsDrift && !braking,
    useItem: useItemNow,
  };
}

// How fast this rival wants to go right now: skill × difficulty, bent by
// the rubber band (behind the player = a little braver, ahead = a little
// lazier), capped by the corner ahead so rivals lift before they brake,
// and slowed by blindness from an ash cloud. The rubber band is bounded:
// at most ±4.5% of top speed, however far the gap grows.
export function aiTargetSpeed(state, racer, baseMax) {
  let target = baseMax * racer.skill * state.difficulty.aiSpeed;
  if (!racer.isPlayer) {
    const gapToPlayer = racer.dist - state.player.dist;
    const band = clamp(-gapToPlayer / 45000, -1, 1);
    target *= 1 + band * 0.045 * state.difficulty.rubber;
  }
  if (racer.blindT > 0) target *= 0.62;
  if (racer.boostT <= 0 && racer.rocketT <= 0 && racer.crownT <= 0) {
    target = Math.min(target, cornerSpeedAhead(state, racer) + 500);
  }
  return target;
}
