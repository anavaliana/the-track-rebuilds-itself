// Entry point: owns the app state (menu / race / results), the fixed-step
// loop, click + keyboard handling against the menu layout, cup progression,
// meta systems (achievements, daily challenge, time-trial ghost) and the
// audio event drain. All game rules live in the simulation modules.

import { TRACK_LEN, VIEW_H, VIEW_W } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import {
  createAchievementTracker, dailyChallenge, loadGhost, loadMeta, saveGhost,
} from './meta.js';
import { renderFrame } from './render.js';
import { achievementsLayout, menuLayout, resultsLayout } from './render-menu.js';
import { createRace } from './state.js';
import { updateRace } from './race.js';
import { shotState } from './shots.js';
import { TRACKS } from './tracks-data.js';
import { segmentAt } from './track-build.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

// Letterbox the 1280x800 canvas into any window without stretching it;
// mouse mapping already goes through getBoundingClientRect, so clicks and
// mouse steering stay exact at every size, down to a tiny window.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const w = Math.floor(VIEW_W * scale);
  const h = Math.floor(VIEW_H * scale);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - w) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - h) / 2)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const meta = loadMeta();
const tracker = createAchievementTracker(meta);
const daily = dailyChallenge();

const app = {
  screen: 'menu',
  ui: {
    trackId: 'emberfall', kartId: 'ember', difficultyId: 'pro',
    mode: 'single', showAchievements: false,
    focusId: 'start', kbFocus: false,
    unlocked: meta.unlocked, daily, ghostBest: null,
  },
  race: null,
  paused: false,
  muted: false,
  restartArmed: false,
  restartArmT: 0,
  mouse: input.mouse,
  cup: null,
  meta,
  tracker,
  daily,
  toasts: [],
  resultsFocus: null,
};
window.__game = app; // read by the headless playtest; harmless in play

function refreshGhostBest() {
  const ghost = loadGhost(app.ui.trackId, app.ui.kartId);
  app.ui.ghostBest = ghost?.lapTime ?? null;
}
refreshGhostBest();

function startRace(trackId, modeOverride = null) {
  const mode = modeOverride ?? app.ui.mode;
  app.race = createRace({
    trackId,
    kartId: app.ui.kartId,
    difficultyId: mode === 'daily' ? daily.difficultyId : app.ui.difficultyId,
    cup: app.cup,
    mode,
    weatherId: mode === 'daily' ? daily.weatherId : 'clear',
    daily: mode === 'daily' ? daily : null,
    seed: mode === 'daily' ? daily.seed : undefined,
    ghost: mode === 'timetrial' ? loadGhost(trackId, app.ui.kartId) : null,
  });
  app.race.variant = app.race.variants[0];
  app.race.skyOffset = 0;
  app.screen = 'race';
  app.paused = false;
  app.restartArmed = false;
  app.resultsFocus = null;
  tracker.beginRace();
  input.reset(); // held menu keys / mouse must not leak into the countdown
  status.textContent = mode === 'timetrial'
    ? `Time trial on ${app.race.track.name}. Beat your ghost.`
    : mode === 'daily'
      ? `Daily Challenge: ${daily.label}.`
      : `Race started on ${app.race.track.name}. Lap 1 of 3.`;
}

function beginFromMenu() {
  audio.unlock();
  if (app.ui.mode === 'cup') {
    app.cup = { raceIndex: 0, points: {}, awarded: false, trackOrder: TRACKS.map((t) => t.id) };
    startRace(app.cup.trackOrder[0], 'cup');
  } else {
    app.cup = null;
    startRace(app.ui.mode === 'daily' ? daily.trackId : app.ui.trackId);
  }
}

function nextCupRace() {
  app.cup.raceIndex += 1;
  app.cup.awarded = false;
  startRace(app.cup.trackOrder[app.cup.raceIndex], 'cup');
}

function goMenu() {
  app.screen = 'menu';
  app.paused = false;
  app.cup = null;
  app.restartArmed = false;
  input.reset();
  refreshGhostBest();
}

