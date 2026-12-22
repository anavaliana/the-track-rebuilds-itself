// Race HUD: lap counter, position, speedometer, item slot with roulette,
// minimap with live kart dots, standings ticker, countdown, morph banners
// and the countdown headline that states the game's law.

import { MAX_SPEED, TOTAL_LAPS, TRACK_LEN, VIEW_H, VIEW_W, clamp, formatTime, ordinal } from './config.js';
import { displayText, labelText, roundRect } from './draw-helpers.js';
import { ITEM_BY_ID } from './items-data.js';

const minimapCache = new Map();

// Authored circuit outlines (control points in a 150x104 box), one distinct
// closed loop per track. The pseudo-3D section curves alternate sign for
// S-bends, so integrating them scribbles; a smooth Catmull-Rom loop through
// these points reads instantly as "the circuit" and kart dots ride it by
// lap progress.
const MINIMAP_LOOPS = {
  emberfall: [[28, 78], [18, 46], [38, 20], [74, 30], [96, 12], [128, 26],
    [122, 56], [138, 82], [104, 94], [70, 80], [44, 94]],
  frostbite: [[22, 62], [30, 26], [66, 14], [104, 24], [134, 16], [140, 48],
    [112, 62], [126, 88], [84, 96], [48, 84], [26, 88]],
  neonharbor: [[30, 84], [20, 40], [44, 18], [84, 22], [112, 12], [136, 34],
    [120, 58], [138, 84], [96, 94], [62, 78], [40, 94]],
};

