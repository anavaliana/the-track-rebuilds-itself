// Procedural kart art, rear three-quarter view: fat rear wheels, spoiler,
// driver with a striped helmet, exhausts that spit boost flame. One draw
// function serves the huge player kart and the whole rival field, so every
// kart on the grid reads as the same family of machine.

import { roundRect, shade } from './draw-helpers.js';

// Draw a kart centred at (cx, groundY) with body width w (pixels).
// opts: {steer, spin (radians), boost, shield, crown, rocket, name, bounce}
export function drawKart(ctx, cx, groundY, w, color, accent, opts = {}) {
  const h = w * 0.72;
  const steer = opts.steer ?? 0;
  const bounce = opts.bounce ?? 0;
  ctx.save();
  ctx.translate(cx, groundY - h / 2 + bounce);
  if (opts.spin) ctx.rotate(opts.spin);
  ctx.rotate(steer * 0.06);
  ctx.scale(1, 1);

  // Shadow: soft wide pool plus a darker core, so karts sit on the road.
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath();
  ctx.ellipse(0, h / 2 - bounce + w * 0.02, w * 0.6, w * 0.115, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, h / 2 - bounce, w * 0.5, w * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();

  if (opts.crown) {
    const glow = ctx.createRadialGradient(0, 0, w * 0.1, 0, 0, w * 0.85);
    glow.addColorStop(0, 'rgba(255,210,62,0.55)');
    glow.addColorStop(1, 'rgba(255,210,62,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-w, -w, w * 2, w * 2);
  }

  // Rear wheels.
  for (const side of [-1, 1]) {
    const wx = side * w * 0.42;
    roundRect(ctx, wx - w * 0.11, h * 0.08, w * 0.22, h * 0.42, w * 0.06, '#14161f');
    roundRect(ctx, wx - w * 0.075, h * 0.16, w * 0.15, h * 0.26, w * 0.04, '#2c3040');
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(wx, h * 0.29, w * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  // Front wheels peeking out, turned by steering.
  for (const side of [-1, 1]) {
    const wx = side * w * 0.38 + steer * w * 0.03;
    roundRect(ctx, wx - w * 0.07, -h * 0.16, w * 0.14, h * 0.3, w * 0.04, '#1a1d28');
  }

  // Body shell.
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.3, 0, h * 0.45);
  bodyGrad.addColorStop(0, shade(color.startsWith('#') ? color : '#888888', 42));
  bodyGrad.addColorStop(1, shade(color.startsWith('#') ? color : '#888888', -38));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.44, h * 0.42);
  ctx.lineTo(-w * 0.4, h * 0.02);
  ctx.quadraticCurveTo(-w * 0.36, -h * 0.24, -w * 0.18, -h * 0.28);
  ctx.lineTo(w * 0.18, -h * 0.28);
  ctx.quadraticCurveTo(w * 0.36, -h * 0.24, w * 0.4, h * 0.02);
  ctx.lineTo(w * 0.44, h * 0.42);
  ctx.closePath();
  ctx.fill();

  // Racing stripe + rear plate.
  ctx.fillStyle = accent;
  ctx.fillRect(-w * 0.07, -h * 0.27, w * 0.14, h * 0.5);
  roundRect(ctx, -w * 0.16, h * 0.14, w * 0.32, h * 0.24, w * 0.03, '#f4f0e6');
  ctx.fillStyle = '#14161f';
  ctx.font = `900 ${Math.max(9, w * 0.17)}px "Arial Black", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(opts.plate ?? '★', 0, h * 0.27);

  // Exhaust pipes.
  for (const side of [-1, 1]) {
    roundRect(ctx, side * w * 0.2 - w * 0.05, h * 0.3, w * 0.1, h * 0.12, w * 0.03, '#565d73');
    ctx.fillStyle = '#10121a';
    ctx.beginPath();
    ctx.ellipse(side * w * 0.2, h * 0.4, w * 0.038, w * 0.028, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Boost / rocket flames: splayed outward-down from the exhausts and
  // drawn over the bodywork, so the kick is visible even for the huge
  // player kart whose tail sits at the bottom edge of the frame.
  if (opts.boost || opts.rocket) {
    const flick = 0.85 + 0.3 * Math.abs(Math.sin((opts.flicker ?? 0) * 31 + w));
    const flameLen = w * (opts.rocket ? 0.5 : 0.37) * flick;
    for (const side of [-1, 1]) {
      const fx = side * w * 0.2;
      const tipX = side * w * 0.46 + steer * w * 0.06;
      const tipY = h * 0.34 + flameLen;
      const grad = ctx.createLinearGradient(fx, h * 0.3, tipX, tipY);
      grad.addColorStop(0, '#fff3c9');
      grad.addColorStop(0.22, opts.rocket ? '#ff2e88' : '#ffb02e');
      grad.addColorStop(0.58, opts.rocket ? '#b04dff' : '#ff5a2a');
      grad.addColorStop(1, 'rgba(255,90,42,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.085, h * 0.3);
      ctx.quadraticCurveTo(fx + side * w * 0.1, h * 0.34 + flameLen * 0.45, tipX, tipY);
      ctx.quadraticCurveTo(fx - side * w * 0.02, h * 0.34 + flameLen * 0.4,
        fx + w * 0.085, h * 0.3);
      ctx.closePath();
      ctx.fill();
      // white-hot core
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.028, h * 0.32);
      ctx.lineTo(fx + w * 0.028, h * 0.32);
      ctx.lineTo(side * w * 0.3, h * 0.34 + flameLen * 0.42);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Drift sparks streaming off the rear wheels, coloured by charge tier.
  if (opts.drift) {
    const tier = (opts.driftCharge ?? 0) >= 1.35 ? 2 : (opts.driftCharge ?? 0) >= 0.5 ? 1 : 0;
    const sparkColors = ['#37c8e8', '#ffb02e', '#ff2e88'];
    ctx.strokeStyle = sparkColors[tier];
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const seed = Math.sin(i * 127.1 + (opts.flicker ?? 0) * 40) * 0.5 + 0.5;
      const sx = -opts.drift * w * (0.3 + seed * 0.16);
      const sy = h * (0.36 + seed * 0.1);
      const len = w * (0.1 + seed * 0.16);
      ctx.lineWidth = Math.max(1.5, w * 0.014);
      ctx.globalAlpha = 0.55 + seed * 0.45;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - opts.drift * len, sy + len * 0.32);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // tyre smoke puff on the loaded side
    ctx.fillStyle = 'rgba(240,240,245,0.26)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(-opts.drift * w * (0.42 + i * 0.09), h * (0.42 - i * 0.02),
        w * (0.09 + i * 0.035), w * (0.045 + i * 0.018), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Driver torso, arms to the wheel, striped helmet.
  roundRect(ctx, -w * 0.17, -h * 0.42, w * 0.34, h * 0.3, w * 0.09, shade(color.startsWith('#') ? color : '#888888', -18));
  ctx.strokeStyle = shade(color.startsWith('#') ? color : '#888888', -30);
  ctx.lineWidth = w * 0.075;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.15, -h * 0.34);
    ctx.lineTo(side * w * 0.24 + steer * w * 0.05, -h * 0.18);
    ctx.stroke();
  }
  const helmetR = w * 0.155;
  const hx = steer * w * 0.04;
  const hy = -h * 0.52;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(hx, hy, helmetR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(hx - helmetR * 0.32, hy - helmetR, helmetR * 0.64, helmetR * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(hx - helmetR * 0.42, hy - helmetR * 0.45, helmetR * 0.34, helmetR * 0.2, -0.6, 0, Math.PI * 2);
  ctx.fill();
  if (opts.crown) {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    const cy = hy - helmetR * 1.05;
    ctx.moveTo(hx - helmetR * 0.8, cy + helmetR * 0.5);
    ctx.lineTo(hx - helmetR * 0.8, cy - helmetR * 0.3);
    ctx.lineTo(hx - helmetR * 0.35, cy + helmetR * 0.1);
    ctx.lineTo(hx, cy - helmetR * 0.55);
    ctx.lineTo(hx + helmetR * 0.35, cy + helmetR * 0.1);
    ctx.lineTo(hx + helmetR * 0.8, cy - helmetR * 0.3);
    ctx.lineTo(hx + helmetR * 0.8, cy + helmetR * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  // Spoiler on struts, above everything.
  ctx.fillStyle = '#14161f';
  ctx.fillRect(-w * 0.3, -h * 0.34, w * 0.05, h * 0.22);
  ctx.fillRect(w * 0.25, -h * 0.34, w * 0.05, h * 0.22);
  roundRect(ctx, -w * 0.46, -h * 0.44, w * 0.92, h * 0.11, w * 0.03, shade(color.startsWith('#') ? color : '#888888', -52));
  ctx.fillStyle = accent;
  ctx.fillRect(-w * 0.46, -h * 0.44, w * 0.92, h * 0.035);

  if (opts.shield) {
    ctx.strokeStyle = 'rgba(55,200,232,0.85)';
    ctx.lineWidth = Math.max(2, w * 0.016);
    ctx.fillStyle = 'rgba(55,200,232,0.13)';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.05, w * 0.58, h * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  if (opts.name && w > 46) {
    ctx.font = `800 ${Math.min(19, Math.max(11, w * 0.11))}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8,6,20,0.8)';
    const ny = groundY - h - 16 + bounce;
    ctx.strokeText(opts.name, cx, ny);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(opts.name, cx, ny);
  }
}
