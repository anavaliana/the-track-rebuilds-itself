// The four player karts (real stat trade-offs) and the seven named rivals.
// Every rival has a colour, a personality and a skill number the AI uses:
// skill scales top speed, aggression scales item use and blocking.

export const PLAYER_KARTS = [
  {
    id: 'ember', name: 'EMBER DART', color: '#ff5a2a', accent: '#ffd23e',
    speed: 1.00, accel: 1.00, handling: 1.00,
    blurb: 'Balanced. No weakness, no excuse.',
  },
  {
    id: 'glacier', name: 'GLACIER WEDGE', color: '#37c8e8', accent: '#eafcff',
    speed: 0.97, accel: 0.94, handling: 1.22,
    blurb: 'Carves ice. Drift charges fast.',
  },
  {
    id: 'harbor', name: 'HARBOR ROCKET', color: '#ff2e88', accent: '#22ffe0',
    speed: 1.07, accel: 0.90, handling: 0.86,
    blurb: 'Fastest hull. Vague steering.',
  },
  {
    id: 'boulder', name: 'BOULDER BRUTE', color: '#8be04e', accent: '#2c4a12',
    speed: 0.95, accel: 1.18, handling: 0.94,
    blurb: 'Launches hard, shrugs off bumps.',
  },
];

export const RIVALS = [
  { name: 'VESK', color: '#b04dff', accent: '#ffe14d', skill: 0.995, aggression: 0.9, line: -0.25 },
  { name: 'MIRA', color: '#2ee6a8', accent: '#083b2c', skill: 0.975, aggression: 0.55, line: 0.3 },
  { name: 'ORLO', color: '#ffb02e', accent: '#5c2e00', skill: 0.96, aggression: 0.75, line: 0.05 },
  { name: 'SABLE', color: '#3e4a6b', accent: '#ff3860', skill: 0.985, aggression: 1.0, line: -0.45 },
  { name: 'PIP', color: '#ffe14d', accent: '#7a4d00', skill: 0.94, aggression: 0.4, line: 0.5 },
  { name: 'JUNO', color: '#ff7ac8', accent: '#4d0a30', skill: 0.965, aggression: 0.65, line: -0.1 },
  { name: 'KARG', color: '#c73e2e', accent: '#ffd9c9', skill: 0.95, aggression: 0.85, line: 0.2 },
];
