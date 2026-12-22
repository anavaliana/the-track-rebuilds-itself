// Builds one lap variant of a circuit: the segment list the physics and the
// renderer share. Lap 2 raises the bridge and opens the shortcut ramp;
// lap 3 sharpens every curve and raises the hills. Same segment count every
// lap, so a kart's distance always maps onto the rebuilt track.

import { SEG_COUNT, SEG_LEN } from './config.js';
import { makeRng } from './rng.js';

const SCENERY_KINDS = {
  volcano: ['rock', 'deadtree', 'crystal', 'torch', 'rock', 'crystal'],
  glacier: ['pine', 'ice', 'crystal', 'pine', 'torch', 'ice'],
  harbor: ['container', 'lamp', 'crate', 'container', 'lamp', 'crane'],
};

export function buildVariant(track, lap) {
  const rng = makeRng(track.seed + lap * 7919);
  const curveScale = lap === 3 ? 1.38 : lap === 2 ? 1.12 : 1.0;
  const hillScale = lap === 3 ? 1.3 : lap === 2 ? 1.15 : 1.0;

  // Expand sections into per-segment curve/hill targets.
  const rawCurve = [];
  const rawHill = [];
  for (const [count, curve, hill] of track.sections) {
    // Section counts are authored in eighths; a lap is 2560 segments so a
    // lap takes roughly 45-55 seconds at racing speed.
    for (let i = 0; i < count * 8; i++) {
      rawCurve.push(curve * curveScale);
      rawHill.push(hill * hillScale);
    }
  }
  while (rawCurve.length < SEG_COUNT) { rawCurve.push(0); rawHill.push(0); }

  // Smooth curves so corners ease in and out instead of snapping.
  const curve = rawCurve.map((_, i) => {
    let sum = 0;
    let weights = 0;
    for (let k = -48; k <= 48; k += 4) {
      const w = 49 - Math.abs(k);
      sum += rawCurve[(i + k + SEG_COUNT) % SEG_COUNT] * w;
      weights += w;
    }
    return sum / weights;
  });

  // Hills accumulate, then a linear ramp is removed so the lap loops flat.
  const heights = [0];
  for (let i = 0; i < SEG_COUNT; i++) heights.push(heights[i] + rawHill[i] * 1.75);
  const drift = heights[SEG_COUNT] / SEG_COUNT;
  for (let i = 0; i <= SEG_COUNT; i++) heights[i] -= drift * i;

  const [bridgeStart, bridgeEnd] = track.bridge.map((v) => v * 8);
  const [shortStart, shortEnd] = track.shortcut.map((v) => v * 8);
  const kinds = SCENERY_KINDS[track.scenery];
  const segments = [];

  for (let i = 0; i < SEG_COUNT; i++) {
    const onBridge = lap >= 2 && i >= bridgeStart && i <= bridgeEnd;
    const bridgeLift = onBridge
      ? Math.sin(((i - bridgeStart) / (bridgeEnd - bridgeStart)) * Math.PI) * 900
      : 0;
    const nextLift = lap >= 2 && i + 1 >= bridgeStart && i + 1 <= bridgeEnd
      ? Math.sin((((i + 1) - bridgeStart) / (bridgeEnd - bridgeStart)) * Math.PI) * 900
      : 0;

    const sprites = [];
    if (!onBridge && rng.chance(0.62)) {
      const side = rng.chance(0.5) ? -1 : 1;
      sprites.push({
        kind: rng.pick(kinds),
        offset: side * rng.range(1.7, 3.4),
        scale: rng.range(0.8, 1.5),
        tint: rng.next(),
      });
      if (rng.chance(0.3)) {
        sprites.push({
          kind: rng.pick(kinds),
          offset: -side * rng.range(1.8, 3.0),
          scale: rng.range(0.7, 1.3),
          tint: rng.next(),
        });
      }
    }
    if (onBridge && i % 32 === 0) {
      sprites.push({ kind: 'torch', offset: -1.35, scale: 0.8, tint: 0 });
      sprites.push({ kind: 'torch', offset: 1.35, scale: 0.8, tint: 0 });
    }
    // Warning signs so the morph reads before you reach it: BRIDGE ahead,
    // then SHORTCUT with an arrow at the ramp mouth (lap 2+ only).
    if (lap >= 2 && i === bridgeStart - 40) {
      sprites.push({ kind: 'sign', label: 'BRIDGE', offset: 1.5, scale: 1, tint: 0 });
    }
    if (lap >= 2 && i === shortStart - 40) {
      sprites.push({ kind: 'sign', label: 'SHORTCUT', offset: 1.95, scale: 1, tint: 0 });
    }

    const isItemRow = i >= 224 && (i - 224) % 288 === 0;
    const onShortcut = lap >= 2 && i >= shortStart && i <= shortEnd;
    segments.push({
      index: i,
      curve: curve[i],
      y1: heights[i] + bridgeLift,
      y2: heights[i + 1] + nextLift,
      bridge: onBridge,
      shortcut: onShortcut,
      boostPad: onShortcut && i % 32 === 0,
      arch: i === 0 || (lap >= 2 && i === bridgeStart) || (lap >= 2 && i === shortStart),
      finishLine: i === 0,
      itemRow: isItemRow ? [-0.62, 0, 0.62] : null,
      sprites,
      // Screen-space projection, filled by the renderer each frame.
      p1: { world: { x: 0, y: 0, z: i * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { x: 0, y: 0, z: (i + 1) * SEG_LEN }, camera: {}, screen: {} },
      fog: 0,
      clip: 0,
    });
  }
  // The last segment must meet the first segment's height to loop cleanly.
  segments[SEG_COUNT - 1].y2 = segments[0].y1;
  return { lap, segments, palette: track.palettes[lap - 1], morph: track.morphs[lap - 1] };
}

export function buildAllVariants(track) {
  return [buildVariant(track, 1), buildVariant(track, 2), buildVariant(track, 3)];
}

// A cheap fingerprint so tests can prove lap variants really differ.
export function variantChecksum(variant) {
  let sum = 0;
  for (const s of variant.segments) {
    sum += Math.round(s.curve * 1000) * (s.index + 1);
    sum += Math.round(s.y1) + (s.bridge ? 5000 : 0) + (s.boostPad ? 900 : 0);
  }
  return sum;
}

export function segmentAt(variant, z) {
  const idx = Math.floor(z / SEG_LEN) % SEG_COUNT;
  return variant.segments[(idx + SEG_COUNT) % SEG_COUNT];
}
