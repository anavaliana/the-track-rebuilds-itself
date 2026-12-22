// Menu and results screens. Layout rectangles are exported so main.js can
// hit-test clicks (and keyboard focus) against exactly what was drawn —
// no invisible buttons. The menu carries every mode: single race, the
// 3-race cup, time trial against your ghost, the Daily Challenge, and the
// 12-achievement panel.

import { DIFFICULTIES, VIEW_H, VIEW_W, formatTime, ordinal } from './config.js';
import { displayText, labelText, roundRect } from './draw-helpers.js';
import { PLAYER_KARTS } from './karts-data.js';
import { ACHIEVEMENTS } from './meta.js';
import { TRACKS } from './tracks-data.js';
import { drawKart } from './render-karts.js';
import { finalStandings } from './race.js';

export const MODES = [
  { id: 'single', label: 'SINGLE RACE', desc: 'One race, 8 karts, morphing laps.' },
  { id: 'cup', label: '🏆 CUP · 3 RACES', desc: 'All three circuits, points decide the champion.' },
  { id: 'timetrial', label: '👻 TIME TRIAL', desc: 'Solo vs your best-lap ghost. No items, just the clock.' },
  { id: 'daily', label: '📅 DAILY CHALLENGE', desc: 'One seeded circuit + weather per day, same for everyone.' },
];

export function achievementsLayout() {
  return [{ id: 'ach-close', x: VIEW_W / 2 - 130, y: 664, w: 260, h: 54 }];
}

export function menuLayout() {
  const regions = [];
  TRACKS.forEach((track, i) => {
    regions.push({ id: `track:${track.id}`, x: 70 + i * 392, y: 122, w: 368, h: 126 });
  });
  PLAYER_KARTS.forEach((kart, i) => {
    regions.push({ id: `kart:${kart.id}`, x: 70 + i * 296, y: 276, w: 272, h: 138 });
  });
  DIFFICULTIES.forEach((d, i) => {
    regions.push({ id: `diff:${d.id}`, x: 70 + i * 196, y: 430, w: 180, h: 50 });
  });
  regions.push({ id: 'achievements', x: 662, y: 430, w: 278, h: 50 });
  MODES.forEach((mode, i) => {
    regions.push({ id: `mode:${mode.id}`, x: 70 + i * 222, y: 492, w: 206, h: 48 });
  });
  regions.push({ id: 'start', x: 970, y: 430, w: 240, h: 110 });
  return regions;
}