export function minimapPoints(track) {
  if (minimapCache.has(track.id)) return minimapCache.get(track.id);
  const ctrl = MINIMAP_LOOPS[track.id] ?? MINIMAP_LOOPS.emberfall;
  const pts = [];
  const n = ctrl.length;
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    for (let k = 0; k < 16; k++) {
      const t = k / 16;
      const t2 = t * t;
      const t3 = t2 * t;
      pts.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t
          + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
          + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t
          + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
          + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  minimapCache.set(track.id, pts);
  return pts;
}

function drawMinimap(ctx, state, x, y) {
  roundRect(ctx, x, y, 186, 142, 14, 'rgba(10,8,26,0.66)', 'rgba(255,255,255,0.28)');
  labelText(ctx, 'TRACK', x + 14, y + 17, 13, 'rgba(255,255,255,0.85)', 'left', 900);
  labelText(ctx, `LAP ${state.player.lap}/${TOTAL_LAPS}`, x + 172, y + 17, 13,
    state.variant.palette.accent, 'right', 900);
  const pts = minimapPoints(state.track);
  ctx.save();
  ctx.translate(x + 18, y + 30);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Dark casing, white road, accent centreline: a closed loop, no scribble.
  for (const [style, width] of [['rgba(6,4,18,0.9)', 10], ['rgba(255,255,255,0.92)', 6.5],
    [state.variant.palette.accent, 2.4]]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.stroke();
  }
  // Start/finish tick across the loop at progress 0.
  const [sx, sy] = pts[0];
  ctx.strokeStyle = '#14161f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx - 5, sy - 5);
  ctx.lineTo(sx + 5, sy + 5);
  ctx.stroke();
  // Rivals first, player last and largest so YOU is never buried.
  const ordered = [...state.racers].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const racer of ordered) {
    const frac = (((racer.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN) / TRACK_LEN;
    const [bx, by] = pts[Math.floor(frac * pts.length) % pts.length];
    const px = bx + racer.x * 4;
    const py = by;
    ctx.fillStyle = racer.isPlayer ? '#ffffff' : racer.color;
    ctx.strokeStyle = 'rgba(8,6,20,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px, py, racer.isPlayer ? 7.5 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (racer.isPlayer) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, 10.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (state.ghostPos) {
    const frac = (((state.ghostPos.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN) / TRACK_LEN;
    const [bx, by] = pts[Math.floor(frac * pts.length) % pts.length];
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#b8fff2';
    ctx.beginPath();
    ctx.arc(bx + state.ghostPos.x * 4, by, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawItemSlot(ctx, state, t) {
  const player = state.player;
  const x = 28;
  const y = VIEW_H - 170;
  const size = 118;
  const rolling = player.rouletteT > 0;
  const shown = rolling ? player.rouletteShown : (player.item ? ITEM_BY_ID[player.item] : null);
  roundRect(ctx, x, y, size, size, 18, 'rgba(10,8,26,0.68)',
    shown ? shown.color : 'rgba(255,255,255,0.3)', 3.5);
  if (shown) {
    const pulse = rolling ? 1 + Math.sin(t * 26) * 0.08 : 1;
    ctx.save();
    ctx.translate(x + size / 2, y + size / 2 - 8);
    ctx.scale(pulse, pulse);
    displayText(ctx, shown.icon, 0, 0, shown.icon.length > 2 ? 34 : 54, shown.color);
    ctx.restore();
    labelText(ctx, shown.name, x + size / 2, y + size - 17, 13.5, '#ffffff', 'center', 900);
    if (!rolling && player.itemCharges > 1) {
      displayText(ctx, `×${player.itemCharges}`, x + size - 16, y + 18, 26, '#ffd23e');
    }
    if (rolling) labelText(ctx, 'ROLLING…', x + size / 2, y - 14, 14, '#ffd23e', 'center', 900);
  } else {
    labelText(ctx, 'ITEM', x + size / 2, y + size / 2 - 12, 17, 'rgba(255,255,255,0.55)', 'center', 900);
    labelText(ctx, 'grab a ? box', x + size / 2, y + size / 2 + 14, 13, 'rgba(255,255,255,0.45)', 'center');
  }
  labelText(ctx, 'E = use item', x + size / 2, y + size + 16, 13, 'rgba(255,255,255,0.75)', 'center');
}

export function renderHud(ctx, state, t) {
  const player = state.player;
  const palette = state.variant.palette;

  // Lap counter, top-left, big enough to read at thumbnail size.
  roundRect(ctx, 24, 22, 252, 96, 16, 'rgba(10,8,26,0.62)', 'rgba(255,255,255,0.25)');
  displayText(ctx, `LAP ${player.lap}/${TOTAL_LAPS}`, 150, 58, 46, '#ffffff');
  labelText(ctx, state.track.name, 150, 96, 15, palette.accent, 'center', 900);

  // Standings ticker under the lap counter (hidden under the countdown
  // headline so the grid shot stays readable).
  if (state.phase === 'racing' && state.mode !== 'timetrial') {
  roundRect(ctx, 24, 128, 252, 196, 14, 'rgba(10,8,26,0.5)');
  state.standings.forEach((racer, i) => {
    const y = 148 + i * 23;
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(46, y, 7, 0, Math.PI * 2);
    ctx.fill();
    labelText(ctx, `${i + 1}. ${racer.name}${racer.finished ? ' 🏁' : ''}`,
      62, y, 16, racer.isPlayer ? '#ffd23e' : '#ffffff', 'left', racer.isPlayer ? 900 : 700);
  });
  }

  // Position + clocks, top-right.
  roundRect(ctx, VIEW_W - 292, 22, 268, 118, 16, 'rgba(10,8,26,0.62)', 'rgba(255,255,255,0.25)');
  if (state.mode === 'timetrial') {
    displayText(ctx, '👻 TT', VIEW_W - 226, 66, 52, '#b8fff2');
    labelText(ctx, 'vs ghost', VIEW_W - 128, 72, 20, 'rgba(255,255,255,0.8)', 'center', 900);
  } else {
    displayText(ctx, `${ordinal(player.position)}`, VIEW_W - 226, 66, 58,
      player.position === 1 ? '#ffd23e' : '#ffffff');
    labelText(ctx, `of ${state.racers.length}`, VIEW_W - 128, 72, 22,
      'rgba(255,255,255,0.8)', 'center', 900);
  }
  labelText(ctx, `TIME ${formatTime(state.time)}   BEST ${formatTime(player.bestLapTime)}`,
    VIEW_W - 158, 118, 16, '#ffffff', 'center', 800);

  if (state.phase === 'racing') drawMinimap(ctx, state, VIEW_W - 212, 152);
  if (state.phase !== 'finished' && state.mode !== 'timetrial') drawItemSlot(ctx, state, t);

  // Speedometer, bottom-right (hidden on the results screen, where the
  // standings panel and buttons own the right side).
  if (state.phase !== 'finished') {
  const kmh = Math.round((player.speed / MAX_SPEED) * 186);
  roundRect(ctx, VIEW_W - 272, VIEW_H - 158, 244, 118, 18, 'rgba(10,8,26,0.62)',
    player.boostT > 0 || player.rocketT > 0 ? '#ffb02e' : 'rgba(255,255,255,0.25)', 3);
  displayText(ctx, String(kmh), VIEW_W - 178, VIEW_H - 108, 66,
    player.boostT > 0 ? '#ffb02e' : '#ffffff');
  labelText(ctx, 'km/h', VIEW_W - 78, VIEW_H - 92, 20, 'rgba(255,255,255,0.85)', 'center', 900);
  const barW = 204;
  roundRect(ctx, VIEW_W - 252, VIEW_H - 66, barW, 12, 6, 'rgba(255,255,255,0.18)');
  const frac = clamp(player.speed / (MAX_SPEED * 1.45), 0, 1);
  if (frac > 0.01) {
    roundRect(ctx, VIEW_W - 252, VIEW_H - 66, barW * frac, 12, 6,
      frac > 0.78 ? '#ff5a2a' : palette.accent);
  }
  if (player.slipstream > 0.25 && state.phase === 'racing') {
    labelText(ctx, 'SLIPSTREAM!', VIEW_W - 150, VIEW_H - 176, 17, '#22ffe0', 'center', 900);
  }
  }

  // Drift charge meter above the player kart.
  if (player.driftDir !== 0 || player.driftCharge > 0) {
    const tier = player.driftCharge >= 1.35 ? 2 : player.driftCharge >= 0.5 ? 1 : 0;
    roundRect(ctx, VIEW_W / 2 - 110, VIEW_H - 258, 220, 16, 8, 'rgba(10,8,26,0.6)');
    roundRect(ctx, VIEW_W / 2 - 106, VIEW_H - 254,
      212 * clamp(player.driftCharge / 1.35, 0, 1), 8, 4,
      tier === 2 ? '#ff2e88' : tier === 1 ? '#ffb02e' : '#37c8e8');
    labelText(ctx, tier === 2 ? 'DRIFT BOOST ×2 — RELEASE!' : 'DRIFTING…',
      VIEW_W / 2, VIEW_H - 278, 16, '#ffffff', 'center', 900);
  }

  // Mode pill, top-centre: the Daily Challenge banner and the live
  // time-trial ghost delta stay visible for the whole race.
  if (state.mode === 'daily' && state.daily) {
    roundRect(ctx, VIEW_W / 2 - 330, 108, 660, 34, 17,
      'rgba(10,8,26,0.72)', '#2ee6a8', 2);
    labelText(ctx, `📅 ${state.daily.label}`, VIEW_W / 2, 125, 15.5,
      '#2ee6a8', 'center', 900);
  } else if (state.mode === 'timetrial' && state.phase === 'racing') {
    const delta = state.ghostDelta;
    const text = delta == null
      ? '👻 TIME TRIAL — set the ghost lap'
      : `👻 GHOST ${delta <= 0 ? '−' : '+'}${Math.abs(delta).toFixed(2)}s`
        + `  (best ${formatTime(state.ghost?.lapTime)})`;
    roundRect(ctx, VIEW_W / 2 - 250, 108, 500, 38, 19,
      'rgba(10,8,26,0.72)', delta != null && delta <= 0 ? '#2ee6a8' : '#ff5a6e', 2.5);
    labelText(ctx, text, VIEW_W / 2, 127, 19,
      delta == null ? '#b8fff2' : delta <= 0 ? '#2ee6a8' : '#ff8a96', 'center', 900);
  }

  // Countdown headline: the law of the game, stated over the grid.
  if (state.phase === 'countdown') {
    const grad = ctx.createLinearGradient(0, 146, 0, 292);
    grad.addColorStop(0, 'rgba(8,6,24,0.88)');
    grad.addColorStop(1, 'rgba(8,6,24,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 146, VIEW_W, 146);
    displayText(ctx, 'THE TRACK REBUILDS ITSELF', VIEW_W / 2, 184, 58, '#ffd23e');
    labelText(ctx, 'Every lap, the circuit you learned is GONE — bridge rises, shortcut opens, storm hits.',
      VIEW_W / 2, 226, 20, '#ffffff', 'center', 800);
    roundRect(ctx, VIEW_W / 2 - 448, 238, 896, 34, 17, 'rgba(8,6,24,0.62)');
    labelText(ctx, '8 KARTS  •  3 MORPHING LAPS  •  12 ITEMS  •  3 CIRCUITS  •  CROSS THE FINISH FIRST',
      VIEW_W / 2, 254, 18, palette.accent, 'center', 900);
    const n = Math.ceil(state.countdownT - 0.6);
    if (n >= 1) displayText(ctx, String(n), VIEW_W / 2, 356, 116, '#ffffff');
  } else if (state.time < 0.9 && state.phase === 'racing' && !state.falseStart) {
    displayText(ctx, 'GO!', VIEW_W / 2, 330, 150, '#2ee6a8');
  }

  // Morph / event banner.
  if (state.banner && state.phase === 'racing') {
    const alpha = clamp(state.banner.t / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha + 0.2);
    roundRect(ctx, VIEW_W / 2 - 360, 156, 720, 88, 18, 'rgba(10,8,26,0.8)', palette.accent, 3);
    displayText(ctx, state.banner.title, VIEW_W / 2, 190,
      state.banner.title.length > 38 ? 27 : state.banner.title.length > 30 ? 31 : 36, '#ffffff');
    labelText(ctx, state.banner.sub, VIEW_W / 2, 222, 18, palette.accent, 'center', 800);
    ctx.restore();
  }

  // Ash blindness overlay.
  if (player.blindT > 0) {
    ctx.fillStyle = `rgba(52,48,58,${clamp(player.blindT / 2.6, 0, 1) * 0.72})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    displayText(ctx, 'ASHED!', VIEW_W / 2, 300, 64, '#e8e2d8');
  }
  if (player.spinT > 0 && state.phase === 'racing') {
    displayText(ctx, 'SPUN OUT!', VIEW_W / 2, 268, 44, '#ff5a6e');
  }
}
