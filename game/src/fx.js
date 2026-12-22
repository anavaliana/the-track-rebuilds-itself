// Particles, confetti and lightning bolts. Screen-space and world-space
// effects share one list; the renderer projects world ones (dist/x) and
// draws screen ones (sx/sy) directly. All purely cosmetic.

export function spawnParticles(state, opts) {
  const count = opts.count ?? 14;
  for (let i = 0; i < count; i++) {
    state.particles.push({
      kind: opts.kind ?? 'spark',
      dist: opts.dist ?? null,
      x: opts.x ?? 0,
      sx: opts.sx ?? null,
      sy: opts.sy ?? null,
      vx: (state.rng.next() - 0.5) * (opts.spread ?? 260),
      vy: -(state.rng.next() * (opts.lift ?? 220) + 40),
      size: 2 + state.rng.next() * (opts.size ?? 5),
      color: opts.colors ? state.rng.pick(opts.colors) : (opts.color ?? '#ffd23e'),
      t: 0,
      ttl: opts.ttl ?? 0.8,
      gravity: opts.gravity ?? 520,
    });
  }
}

export function spawnConfetti(state, width = 1280) {
  const colors = ['#ff5a2a', '#ffd23e', '#2ee6a8', '#37c8e8', '#ff2e88', '#b04dff'];
  for (let i = 0; i < 160; i++) {
    state.particles.push({
      kind: 'confetti',
      dist: null, x: 0,
      sx: state.rng.next() * width,
      sy: -20 - state.rng.next() * 260,
      vx: (state.rng.next() - 0.5) * 90,
      vy: 90 + state.rng.next() * 160,
      size: 4 + state.rng.next() * 6,
      color: state.rng.pick(colors),
      t: 0,
      ttl: 3.4 + state.rng.next() * 1.6,
      gravity: 60,
      spin: state.rng.next() * Math.PI * 2,
    });
  }
}

export function spawnLightning(state, target) {
  state.bolts = state.bolts ?? [];
  state.bolts.push({ dist: target.dist, x: target.x, t: 0, ttl: 0.55, seed: state.rng.next() * 1000 });
  spawnParticles(state, {
    kind: 'spark', dist: target.dist, x: target.x, count: 26,
    colors: ['#ffe14d', '#ffffff', '#37c8e8'], spread: 420, lift: 320,
  });
}

export function updateFx(state, dt) {
  for (const p of state.particles) {
    p.t += dt;
    p.vy += p.gravity * dt;
    if (p.sx != null) { p.sx += p.vx * dt; p.sy += p.vy * dt; }
    if (p.spin != null) p.spin += dt * 6;
  }
  state.particles = state.particles.filter((p) => p.t < p.ttl);
  if (state.bolts) {
    for (const b of state.bolts) b.t += dt;
    state.bolts = state.bolts.filter((b) => b.t < b.ttl);
  }
}
