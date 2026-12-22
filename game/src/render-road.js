// The pseudo-3D road: segment projection, rumble strips, bridge rails,
// finish checks, boost pads, scenery, item boxes, traps, meteors, rival
// and ghost karts, lightning. Classic segment renderer, written for this game.

import {
  CAMERA_DEPTH, CAMERA_HEIGHT, DRAW_SEGMENTS, PLAYER_Z, ROAD_W, RUMBLE,
  SEG_COUNT, SEG_LEN, TRACK_LEN, VIEW_H, VIEW_W, clamp, lerp, overlap,
} from './config.js';
import { poly, roundRect, shade } from './draw-helpers.js';
import { drawKart } from './render-karts.js';
import { drawArch, drawItemBox, drawSprite } from './render-sprites.js';
import { segmentAt } from './track-build.js';

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x ?? 0) - cameraX;
  p.camera.y = (p.world.y ?? 0) - cameraY;
  p.camera.z = (p.world.z ?? 0) - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + (p.screen.scale * p.camera.x * VIEW_W) / 2);
  p.screen.y = Math.round(VIEW_H / 2 - (p.screen.scale * p.camera.y * VIEW_H) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_W * VIEW_W) / 2);
}

function drawSegment(ctx, state, seg, t) {
  const palette = state.variant.palette;
  const alt = Math.floor(seg.index / RUMBLE) % 2 === 0;
  const x1 = seg.p1.screen.x; const y1 = seg.p1.screen.y; const w1 = seg.p1.screen.w;
  const x2 = seg.p2.screen.x; const y2 = seg.p2.screen.y; const w2 = seg.p2.screen.w;
  const r1 = w1 / 7; const r2 = w2 / 7;
  const l1 = w1 / 32; const l2 = w2 / 32;

  // Ground: grass/ash/snow normally; glowing hazard sea under the bridge.
  if (seg.bridge) {
    const glow = palette.hazard === 'lava'
      ? (alt ? '#d94808' : '#f0560c')
      : (alt ? '#14456b' : '#185078');
    ctx.fillStyle = glow;
    ctx.fillRect(0, y2, VIEW_W, y1 - y2);
    // Molten cracks / foam streaks sliding under the deck.
    ctx.fillStyle = palette.hazard === 'lava' ? 'rgba(255,214,64,0.75)' : 'rgba(140,230,255,0.5)';
    const crackY = y2 + (y1 - y2) * (0.3 + 0.4 * Math.abs(Math.sin(seg.index * 2.7 + t * 0.7)));
    ctx.fillRect(0, crackY, VIEW_W, Math.max(1, (y1 - y2) * 0.16));
    ctx.fillStyle = palette.hazard === 'lava' ? 'rgba(255,122,42,0.55)' : 'rgba(90,190,240,0.35)';
    const crack2Y = y2 + (y1 - y2) * (0.75 - 0.3 * Math.abs(Math.cos(seg.index * 1.9 + t * 0.5)));
    ctx.fillRect(0, crack2Y, VIEW_W, Math.max(1, (y1 - y2) * 0.1));
  } else {
    ctx.fillStyle = alt ? palette.groundA : palette.groundB;
    ctx.fillRect(0, y2, VIEW_W, y1 - y2);
  }

  poly(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2,
    alt ? palette.rumbleA : palette.rumbleB);
  poly(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2,
    alt ? palette.rumbleA : palette.rumbleB);
  poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2,
    alt ? palette.road : palette.roadAlt);

  if (seg.finishLine) {
    // Chequered start/finish strip across the whole road.
    const cols = 10;
    for (let c = 0; c < cols; c++) {
      const fx1 = x1 - w1 + (2 * w1 * c) / cols;
      const fx2 = x2 - w2 + (2 * w2 * c) / cols;
      poly(ctx, fx1, y1, fx1 + (2 * w1) / cols, y1,
        fx2 + (2 * w2) / cols, y2, fx2, y2,
        c % 2 === 0 ? '#f4f0e6' : '#14161f');
    }
  } else if (alt) {
    poly(ctx, x1 - l1 / 2, y1, x1 + l1 / 2, y1, x2 + l2 / 2, y2, x2 - l2 / 2, y2, palette.lane);
    poly(ctx, x1 - w1 * 0.52 - l1 / 2, y1, x1 - w1 * 0.52 + l1 / 2, y1,
      x2 - w2 * 0.52 + l2 / 2, y2, x2 - w2 * 0.52 - l2 / 2, y2, palette.lane);
    poly(ctx, x1 + w1 * 0.52 - l1 / 2, y1, x1 + w1 * 0.52 + l1 / 2, y1,
      x2 + w2 * 0.52 + l2 / 2, y2, x2 + w2 * 0.52 - l2 / 2, y2, palette.lane);
  }

  if (seg.boostPad) {
    const pulse = 0.65 + 0.35 * Math.sin(t * 9 + seg.index);
    ctx.fillStyle = `rgba(34,255,224,${pulse})`;
    poly(ctx, x1 - w1 * 0.5, y1, x1, y1 - (y1 - y2) * 0.9, x1 + w1 * 0.5, y1,
      x1, y1 - (y1 - y2) * 0.25, `rgba(34,255,224,${pulse})`);
  }
  if (seg.bridge) {
    // Support pillars dropping into the lava/water below the deck edges.
    if (seg.index % 24 === 0 && w1 > 26) {
      const pillarW = Math.max(3, w1 * 0.07);
      const drop = Math.max(10, w1 * 0.55);
      ctx.fillStyle = '#1c1420';
      ctx.fillRect(x1 - w1 - r1 - pillarW * 0.4, y1, pillarW, drop);
      ctx.fillRect(x1 + w1 + r1 - pillarW * 0.6, y1, pillarW, drop);
      ctx.fillStyle = palette.hazard === 'lava' ? 'rgba(255,140,40,0.65)' : 'rgba(120,220,255,0.45)';
      ctx.fillRect(x1 - w1 - r1 - pillarW * 0.4, y1 + drop - 3, pillarW, 3);
      ctx.fillRect(x1 + w1 + r1 - pillarW * 0.6, y1 + drop - 3, pillarW, 3);
    }
    // Double guardrail on posts so the drop reads at speed.
    const railH1 = Math.max(3, w1 * 0.16);
    const railH2 = Math.max(2, w2 * 0.16);
    for (const side of [-1, 1]) {
      const ex1 = x1 + side * (w1 + r1 * 0.55);
      const ex2 = x2 + side * (w2 + r2 * 0.55);
      const thick1 = Math.max(2, w1 * 0.035);
      const thick2 = Math.max(1, w2 * 0.035);
      // top rail + mid rail
      poly(ctx, ex1 - thick1, y1 - railH1, ex1 + thick1, y1 - railH1,
        ex2 + thick2, y2 - railH2, ex2 - thick2, y2 - railH2, palette.accent);
      poly(ctx, ex1 - thick1 * 0.8, y1 - railH1 * 0.52, ex1 + thick1 * 0.8, y1 - railH1 * 0.52,
        ex2 + thick2 * 0.8, y2 - railH2 * 0.52, ex2 - thick2 * 0.8, y2 - railH2 * 0.52,
        '#f4f0e6');
      // posts every few segments
      if (seg.index % 8 === 0 && w1 > 18) {
        ctx.fillStyle = '#22242e';
        ctx.fillRect(ex1 - thick1 * 0.7, y1 - railH1, thick1 * 1.4, railH1);
      }
    }
  }
  if (seg.fog > 0.02) {
    ctx.fillStyle = palette.fog;
    ctx.globalAlpha = seg.fog;
    ctx.fillRect(0, y2, VIEW_W, y1 - y2);
    ctx.globalAlpha = 1;
  }
}

