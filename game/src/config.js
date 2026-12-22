// Global tuning for THE TRACK REBUILDS ITSELF.
// One place for every number the simulation and the renderer share, so the
// headless tests and the browser game can never drift apart.

export const VIEW_W = 1280;
export const VIEW_H = 800;

export const SEG_LEN = 200;          // world units per road segment
export const SEG_COUNT = 2560;        // segments per lap, every circuit
export const TRACK_LEN = SEG_LEN * SEG_COUNT;
export const ROAD_W = 2100;          // half-width of the road surface
export const RUMBLE = 3;             // segments per rumble-strip alternation
export const DRAW_SEGMENTS = 120;     // segments rendered ahead of the camera
export const CAMERA_HEIGHT = 1150;
export const CAMERA_DEPTH = 0.84;    // 1 / tan(fov/2), classic pseudo-3D
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;

export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;

export const MAX_SPEED = 11800;      // world units / second, before kart stat
export const ACCEL = 5200;
export const BRAKE = 9000;
export const DECEL = 2400;
export const OFFROAD_LIMIT = 3400;
export const OFFROAD_DECEL = 7000;
export const CENTRIFUGAL = 0.31;
export const STEER_RATE = 2.35;      // lateral units / second at full lock

export const BOOST_SPEED = 15600;
export const ROCKET_SPEED = 16800;
export const CROWN_SPEED = 14200;

export const COUNTDOWN_SECONDS = 3.6;
export const BANNER_SECONDS = 3.4;
export const ROULETTE_SECONDS = 0.95;

export const POINTS_TABLE = [15, 12, 10, 8, 6, 4, 2, 1];

export const DIFFICULTIES = [
  { id: 'rookie', name: 'ROOKIE', aiSpeed: 0.90, aiItemRate: 0.45, rubber: 0.55 },
  { id: 'pro', name: 'PRO', aiSpeed: 0.985, aiItemRate: 0.8, rubber: 0.8 },
  { id: 'legend', name: 'LEGEND', aiSpeed: 1.035, aiItemRate: 1.15, rubber: 1.0 },
];

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function overlap(x1, w1, x2, w2, pct = 1) {
  const half = (w1 + w2) / 2 * pct;
  return Math.abs(x1 - x2) < half;
}
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] ?? `${n}th`;
}
