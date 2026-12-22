// The 12 items. Weights are per finishing position band: the further back
// you are, the stronger the roll. `power` is only used by tests/README to
// prove that comeback items really do favour the back of the field.

export const ITEMS = [
  {
    id: 'ember-boost', name: 'EMBER BOOST', icon: '▲', color: '#ff7a2a', power: 3,
    blurb: 'A short volcano kick of speed.',
    weights: { front: 30, mid: 24, back: 10 },
  },
  {
    id: 'triple-boost', name: 'TRIPLE BOOST', icon: '▲▲▲', color: '#ffb02e', power: 5,
    blurb: 'Three boost charges, fire them when you like.',
    weights: { front: 4, mid: 14, back: 18 },
  },
  {
    id: 'ash-cloud', name: 'ASH CLOUD', icon: '☁', color: '#9aa3b2', power: 4,
    blurb: 'Blinds every kart ahead of you with volcanic ash.',
    weights: { front: 6, mid: 14, back: 12 },
  },
  {
    id: 'oil-slick', name: 'OIL SLICK', icon: '●', color: '#22242e', power: 3,
    blurb: 'Dropped behind you. Whoever touches it spins.',
    weights: { front: 24, mid: 12, back: 4 },
  },
  {
    id: 'shield', name: 'OBSIDIAN SHIELD', icon: '◆', color: '#37c8e8', power: 3,
    blurb: 'Blocks one hit, trap or lightning strike.',
    weights: { front: 22, mid: 16, back: 8 },
  },
  {
    id: 'magnet', name: 'MAGNET CORE', icon: '🧲', color: '#ff3860', power: 4,
    blurb: 'Pulls item boxes in and supercharges your slipstream.',
    weights: { front: 8, mid: 14, back: 10 },
  },
  {
    id: 'storm-call', name: 'STORM CALL', icon: '⚡', color: '#ffe14d', power: 8,
    blurb: 'Lightning strikes the race leader. No mercy.',
    weights: { front: 0, mid: 5, back: 14 },
  },
  {
    id: 'rocket-kart', name: 'ROCKET KART', icon: '🚀', color: '#ff2e88', power: 9,
    blurb: 'Auto-steers at rocket speed, untouchable.',
    weights: { front: 0, mid: 3, back: 12 },
  },
  {
    id: 'swap-gate', name: 'SWAP GATE', icon: '⇄', color: '#b04dff', power: 7,
    blurb: 'Swap places with the kart directly ahead, if close.',
    weights: { front: 2, mid: 10, back: 12 },
  },
  {
    id: 'peel-trap', name: 'PEEL TRAP', icon: '🍌', color: '#ffe14d', power: 3,
    blurb: 'A slippery peel left on the racing line.',
    weights: { front: 20, mid: 12, back: 5 },
  },
  {
    id: 'comet-crown', name: 'COMET CROWN', icon: '♛', color: '#ffd23e', power: 8,
    blurb: 'Invincible, faster, and glowing. Ram everyone.',
    weights: { front: 0, mid: 4, back: 11 },
  },
  {
    id: 'phoenix-heart', name: 'PHOENIX HEART', icon: '♥', color: '#ff5a6e', power: 4,
    blurb: 'Clears spin and ash, grants a shield and a boost.',
    weights: { front: 10, mid: 12, back: 10 },
  },
];

export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export function bandForPosition(position) {
  if (position <= 2) return 'front';
  if (position <= 5) return 'mid';
  return 'back';
}

// Roll one item for a racer currently in `position` (1..8).
export function rollItem(rng, position) {
  const band = bandForPosition(position);
  const entries = ITEMS
    .filter((i) => i.weights[band] > 0)
    .map((i) => ({ item: i, weight: i.weights[band] }));
  return rng.weighted(entries).item;
}