function hitTest(regions, mouse) {
  return regions.find((r) => mouse.x >= r.x && mouse.x <= r.x + r.w
    && mouse.y >= r.y && mouse.y <= r.y + r.h);
}

// One activation path for mouse clicks and keyboard Enter alike.
function activateMenuRegion(id) {
  audio.unlock();
  const [kind, value] = id.split(':');
  if (kind === 'track') {
    app.ui.trackId = value;
    if (app.ui.mode === 'daily') app.ui.mode = 'single'; // manual pick exits daily
    refreshGhostBest();
  } else if (kind === 'kart') {
    app.ui.kartId = value;
    refreshGhostBest();
  } else if (kind === 'diff') {
    app.ui.difficultyId = value;
    if (app.ui.mode === 'daily') app.ui.mode = 'single';
  } else if (kind === 'mode') {
    app.ui.mode = value;
    if (value === 'daily') {
      app.ui.trackId = daily.trackId;
      app.ui.difficultyId = daily.difficultyId;
      refreshGhostBest();
    }
  } else if (id === 'achievements') app.ui.showAchievements = true;
  else if (id === 'ach-close') app.ui.showAchievements = false;
  else if (id === 'start') beginFromMenu();
}

function activateResultsRegion(id) {
  audio.unlock();
  if (id === 'next') nextCupRace();
  else if (id === 'again') {
    const mode = app.race.mode === 'cup' ? 'single' : app.race.mode;
    app.cup = null;
    startRace(app.race.track.id, mode);
  } else goMenu();
}

// Spatial keyboard focus: arrows move to the nearest region in that
// direction, Tab cycles. The whole game is playable keyboard-only.
function moveFocus(code) {
  const regions = app.ui.showAchievements ? achievementsLayout() : menuLayout();
  const current = regions.find((r) => r.id === app.ui.focusId) ?? regions[regions.length - 1];
  app.ui.kbFocus = true;
  if (code === 'Tab') {
    const i = regions.indexOf(current);
    app.ui.focusId = regions[(i + 1) % regions.length].id;
    return;
  }
  const cx = current.x + current.w / 2;
  const cy = current.y + current.h / 2;
  const dir = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  }[code];
  let best = null;
  let bestScore = Infinity;
  for (const r of regions) {
    if (r === current) continue;
    const dx = (r.x + r.w / 2) - cx;
    const dy = (r.y + r.h / 2) - cy;
    const along = dx * dir[0] + dy * dir[1];
    if (along <= 4) continue;
    const score = along + Math.abs(dx * dir[1] - dy * dir[0]) * 2.2;
    if (score < bestScore) { bestScore = score; best = r; }
  }
  if (best) app.ui.focusId = best.id;
}

function handleKeys(pressed) {
  for (const code of pressed) {
    if (code === 'KeyM') app.muted = audio.toggleMute();
    if (app.screen === 'menu') {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(code)) {
        moveFocus(code);
      } else if (code === 'Escape' && app.ui.showAchievements) {
        app.ui.showAchievements = false;
      } else if (code === 'Enter' || code === 'Space') {
        activateMenuRegion(app.ui.kbFocus ? app.ui.focusId : 'start');
      }
    } else if (app.screen === 'race') {
      if (code === 'KeyP') app.paused = !app.paused;
      else if (code === 'Escape') goMenu();
      else if (code === 'KeyR') {
        if (app.restartArmed) {
          if (app.cup) app.cup.awarded = false;
          startRace(app.race.track.id, app.race.mode);
        } else {
          app.restartArmed = true;
          app.restartArmT = 1.6;
        }
      }
    } else if (app.screen === 'results') {
      const regions = resultsLayout(app.race);
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(code)) {
        app.resultsFocus = app.resultsFocus === regions[0].id
          ? regions[1].id : regions[0].id;
      } else if (code === 'Escape') goMenu();
      else if (code === 'Enter' || code === 'Space') {
        activateResultsRegion(app.resultsFocus ?? regions[0].id);
      }
      // No R-restart on results: cup points are already awarded, and a
      // replay must never award them twice. Buttons/Enter cover it.
    }
  }
}