function trackCard(ctx, track, region, selected, t) {
  const p = track.palettes[0];
  const grad = ctx.createLinearGradient(region.x, region.y, region.x, region.y + region.h);
  grad.addColorStop(0, p.skyTop);
  grad.addColorStop(0.6, p.skyMid);
  grad.addColorStop(1, p.skyBot);
  roundRect(ctx, region.x, region.y, region.w, region.h, 16, null,
    selected ? '#ffd23e' : 'rgba(255,255,255,0.35)', selected ? 4 : 2);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(region.x, region.y, region.w, region.h, 16);
  ctx.clip();
  ctx.fillStyle = grad;
  ctx.fillRect(region.x, region.y, region.w, region.h);
  ctx.fillStyle = p.sun;
  ctx.beginPath();
  ctx.arc(region.x + region.w * 0.78, region.y + 42, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.near;
  ctx.beginPath();
  ctx.moveTo(region.x, region.y + region.h);
  ctx.lineTo(region.x + region.w * 0.3, region.y + 58);
  ctx.lineTo(region.x + region.w * 0.55, region.y + region.h);
  ctx.lineTo(region.x + region.w * 0.8, region.y + 72);
  ctx.lineTo(region.x + region.w, region.y + region.h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = p.road;
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(region.x + 30, region.y + region.h + 6);
  ctx.quadraticCurveTo(region.x + region.w * (0.45 + Math.sin(t * 0.8) * 0.04),
    region.y + region.h * 0.62, region.x + region.w - 40, region.y + region.h * 0.4);
  ctx.stroke();
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 9]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  displayText(ctx, track.name, region.x + region.w / 2, region.y + 26, 24, '#ffffff');
  labelText(ctx, track.tagline, region.x + region.w / 2, region.y + region.h - 15, 14.5,
    '#ffffff', 'center', 800);
  if (selected) displayText(ctx, '✓', region.x + region.w - 26, region.y + 24, 28, '#ffd23e');
}

function statBar(ctx, x, y, label, value, color) {
  labelText(ctx, label, x, y, 12, 'rgba(255,255,255,0.8)', 'left', 800);
  roundRect(ctx, x + 58, y - 5, 62, 10, 5, 'rgba(255,255,255,0.18)');
  roundRect(ctx, x + 58, y - 5, 62 * Math.min(1, value / 1.25), 10, 5, color);
}

function renderAchievements(ctx, ui) {
  ctx.fillStyle = 'rgba(6,4,20,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  roundRect(ctx, 150, 66, 980, 668, 22, 'rgba(14,10,38,0.97)', '#ffd23e', 3);
  const unlocked = ui.unlocked ?? new Set();
  displayText(ctx, `★ ACHIEVEMENTS  ${unlocked.size}/${ACHIEVEMENTS.length}`,
    VIEW_W / 2, 112, 40, '#ffd23e');
  labelText(ctx, 'Unlocked achievements are saved on this device.',
    VIEW_W / 2, 146, 16, 'rgba(255,255,255,0.75)', 'center', 700);
  ACHIEVEMENTS.forEach((ach, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 190 + col * 470;
    const y = 172 + row * 78;
    const got = unlocked.has(ach.id);
    roundRect(ctx, x, y, 440, 66, 14,
      got ? 'rgba(255,210,62,0.16)' : 'rgba(255,255,255,0.05)',
      got ? '#ffd23e' : 'rgba(255,255,255,0.22)', got ? 2.5 : 1.5);
    displayText(ctx, got ? ach.icon : '🔒', x + 38, y + 33, 30,
      got ? '#ffd23e' : 'rgba(255,255,255,0.5)');
    labelText(ctx, ach.name, x + 74, y + 24, 19,
      got ? '#ffffff' : 'rgba(255,255,255,0.55)', 'left', 900);
    labelText(ctx, ach.desc, x + 74, y + 47, 14.5,
      got ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.45)', 'left', 700);
    if (got) labelText(ctx, '✓', x + 412, y + 33, 24, '#2ee6a8', 'center', 900);
  });
  const close = achievementsLayout()[0];
  roundRect(ctx, close.x, close.y, close.w, close.h, 14, '#ff5a2a', '#ffd23e', 3);
  displayText(ctx, 'CLOSE', close.x + close.w / 2, close.y + close.h / 2, 26, '#ffffff');
}

export function renderMenu(ctx, ui, t, mouse) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#160f38');
  grad.addColorStop(0.55, '#3a1a5e');
  grad.addColorStop(1, '#12081f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 70; i++) ctx.fillRect((i * 331) % VIEW_W, (i * 97) % 200, 2, 2);

  displayText(ctx, 'THE TRACK REBUILDS ITSELF', VIEW_W / 2, 44, 52, '#ffd23e');
  labelText(ctx, 'Every lap the circuit changes under you: bridge, shortcut, storm. 8 karts, 12 items, finish first.',
    VIEW_W / 2, 82, 19, '#ffffff', 'center', 700);
  labelText(ctx, 'CHOOSE YOUR CIRCUIT', 70, 108, 16, '#22ffe0', 'left', 900);
  if (ui.muted) {
    labelText(ctx, '🔇 MUTED (M)', VIEW_W - 70, 108, 15, 'rgba(255,255,255,0.85)', 'right', 800);
  }

  const regions = menuLayout(ui);
  const byId = Object.fromEntries(regions.map((r) => [r.id, r]));
  for (const track of TRACKS) {
    trackCard(ctx, track, byId[`track:${track.id}`], ui.trackId === track.id, t);
  }

  labelText(ctx, 'CHOOSE YOUR KART', 70, 264, 16, '#22ffe0', 'left', 900);
  for (const kart of PLAYER_KARTS) {
    const r = byId[`kart:${kart.id}`];
    const selected = ui.kartId === kart.id;
    roundRect(ctx, r.x, r.y, r.w, r.h, 16, 'rgba(16,12,40,0.85)',
      selected ? '#ffd23e' : 'rgba(255,255,255,0.3)', selected ? 4 : 2);
    drawKart(ctx, r.x + 72, r.y + 98, 104, kart.color, kart.accent, {
      steer: Math.sin(t * 2 + r.x) * 0.3, plate: '★',
    });
    labelText(ctx, kart.name, r.x + 140, r.y + 24, 14.5, '#ffffff', 'left', 900);
    statBar(ctx, r.x + 142, r.y + 48, 'SPEED', kart.speed, '#ff5a2a');
    statBar(ctx, r.x + 142, r.y + 69, 'ACCEL', kart.accel, '#ffd23e');
    statBar(ctx, r.x + 142, r.y + 90, 'GRIP', kart.handling, '#37c8e8');
    labelText(ctx, kart.blurb, r.x + r.w / 2, r.y + r.h - 14, 12.5,
      'rgba(255,255,255,0.78)', 'center');
  }

  for (const d of DIFFICULTIES) {
    const r = byId[`diff:${d.id}`];
    const selected = ui.difficultyId === d.id;
    roundRect(ctx, r.x, r.y, r.w, r.h, 12,
      selected ? '#ffd23e' : 'rgba(16,12,40,0.85)',
      selected ? '#ffffff' : 'rgba(255,255,255,0.3)', 2.5);
    displayText(ctx, d.name, r.x + r.w / 2, r.y + r.h / 2, 23,
      selected ? '#241a04' : '#ffffff');
  }
  const ach = byId.achievements;
  const achCount = ui.unlocked?.size ?? 0;
  roundRect(ctx, ach.x, ach.y, ach.w, ach.h, 12, 'rgba(16,12,40,0.85)',
    '#ffd23e', 2.5);
  displayText(ctx, `★ ACHIEVEMENTS ${achCount}/${ACHIEVEMENTS.length}`,
    ach.x + ach.w / 2, ach.y + ach.h / 2, 21, '#ffd23e');

  for (const mode of MODES) {
    const r = byId[`mode:${mode.id}`];
    const selected = ui.mode === mode.id;
    roundRect(ctx, r.x, r.y, r.w, r.h, 12,
      selected ? '#2ee6a8' : 'rgba(16,12,40,0.85)',
      selected ? '#ffffff' : 'rgba(255,255,255,0.3)', 2.5);
    displayText(ctx, mode.label, r.x + r.w / 2, r.y + r.h / 2,
      mode.id === 'daily' ? 17.5 : 19, selected ? '#06301f' : '#ffffff');
  }

  const start = byId.start;
  const hover = mouse && mouse.x >= start.x && mouse.x <= start.x + start.w
    && mouse.y >= start.y && mouse.y <= start.y + start.h;
  roundRect(ctx, start.x, start.y, start.w, start.h, 16, hover ? '#ff7a2a' : '#ff5a2a',
    '#ffd23e', 3.5);
  displayText(ctx, 'START ▶', start.x + start.w / 2, start.y + start.h / 2 - 14, 38, '#ffffff');
  labelText(ctx, 'or press Enter', start.x + start.w / 2, start.y + start.h / 2 + 24, 14,
    'rgba(255,255,255,0.9)', 'center', 800);

  // Mode line: daily seed / ghost best / mode description, always visible.
  const mode = MODES.find((m) => m.id === ui.mode) ?? MODES[0];
  let modeLine = mode.desc;
  if (ui.mode === 'daily' && ui.daily) modeLine = `${ui.daily.label} — beat the weather.`;
  if (ui.mode === 'timetrial') {
    modeLine = ui.ghostBest != null
      ? `👻 Ghost best lap ${formatTime(ui.ghostBest)} on this circuit + kart — chase yourself.`
      : '👻 No ghost yet on this circuit + kart: your best lap becomes the ghost.';
  }
  roundRect(ctx, 70, 556, 1140, 40, 12, 'rgba(10,8,26,0.55)', 'rgba(34,255,224,0.35)');
  labelText(ctx, modeLine, VIEW_W / 2, 576, 17, '#22ffe0', 'center', 800);

  labelText(ctx,
    'Drive: ↑↓←→ / WASD or hold mouse (move to steer, right-click = item)   •   Drift: SPACE/SHIFT   •   Item: E',
    VIEW_W / 2, 632, 17.5, '#ffffff', 'center', 800);
  labelText(ctx,
    'Menu: ←→↑↓ + Enter   •   Pause: P   •   Mute: M   •   Restart: R ×2   •   Grab ? boxes — further back, stronger item.',
    VIEW_W / 2, 664, 16, 'rgba(255,255,255,0.78)', 'center', 700);
  labelText(ctx, '12 items: boosts, ash cloud, oil, shield, magnet, storm call, rocket kart, swap gate, peel trap, comet crown, phoenix heart…',
    VIEW_W / 2, 696, 15, 'rgba(255,255,255,0.55)', 'center');
  labelText(ctx, 'Modes: single · cup · time-trial ghost · daily challenge — 12 achievements to unlock.',
    VIEW_W / 2, 726, 15, 'rgba(255,255,255,0.55)', 'center');

  if (ui.kbFocus && byId[ui.focusId]) {
    const r = byId[ui.focusId];
    roundRect(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 18, null, '#22ffe0', 3.5);
  }
  if (ui.showAchievements) renderAchievements(ctx, ui);
}

export function resultsLayout(state) {
  const inCup = state.cup && state.cup.raceIndex < 2;
  return [
    { id: inCup ? 'next' : 'again', x: 884, y: 552, w: 372, h: 60 },
    { id: 'menu', x: 884, y: 624, w: 372, h: 52 },
  ];
}

export function renderResults(ctx, state, t, focusId = null) {
  const standings = finalStandings(state);
  const playerRow = standings.find((s) => s.isPlayer);
  const isTT = state.mode === 'timetrial';
  ctx.fillStyle = 'rgba(6,4,20,0.26)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  roundRect(ctx, 884, 158, 372, 380, 20, 'rgba(12,9,34,0.93)', '#ffd23e', 3);
  displayText(ctx,
    isTT ? '👻 TIME TRIAL' : playerRow.position === 1 ? '🏆 YOU WIN!' : `${ordinal(playerRow.position)} PLACE`,
    1070, 196, isTT ? 34 : 38, playerRow.position === 1 ? '#ffd23e' : '#ffffff');
  labelText(ctx,
    state.mode === 'daily' && state.daily
      ? state.daily.label
      : `${state.track.name} — ${isTT ? 'your laps' : 'final standings'}`,
    1070, 232, state.mode === 'daily' ? 13.5 : 16, '#22ffe0', 'center', 800);
  if (isTT) {
    const p = state.player;
    const rows = [
      ['Total time', formatTime(p.finishTime)],
      ['Best lap', formatTime(p.bestLapTime)],
      ['Ghost lap', state.ghost ? formatTime(state.ghost.lapTime) : '--:--.-'],
      ['Last lap', formatTime(p.lastLapTime)],
    ];
    rows.forEach(([label, value], i) => {
      const y = 282 + i * 44;
      labelText(ctx, label, 930, y, 18, 'rgba(255,255,255,0.8)', 'left', 800);
      labelText(ctx, value, 1210, y, 22, '#ffd23e', 'right', 900);
    });
    labelText(ctx, 'Beat the ghost next run.', 1070, 478, 16,
      'rgba(255,255,255,0.8)', 'center', 700);
  } else {
    standings.forEach((row, i) => {
      const y = 262 + i * 32;
      if (row.isPlayer) roundRect(ctx, 902, y - 15, 336, 30, 9, 'rgba(255,210,62,0.18)');
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(926, y, 9, 0, Math.PI * 2);
      ctx.fill();
      labelText(ctx, `${row.position}. ${row.name}`, 946, y, 19,
        row.isPlayer ? '#ffd23e' : '#ffffff', 'left', 900);
      labelText(ctx, row.time != null ? formatTime(row.time) : 'racing…',
        1138, y, 16, 'rgba(255,255,255,0.85)', 'right', 700);
      labelText(ctx, `+${row.points} pts`, 1228, y, 16, '#2ee6a8', 'right', 900);
    });
  }

  if (state.cup) {
    const cupOrder = Object.entries(state.cup.points).sort((a, b) => b[1] - a[1]);
    const leader = cupOrder[0];
    const done = state.cup.raceIndex >= 2;
    labelText(ctx, done
      ? `CUP CHAMPION: ${leader[0]} (${leader[1]} pts)`
      : `Cup after race ${state.cup.raceIndex + 1}/3 — leader ${leader[0]} (${leader[1]} pts)`,
    1070, 518, 17, '#ffd23e', 'center', 900);
  } else if (!isTT) {
    labelText(ctx, `Your best lap: ${formatTime(playerRow.bestLap)}`, 1070, 518, 17,
      '#ffffff', 'center', 800);
  }

  for (const region of resultsLayout(state)) {
    const primary = region.id !== 'menu';
    roundRect(ctx, region.x, region.y, region.w, region.h, 14,
      primary ? '#ff5a2a' : 'rgba(16,12,40,0.9)', '#ffd23e', 3);
    displayText(ctx,
      region.id === 'next' ? 'NEXT TRACK ▶' : region.id === 'again' ? 'RACE AGAIN ▶' : 'MENU',
      region.x + region.w / 2, region.y + region.h / 2, primary ? 30 : 24, '#ffffff');
    if (focusId === region.id) {
      roundRect(ctx, region.x - 5, region.y - 5, region.w + 10, region.h + 10,
        18, null, '#22ffe0', 3.5);
    }
  }
  void t;
}
