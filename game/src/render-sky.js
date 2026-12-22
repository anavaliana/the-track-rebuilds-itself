// Sky, sun, distant scenery silhouettes and lap-3 weather. The horizon
// parallaxes against steering (state.skyOffset), so corners feel like the
// world is swinging past. Each circuit gets its own silhouette family.

import { VIEW_H, VIEW_W } from './config.js';

function ridge(ctx, baseY, amp, offset, color, seed) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  for (let x = 0; x <= VIEW_W; x += 32) {
    const t = (x + offset) * 0.004 + seed;
    const y = baseY - Math.abs(Math.sin(t * 1.7) * amp + Math.sin(t * 4.3) * amp * 0.35);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fill();
}

function volcano(ctx, offset, palette, lap) {
  const cx = 880 - (offset % 1600) * 0.35;
  ctx.fillStyle = palette.far;
  ctx.beginPath();
  ctx.moveTo(cx - 430, 470);
  ctx.lineTo(cx - 90, 205);
  ctx.lineTo(cx + 90, 205);
  ctx.lineTo(cx + 430, 470);
  ctx.closePath();
  ctx.fill();
  // Lava throat and glowing rivers, brighter every lap.
  ctx.fillStyle = lap === 3 ? '#ff5a2a' : '#ff8a3c';
  ctx.beginPath();
  ctx.ellipse(cx, 208, 92, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = lap === 3 ? '#ffb02e' : '#ff7a2a';
  ctx.lineWidth = 5 + lap * 2;
  for (const dx of [-40, 0, 45]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, 215);
    ctx.quadraticCurveTo(cx + dx * 2.4, 330, cx + dx * 4.2, 465);
    ctx.stroke();
  }
  // Smoke plume.
  ctx.fillStyle = 'rgba(40,30,55,0.5)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(cx + i * 34, 185 - i * 22, 42 + i * 17, 17 + i * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function harborSkyline(ctx, offset, palette) {
  ctx.fillStyle = palette.far;
  const shift = -((offset * 0.6) % 240);
  for (let i = -1; i < 7; i++) {
    const x = shift + i * 240;
    const h = 90 + ((i * 67) % 90 + 90) % 90;
    ctx.fillRect(x, 470 - h, 150, h);
    // Crane arm.
    ctx.fillRect(x + 118, 470 - h - 95, 12, 95);
    ctx.fillRect(x + 40, 470 - h - 95, 150, 10);
    ctx.fillRect(x + 60, 470 - h - 85, 4, 42);
  }
  ctx.fillStyle = palette.accent;
  for (let i = 0; i < 40; i++) {
    const x = ((i * 173 - offset * 0.6) % 1400 + 1400) % 1400 - 60;
    ctx.fillRect(x, 400 + (i * 37) % 58, 5, 5);
  }
}

function aurora(ctx, t) {
  for (let band = 0; band < 3; band++) {
    const grad = ctx.createLinearGradient(0, 40 + band * 46, 0, 190 + band * 46);
    grad.addColorStop(0, 'rgba(46,230,168,0)');
    grad.addColorStop(0.5, `rgba(46,230,168,${0.24 - band * 0.06})`);
    grad.addColorStop(1, 'rgba(176,77,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 150 + band * 46);
    for (let x = 0; x <= VIEW_W; x += 40) {
      ctx.lineTo(x, 120 + band * 46 + Math.sin(x * 0.006 + t * 0.7 + band) * 34);
    }
    for (let x = VIEW_W; x >= 0; x -= 40) {
      ctx.lineTo(x, 210 + band * 46 + Math.sin(x * 0.006 + t * 0.7 + band) * 34);
    }
    ctx.closePath();
    ctx.fill();
  }
}

function weather(ctx, state, t) {
  const lap = state.player.lap;
  if (lap < 3) return;
  const kind = state.track.scenery;
  ctx.save();
  if (kind === 'harbor') {
    ctx.strokeStyle = 'rgba(160,220,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = ((i * 149 + t * 620) % 1400) - 60;
      const y = (i * 211 + t * 980) % 820;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 9, y + 30);
    }
    ctx.stroke();
  } else {
    // Ash over Emberfall, snow over Frostbite: same fall, different colour.
    ctx.fillStyle = kind === 'volcano' ? 'rgba(255,150,80,0.75)' : 'rgba(240,250,255,0.9)';
    for (let i = 0; i < 110; i++) {
      const x = ((i * 137 + Math.sin(t * 2 + i) * 26 + t * 90) % 1320);
      const y = (i * 197 + t * (kind === 'volcano' ? 150 : 110)) % 820;
      ctx.beginPath();
      ctx.arc(x, y, kind === 'volcano' ? 2.4 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function renderSky(ctx, state, t) {
  const palette = state.variant.palette;
  const lap = state.player.lap;
  const grad = ctx.createLinearGradient(0, 0, 0, 500);
  grad.addColorStop(0, palette.skyTop);
  grad.addColorStop(0.55, palette.skyMid);
  grad.addColorStop(1, palette.skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (lap === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 90; i++) {
      const x = (i * 271) % VIEW_W;
      const y = (i * 113) % 300;
      ctx.fillRect(x, y, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
    }
    if (state.track.scenery === 'glacier') aurora(ctx, t);
  }

  // Sun on laps 1-2, a pale moon on lap 3.
  const sunX = 300 - (state.skyOffset ?? 0) * 0.12;
  const sunY = lap === 1 ? 300 : lap === 2 ? 360 : 130;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  glow.addColorStop(0, palette.sun);
  glow.addColorStop(0.32, `${palette.sun}55`);
  glow.addColorStop(1, `${palette.sun}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = palette.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, lap === 3 ? 34 : 52, 0, Math.PI * 2);
  ctx.fill();

  const offset = state.skyOffset ?? 0;
  if (state.track.scenery === 'volcano') volcano(ctx, offset, palette, lap);
  if (state.track.scenery === 'harbor') harborSkyline(ctx, offset, palette);
  ridge(ctx, 478, 120, offset * 0.5, palette.far, 3.1);
  ridge(ctx, 492, 74, offset, palette.near, 7.7);
  weather(ctx, state, t);
}
