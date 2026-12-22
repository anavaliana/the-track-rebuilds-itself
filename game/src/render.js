// Frame orchestration: sky, road, HUD, then screen-space effects
// (confetti), pause and mute overlays. Menu and results delegate to
// render-menu.js; everything race-shaped delegates down the chain.

import { VIEW_H, VIEW_W } from './config.js';
import { displayText, labelText, roundRect } from './draw-helpers.js';
import { renderSky } from './render-sky.js';
import { renderRoad } from './render-road.js';
import { renderHud } from './render-hud.js';
import { renderMenu, renderResults } from './render-menu.js';

function renderScreenParticles(ctx, state) {
  for (const p of state.particles) {
    if (p.sx == null) continue;
    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(p.spin ?? 0);
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.ttl);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function renderFrame(ctx, app, t) {
  if (app.screen === 'menu') {
    renderMenu(ctx, { ...app.ui, muted: app.muted }, t, app.mouse);
    return;
  }
  const state = app.race;
  renderSky(ctx, state, t);
  renderRoad(ctx, state, t);

  // Speed lines sell the kick without a shader: strong on boost/rocket,
  // present at plain top speed, drawn under the HUD so panels stay clean.
  const p = state.player;
  const rush = p.rocketT > 0 ? 1 : p.boostT > 0 ? 0.9
    : p.speed > 12400 ? 0.55 : p.driftDir !== 0 ? 0.35 : 0;
  if (rush > 0 && state.phase === 'racing') {
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const y = 90 + ((i * 173 + t * 1150) % 620);
      const inset = (i * 53) % 210;
      const x = side > 0 ? VIEW_W - 18 - inset : 18 + inset;
      const len = 70 + ((i * 37) % 90);
      ctx.strokeStyle = `rgba(255,255,255,${(0.16 + rush * 0.4) * (1 - inset / 320)})`;
      ctx.lineWidth = 2.5 + rush * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - side * len, y + len * 0.22);
      ctx.stroke();
    }
  }

  renderHud(ctx, state, t);
  renderScreenParticles(ctx, state);

  if (app.screen === 'results') renderResults(ctx, state, t, app.resultsFocus);

  // Daily-challenge rain: visible weather, not just a grip number.
  if (state.weather?.id === 'rain' && state.phase === 'racing') {
    ctx.strokeStyle = 'rgba(170,210,255,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const rx = (i * 173 + t * 260) % (VIEW_W + 80) - 40;
      const ry = (i * 291 + t * 980) % VIEW_H;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 7, ry + 26);
    }
    ctx.stroke();
  }

  // Achievement toast(s): slide in under the mode pill, queue in app.toasts.
  if (app.toasts?.length) {
    const toast = app.toasts[0];
    const alpha = Math.min(1, toast.t / 0.4, Math.max(0, (4 - toast.t) / 0.4));
    ctx.save();
    ctx.globalAlpha = alpha;
    roundRect(ctx, VIEW_W / 2 - 260, 44, 520, 56, 16,
      'rgba(14,10,38,0.92)', '#ffd23e', 3);
    displayText(ctx, toast.icon, VIEW_W / 2 - 216, 72, 34, '#ffd23e');
    labelText(ctx, 'ACHIEVEMENT UNLOCKED', VIEW_W / 2 - 182, 62, 13,
      '#ffd23e', 'left', 900);
    labelText(ctx, toast.name, VIEW_W / 2 - 182, 86, 21, '#ffffff', 'left', 900);
    ctx.restore();
  }

  if (app.paused) {
    ctx.fillStyle = 'rgba(6,4,20,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    roundRect(ctx, VIEW_W / 2 - 260, 270, 520, 240, 20, 'rgba(12,9,34,0.95)', '#22ffe0', 3);
    displayText(ctx, 'PAUSED', VIEW_W / 2, 340, 58, '#ffffff');
    labelText(ctx, 'P — resume      R R — restart race', VIEW_W / 2, 408, 20, '#ffffff', 'center', 800);
    labelText(ctx, 'M — mute      Esc — back to menu', VIEW_W / 2, 444, 20,
      'rgba(255,255,255,0.8)', 'center', 700);
  }
  if (app.muted) {
    labelText(ctx, '🔇 MUTED (M)', VIEW_W - 24, VIEW_H - 24, 16,
      'rgba(255,255,255,0.85)', 'right', 800);
  }
  if (app.restartArmed) {
    labelText(ctx, 'Press R again to restart', VIEW_W / 2, 120, 22, '#ffd23e', 'center', 900);
  }
}
