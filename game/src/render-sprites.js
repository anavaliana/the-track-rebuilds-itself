// Roadside scenery, floating item boxes and start/bridge/shortcut arches:
// everything that stands beside or above the road, drawn procedurally.
// render-road.js projects them; this file only paints the shapes.

import { ROAD_W, VIEW_W, clamp } from './config.js';
import { roundRect, shade } from './draw-helpers.js';

const SPRITE_SIZE = {
  rock: [1.15, 0.8], deadtree: [0.8, 1.9], crystal: [0.7, 1.5], torch: [0.34, 1.15],
  pine: [1.0, 2.1], ice: [0.9, 1.3], container: [1.7, 1.05], lamp: [0.3, 2.0],
  crate: [0.85, 0.85], crane: [1.5, 2.6], sign: [1.55, 1.2],
};

export function drawSprite(ctx, state, sprite, destX, destY, scale, t) {
  const [wUnits, hUnits] = SPRITE_SIZE[sprite.kind] ?? [1, 1];
  const w = wUnits * sprite.scale * scale * ROAD_W * (VIEW_W / 2);
  const h = hUnits * sprite.scale * scale * ROAD_W * (VIEW_W / 2);
  if (w < 3 || w > 640) return; // passing through scenery must not white out the frame
  const x = destX - w / 2;
  const y = destY - h;
  const palette = state.variant.palette;
  ctx.save();
  switch (sprite.kind) {
    case 'rock':
      ctx.fillStyle = shade(palette.near.startsWith('#') ? palette.near : '#333333', 26);
      ctx.beginPath();
      ctx.moveTo(x, destY);
      ctx.lineTo(x + w * 0.18, y + h * 0.4);
      ctx.lineTo(x + w * 0.52, y);
      ctx.lineTo(x + w * 0.85, y + h * 0.35);
      ctx.lineTo(x + w, destY);
      ctx.closePath();
      ctx.fill();
      break;
    case 'deadtree':
    case 'pine': {
      ctx.fillStyle = '#2c1e18';
      ctx.fillRect(destX - w * 0.05, destY - h * 0.35, w * 0.1, h * 0.35);
      if (sprite.kind === 'pine') {
        ctx.fillStyle = state.player.lap === 3 ? '#0e3a2e' : '#1e5e46';
        for (let i = 0; i < 3; i++) {
          const tw = w * (1 - i * 0.24);
          const ty = destY - h * (0.28 + i * 0.26);
          ctx.beginPath();
          ctx.moveTo(destX - tw / 2, ty);
          ctx.lineTo(destX + tw / 2, ty);
          ctx.lineTo(destX, ty - h * 0.34);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.moveTo(destX - w * 0.14, destY - h * 0.88);
        ctx.lineTo(destX + w * 0.14, destY - h * 0.88);
        ctx.lineTo(destX, destY - h * 1.02);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.strokeStyle = '#1c1410';
        ctx.lineWidth = Math.max(2, w * 0.07);
        ctx.lineCap = 'round';
        for (const [dx, dy] of [[-0.42, -0.95], [0.38, -1.0], [0.05, -1.12]]) {
          ctx.beginPath();
          ctx.moveTo(destX, destY - h * 0.32);
          ctx.quadraticCurveTo(destX + dx * w * 0.5, destY + dy * h * 0.6, destX + dx * w, destY + dy * h);
          ctx.stroke();
        }
      }
      break;
    }
    case 'crystal':
    case 'ice': {
      const col = sprite.kind === 'ice' ? '#bfe9ff' : palette.accent;
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.88;
      for (const [dx, hh, ww] of [[-0.22, 0.72, 0.34], [0.05, 1, 0.42], [0.3, 0.58, 0.3]]) {
        ctx.beginPath();
        ctx.moveTo(destX + (dx - ww / 2) * w, destY);
        ctx.lineTo(destX + dx * w, destY - h * hh);
        ctx.lineTo(destX + (dx + ww / 2) * w, destY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'torch':
    case 'lamp': {
      ctx.fillStyle = '#22242e';
      ctx.fillRect(destX - w * 0.06, y + h * 0.18, w * 0.12, h * 0.82);
      const flicker = 0.85 + 0.3 * Math.sin(t * 13 + destX);
      const glow = ctx.createRadialGradient(destX, y + h * 0.12, 1, destX, y + h * 0.12, w * 1.5 * flicker);
      const flame = sprite.kind === 'torch' ? '255,150,50' : '120,230,255';
      glow.addColorStop(0, `rgba(${flame},0.95)`);
      glow.addColorStop(1, `rgba(${flame},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(destX - w * 1.6, y - h * 0.3, w * 3.2, h * 0.9);
      ctx.fillStyle = sprite.kind === 'torch' ? '#ffb02e' : '#b8fff2';
      ctx.beginPath();
      ctx.ellipse(destX, y + h * 0.12, w * 0.16, h * 0.11 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'container': {
      const colors = ['#c73e2e', '#2e7ac7', '#2ea86b', '#c78a2e', '#7a3ec7'];
      const col = colors[Math.floor(sprite.tint * colors.length) % colors.length];
      roundRect(ctx, x, y, w, h, 3, col);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      for (let i = 1; i < 6; i++) ctx.fillRect(x + (w * i) / 6, y, Math.max(1, w * 0.02), h);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = Math.max(1, w * 0.015);
      ctx.strokeRect(x, y, w, h);
      break;
    }
    case 'crate':
      roundRect(ctx, x, y, w, h, 3, '#8a6134');
      ctx.strokeStyle = '#5e3f1e';
      ctx.lineWidth = Math.max(1, w * 0.04);
      ctx.strokeRect(x, y, w, h);
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + w, y + h);
      ctx.moveTo(x + w, y); ctx.lineTo(x, y + h);
      ctx.stroke();
      break;
    case 'crane': {
      ctx.fillStyle = '#2c3040';
      ctx.fillRect(destX - w * 0.05, y, w * 0.1, h);
      ctx.fillRect(x, y, w, h * 0.05);
      ctx.fillRect(x + w * 0.78, y, Math.max(1, w * 0.02), h * 0.34);
      roundRect(ctx, x + w * 0.62, y + h * 0.34, w * 0.34, h * 0.16, 2, '#c73e2e');
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath();
      ctx.arc(destX, y - h * 0.02, Math.max(2, w * 0.035), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'sign': {
      // Roadside warning board: BRIDGE / SHORTCUT, arrow toward the road.
      ctx.fillStyle = '#22242e';
      ctx.fillRect(destX - w * 0.035, y + h * 0.42, w * 0.07, h * 0.58);
      const boardY = y + h * 0.04;
      const boardH = h * 0.42;
      roundRect(ctx, x, boardY, w, boardH, Math.max(2, w * 0.04),
        '#14161f', palette.accent, Math.max(1.5, w * 0.025));
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      const ay = boardY + boardH * 0.78;
      // Sign stands on the right shoulder, so the arrow points left,
      // back toward the road / ramp mouth.
      ctx.moveTo(x + w * 0.9, ay);
      ctx.lineTo(x + w * 0.28, ay);
      ctx.lineTo(x + w * 0.28, ay - boardH * 0.13);
      ctx.lineTo(x + w * 0.08, ay + boardH * 0.02);
      ctx.lineTo(x + w * 0.28, ay + boardH * 0.17);
      ctx.lineTo(x + w * 0.28, ay + boardH * 0.04);
      ctx.lineTo(x + w * 0.9, ay + boardH * 0.04);
      ctx.closePath();
      ctx.fill();
      if (w > 34) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.min(w * 0.21, boardH * 0.52)}px "Arial Black", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sprite.label ?? '', destX, boardY + boardH * 0.34);
      }
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

export function drawItemBox(ctx, destX, destY, size, t, seed) {
  const bob = Math.sin(t * 3.4 + seed) * size * 0.14;
  const y = destY - size * 0.85 + bob;
  const glow = ctx.createRadialGradient(destX, y, 2, destX, y, size * 1.15);
  glow.addColorStop(0, 'rgba(255,210,62,0.75)');
  glow.addColorStop(1, 'rgba(255,210,62,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(destX - size * 1.2, y - size * 1.2, size * 2.4, size * 2.4);
  ctx.save();
  ctx.translate(destX, y);
  ctx.rotate(Math.sin(t * 2.2 + seed) * 0.16);
  const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#ffe14d');
  grad.addColorStop(0.55, '#ff7ac8');
  grad.addColorStop(1, '#37c8e8');
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18, grad, '#ffffff', Math.max(1.5, size * 0.05));
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${size * 0.66}px "Arial Black", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, size * 0.03);
  ctx.restore();
}

export function drawArch(ctx, state, seg) {
  const { x, y, w } = seg.p1.screen;
  if (w < 34) return;
  const palette = state.variant.palette;
  const pillarW = Math.max(6, w * 0.07);
  const topY = y - w * 0.78;
  ctx.fillStyle = '#1c1f2c';
  ctx.fillRect(x - w - pillarW, topY, pillarW, y - topY);
  ctx.fillRect(x + w, topY, pillarW, y - topY);
  const label = seg.finishLine
    ? state.track.name
    : seg.bridge ? 'BRIDGE' : 'SHORTCUT RAMP';
  ctx.fillStyle = '#ffffff';
  let archFont = Math.max(11, w * 0.105);
  ctx.font = `900 ${archFont}px "Arial Black", Arial, sans-serif`;
  const labelW = ctx.measureText(label).width;
  if (labelW > (w + pillarW) * 2 - 12) {
    archFont = Math.max(9, archFont * (((w + pillarW) * 2 - 12) / labelW));
    ctx.font = `900 ${archFont}px "Arial Black", Arial, sans-serif`;
  }
  const bannerH = Math.max(w * 0.17, archFont * 1.35);
  roundRect(ctx, x - w - pillarW, topY - bannerH, (w + pillarW) * 2, bannerH, 6,
    '#14161f', palette.accent, Math.max(2, w * 0.012));
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, topY - bannerH / 2);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#f4f0e6' : palette.accent;
    const fx = x - w + (2 * w * i) / 12;
    ctx.fillRect(fx, topY + 2, (2 * w) / 12, Math.max(3, w * 0.035));
  }
}