export function renderRoad(ctx, state, t) {
  const player = state.player;
  const variant = state.variant;
  // Projection works in lap-local coordinates; cumulative distance (laps
  // included) would push every segment behind the camera from lap 2 on.
  const position = ((player.dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  const playerZ = position + PLAYER_Z;
  const baseSeg = segmentAt(variant, ((position % TRACK_LEN) + TRACK_LEN) % TRACK_LEN);
  const basePct = (((position % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const playerSeg = segmentAt(variant, ((playerZ % TRACK_LEN) + TRACK_LEN) % TRACK_LEN);
  const playerPct = (((playerZ % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.y1, playerSeg.y2, playerPct);

  let maxy = VIEW_H;
  let x = 0;
  let dx = -(baseSeg.curve * basePct);
  const drawn = [];
  const projected = [];
  for (let n = 0; n < DRAW_SEGMENTS; n++) {
    const seg = variant.segments[(baseSeg.index + n) % SEG_COUNT];
    const looped = seg.index < baseSeg.index;
    const camZ = position - (looped ? TRACK_LEN : 0);
    seg.fog = 1 - Math.exp(-((n / DRAW_SEGMENTS) ** 2) * 3.2);
    seg.clip = maxy;
    seg.p1.world.y = seg.y1;
    seg.p2.world.y = seg.y2;
    project(seg.p1, player.x * ROAD_W - x, CAMERA_HEIGHT + playerY, camZ);
    project(seg.p2, player.x * ROAD_W - x - dx, CAMERA_HEIGHT + playerY, camZ);
    x += dx;
    dx += seg.curve;
    projected.push(seg);
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y
      || seg.p2.screen.y >= maxy) continue;
    drawSegment(ctx, state, seg, t);
    drawn.push(seg);
    maxy = seg.p1.screen.y;
  }

  // Back-to-front: scenery, boxes, traps, meteors, then karts.
  const screenFor = (dist, lateralX) => {
    const rel = dist - player.dist;
    if (rel < -SEG_LEN || rel > DRAW_SEGMENTS * SEG_LEN) return null;
    const seg = segmentAt(variant, ((dist % TRACK_LEN) + TRACK_LEN) % TRACK_LEN);
    if (!drawn.includes(seg)) return null;
    const pct = (((dist % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
    const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
    const sx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct)
      + (scale * lateralX * ROAD_W * VIEW_W) / 2;
    const sy = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
    return { sx, sy, scale, seg };
  };

  for (let n = projected.length - 1; n >= 0; n--) {
    const seg = projected[n];
    const scale = seg.p1.screen.scale;
    const segDrawn = drawn.includes(seg);
    for (const sprite of seg.sprites) {
      // Tall warning signs stay visible over a crest even when their road
      // segment is occluded; ordinary scenery waits for its segment.
      if (!segDrawn && sprite.kind !== 'sign') continue;
      const destX = seg.p1.screen.x + (scale * sprite.offset * ROAD_W * VIEW_W) / 2;
      if (destX < -320 || destX > VIEW_W + 320) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, VIEW_W, seg.clip);
      ctx.clip();
      drawSprite(ctx, state, sprite, destX, seg.p1.screen.y, scale, t);
      ctx.restore();
    }
    if (seg.itemRow && segDrawn) {
      for (let slot = 0; slot < seg.itemRow.length; slot++) {
        const key = `${player.lap}:${seg.index}:${slot}`;
        if (state.time < (state.boxesTaken.get(key) ?? -Infinity)) continue;
        const bx = seg.itemRow[slot];
        const destX = seg.p1.screen.x + (scale * bx * ROAD_W * VIEW_W) / 2;
        const size = clamp(0.21 * scale * ROAD_W * (VIEW_W / 2), 0, 78);
        if (size > 5) drawItemBox(ctx, destX, seg.p1.screen.y, size, t, seg.index + slot * 2.1);
      }
    }
    if (seg.arch) drawArch(ctx, state, seg);
  }

  for (const h of state.hazards) {
    const s = screenFor(h.dist, h.x);
    if (!s) continue;
    const w = 0.4 * s.scale * ROAD_W * (VIEW_W / 2);
    if (w < 4) continue;
    if (h.type === 'peel') {
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath();
      ctx.ellipse(s.sx, s.sy - w * 0.1, w * 0.4, w * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c7a008';
      ctx.lineWidth = Math.max(1, w * 0.05);
      ctx.stroke();
    } else if (h.type === 'meteor') {
      ctx.fillStyle = '#2a1a12';
      ctx.beginPath();
      ctx.ellipse(s.sx, s.sy, w * 0.62, w * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff7a2a';
      ctx.beginPath();
      ctx.ellipse(s.sx, s.sy - w * 0.03, w * 0.36, w * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(18,18,28,0.88)';
      ctx.beginPath();
      ctx.ellipse(s.sx, s.sy, w * 0.55, w * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(140,180,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(s.sx - w * 0.14, s.sy - w * 0.04, w * 0.2, w * 0.05, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const m of state.meteors) {
    const s = screenFor(m.dist, m.x);
    if (!s) continue;
    const fall = clamp(m.t / m.fallTime, 0, 1);
    const size = 0.3 * s.scale * ROAD_W * (VIEW_W / 2);
    const my = s.sy - (1 - fall) * 340 - size;
    // Target ring on the road so it can be dodged fairly.
    ctx.strokeStyle = `rgba(255,60,40,${0.45 + fall * 0.5})`;
    ctx.lineWidth = Math.max(2, size * 0.08);
    ctx.beginPath();
    ctx.ellipse(s.sx, s.sy, size * (1.5 - fall * 0.6), size * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    const grad = ctx.createLinearGradient(s.sx, my - size * 3, s.sx, my);
    grad.addColorStop(0, 'rgba(255,122,42,0)');
    grad.addColorStop(1, '#ffb02e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s.sx - size * 0.4, my);
    ctx.lineTo(s.sx + size * 0.4, my);
    ctx.lineTo(s.sx + size * 0.9, my - size * 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a2c1a';
    ctx.beginPath();
    ctx.arc(s.sx, my, size * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath();
    ctx.arc(s.sx - size * 0.14, my - size * 0.1, size * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const others = state.racers
    .filter((r) => !r.isPlayer)
    .sort((a, b) => b.dist - a.dist);
  for (const racer of others) {
    const s = screenFor(racer.dist, racer.x);
    if (!s) continue;
    const w = clamp(0.36 * s.scale * ROAD_W * (VIEW_W / 2), 0, 330);
    if (w < 7) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, s.seg.clip + w * 0.2);
    ctx.clip();
    drawKart(ctx, s.sx, s.sy, w, racer.color, racer.accent, {
      steer: racer.steerVisual,
      spin: racer.spinT > 0 ? (1.25 - racer.spinT) * 9 : 0,
      boost: racer.boostT > 0,
      rocket: racer.rocketT > 0,
      shield: racer.shieldT > 0,
      crown: racer.crownT > 0,
      name: racer.name,
      drift: racer.driftDir,
      driftCharge: racer.driftCharge,
      flicker: t,
      plate: String(racer.position),
      bounce: Math.sin(t * 22 + racer.aiWobble) * Math.min(3, racer.speed / 4000),
    });
    ctx.restore();
  }

  // Time-trial ghost: your best lap, semi-transparent, no collision.
  if (state.ghostPos) {
    const s = screenFor(state.ghostPos.dist, state.ghostPos.x);
    if (s) {
      const w = clamp(0.36 * s.scale * ROAD_W * (VIEW_W / 2), 0, 330);
      if (w >= 7) {
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.rect(0, 0, VIEW_W, s.seg.clip + w * 0.2);
        ctx.clip();
        drawKart(ctx, s.sx, s.sy, w, '#9fe8ff', '#ffffff',
          { steer: 0, name: 'GHOST', plate: 'G', flicker: t });
        ctx.restore();
      }
    }
  }

  // Lightning bolts on storm victims.
  for (const bolt of state.bolts ?? []) {
    const s = screenFor(bolt.dist, bolt.x);
    if (!s) continue;
    ctx.save();
    ctx.globalAlpha = 1 - bolt.t / bolt.ttl;
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 5;
    ctx.shadowColor = '#ffe14d';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    let bx = s.sx + 30;
    let by = Math.max(0, s.sy - 430);
    ctx.moveTo(bx, by);
    for (let i = 1; i <= 7; i++) {
      bx = s.sx + Math.sin(bolt.seed + i * 2.4) * 34 * (1 - i / 8);
      by = s.sy - 430 + (430 * i) / 7;
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.restore();
  }

  // World particles (sparks at a kart, lap ring...).
  for (const p of state.particles) {
    if (p.dist == null) continue;
    const s = screenFor(p.dist, p.x);
    if (!s) continue;
    const size = Math.max(1.5, p.size * s.scale * 900);
    ctx.globalAlpha = 1 - p.t / p.ttl;
    ctx.fillStyle = p.color;
    ctx.fillRect(s.sx + p.vx * p.t * s.scale * 60, s.sy + p.vy * p.t * 0.4, size, size);
  }
  ctx.globalAlpha = 1;

  // Player kart, big at the bottom. The camera sits behind it, so lateral
  // movement shows as lean and drift angle rather than translation.
  if (playerSeg.bridge) {
    // Heat glow crawling up the frame edges: lava is *below* you.
    for (const side of [0, 1]) {
      const gx = side ? VIEW_W : 0;
      const grad = ctx.createRadialGradient(gx, VIEW_H, 40, gx, VIEW_H, 560);
      const hot = state.variant.palette.hazard === 'lava';
      grad.addColorStop(0, hot ? 'rgba(255,110,20,0.42)' : 'rgba(60,170,240,0.34)');
      grad.addColorStop(1, 'rgba(255,110,20,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(side ? VIEW_W - 560 : 0, VIEW_H - 420, 560, 420);
    }
  }

  const speedRatio = player.speed / 11800;
  const bounce = player.offroad
    ? Math.sin(t * 46) * 5
    : Math.sin(t * 24) * Math.min(2.2, speedRatio * 2.2);
  const jump = player.jumpT > 0 ? Math.sin((0.55 - player.jumpT) / 0.55 * Math.PI) * 74 : 0;
  if (player.driftDir !== 0) {
    ctx.fillStyle = 'rgba(240,240,245,0.28)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(640 - player.driftDir * (130 + i * 22), 780 - i * 6,
        18 + i * 6, 9 + i * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawKart(ctx, 640 + player.steerVisual * 26, 796 - jump, 348, player.color, player.accent, {
    steer: player.steerVisual,
    spin: player.spinT > 0 ? (1.25 - player.spinT) * 9 : 0,
    boost: player.boostT > 0,
    rocket: player.rocketT > 0,
    shield: player.shieldT > 0,
    crown: player.crownT > 0,
    name: state.phase === 'countdown' ? 'YOU' : null,
    drift: player.driftDir,
    driftCharge: player.driftCharge,
    flicker: t,
    plate: String(player.position),
    bounce,
  });

  return { playerSeg, overlap };
}