if (shot) {
  app.race = shotState(shot);
  app.race.skyOffset = 240;
  app.screen = shot === 'finish' ? 'results' : 'race';
}

let last = performance.now();
let statusTimer = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  const pressed = input.drainPressed();
  if (pressed.length) { audio.unlock(); handleKeys(pressed); }
  if (input.consumeClick()) {
    if (app.screen === 'menu') {
      const region = hitTest(
        app.ui.showAchievements ? achievementsLayout() : menuLayout(), input.mouse);
      if (region) {
        app.ui.focusId = region.id;
        activateMenuRegion(region.id);
      }
    } else if (app.screen === 'results') {
      const region = hitTest(resultsLayout(app.race), input.mouse);
      if (region) activateResultsRegion(region.id);
    } else audio.unlock();
  }
  if (app.restartArmed) {
    app.restartArmT -= dt;
    if (app.restartArmT <= 0) app.restartArmed = false;
  }
  if (app.toasts.length) {
    app.toasts[0].t += dt;
    if (app.toasts[0].t > 4) app.toasts.shift();
  }

  if ((app.screen === 'race' || app.screen === 'results') && app.race
    && !app.race.shotFreeze) {
    if (app.paused) {
      audio.engine(0, false); // never let the engine drone under pause
    } else {
      const playerInput = input.read();
      if (pressed.includes('KeyE') || pressed.includes('ControlLeft')
        || pressed.includes('ControlRight') || pressed.includes('MouseRight')) {
        playerInput.useItem = true;
      }
      // Two substeps keep kart contact and trap checks honest at low fps.
      // useItem fires on the FIRST substep only: one press, one item —
      // a triple boost must not burn two charges per keypress.
      const steps = 2;
      for (let i = 0; i < steps; i++) {
        updateRace(app.race, playerInput, dt / steps);
        playerInput.useItem = false;
      }

      const race = app.race;
      const seg = segmentAt(race.variant,
        ((race.player.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN);
      race.skyOffset = (race.skyOffset ?? 0)
        + seg.curve * (race.player.speed / 11800) * dt * 130;

      for (const event of race.events) {
        audio.play(event.type);
        if (app.screen === 'race') tracker.observe(event);
        if (event.type === 'ghost-best') {
          saveGhost(race.track.id, app.ui.kartId, event.ghost);
          refreshGhostBest();
        }
      }
      race.events.length = 0;
      if (app.screen === 'race') tracker.tick(race);
      audio.engine(race.player.speed / 14000, race.phase === 'racing');

      if (race.phase === 'finished' && app.screen === 'race') {
        app.screen = 'results';
        app.resultsFocus = resultsLayout(race)[0].id;
        const cupChampion = Boolean(app.cup && app.cup.raceIndex >= 2
          && Object.entries(app.cup.points).sort((a, b) => b[1] - a[1])[0]?.[0] === 'YOU');
        tracker.finish(race, { cupChampion });
        status.textContent = race.mode === 'timetrial'
          ? `Time trial complete on ${race.track.name}.`
          : `Finished ${race.player.finishPosition} of ${race.racers.length} on ${race.track.name}.`;
      }
      for (const ach of tracker.drainUnlocked()) {
        app.toasts.push({ ...ach, t: 0 });
        audio.play('achievement');
      }
      statusTimer -= dt;
      if (statusTimer <= 0 && race.phase === 'racing') {
        statusTimer = 2;
        status.textContent = race.mode === 'timetrial'
          ? `Lap ${race.player.lap} of 3, ghost delta ${race.ghostDelta == null ? 'none yet' : `${race.ghostDelta.toFixed(2)} seconds`}.`
          : `Lap ${race.player.lap} of 3, position ${race.player.position} of ${race.racers.length}.`;
      }
    }
  }

  renderFrame(ctx, app, app.race?.shotFreeze ? 12.5 : t);
}
requestAnimationFrame(frame);
