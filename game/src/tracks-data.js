// The three circuits. Each one is a list of road sections
// [segments, curve, hill] that sums to SEG_COUNT, plus three lap palettes:
// the law of this game is that the track rebuilds itself every lap, so lap 2
// raises a bridge and opens a shortcut ramp, and lap 3 turns hostile
// (ash storm / blizzard / blackout rain) with sharper curves and meteors.

export const TRACKS = [
  {
    id: 'emberfall',
    name: 'EMBERFALL CIRCUIT',
    tagline: 'A volcano that cannot sit still',
    seed: 20261222,
    scenery: 'volcano',
    bridge: [118, 158],
    shortcut: [168, 186], // ramp opens just past the bridge exit
    sections: [
      [26, 0, 0], [30, 1.6, 12], [24, -2.4, -8], [34, 0, 26], [28, 3.2, -14],
      [30, -1.2, 0], [26, 0, 18], [32, -3.6, -20], [28, 2.2, 6], [30, 0, -12],
      [32, 1.0, 0],
    ],
    morphs: [
      { banner: 'LAP 1 — DUSK OVER EMBERFALL', sub: 'Learn the circuit. It will not stay learned.' },
      { banner: 'LAP 2 — THE TRACK REBUILDS: BRIDGE RISES', sub: 'Lava below. Shortcut ramp open on the east climb.' },
      { banner: 'LAP 3 — ASH STORM: METEORS FALLING', sub: 'Night. Neon. Sharper corners. Hold on.' },
    ],
    palettes: [
      {
        skyTop: '#2a1a5e', skyMid: '#b83a5e', skyBot: '#ff9a3c', sun: '#ffd23e',
        far: '#4a2358', near: '#2e1838', groundA: '#5e2a3a', groundB: '#532636',
        road: '#4b4258', roadAlt: '#463d52', rumbleA: '#f4f0e6', rumbleB: '#d93a3a',
        lane: '#ffe9b0', fog: '#c85a4a', accent: '#ff7a2a', hazard: 'lava',
      },
      {
        skyTop: '#1c0f4a', skyMid: '#6b2a8e', skyBot: '#ff6a4a', sun: '#ffb02e',
        far: '#38184e', near: '#22102e', groundA: '#7a1e12', groundB: '#8e2408',
        road: '#3c3450', roadAlt: '#372f48', rumbleA: '#ffd23e', rumbleB: '#22242e',
        lane: '#fff3c9', fog: '#8e3a5e', accent: '#ffb02e', hazard: 'lava',
      },
      {
        skyTop: '#05060f', skyMid: '#141a38', skyBot: '#3a1e4e', sun: '#eafcff',
        far: '#10142a', near: '#0a0d1c', groundA: '#1c1426', groundB: '#170f20',
        road: '#2a2f45', roadAlt: '#262b3f', rumbleA: '#22ffe0', rumbleB: '#ff2e88',
        lane: '#b8fff2', fog: '#232040', accent: '#22ffe0', hazard: 'lava',
      },
    ],
  },
  {
    id: 'frostbite',
    name: 'FROSTBITE GLACIER',
    tagline: 'Ice that rearranges itself overnight',
    seed: 11235813,
    scenery: 'glacier',
    bridge: [96, 140],
    shortcut: [228, 246],
    sections: [
      [30, 0, 6], [26, -2.0, 16], [32, 2.8, -10], [24, 0, 30], [30, -3.4, -18],
      [28, 1.4, 0], [26, 0, -14], [34, 3.8, 10], [28, -1.6, 22], [30, 0, -8],
      [32, -0.8, 0],
    ],
    morphs: [
      { banner: 'LAP 1 — FIRST LIGHT ON THE GLACIER', sub: 'Wide ice, honest corners. For now.' },
      { banner: 'LAP 2 — THE TRACK REBUILDS: ICE BRIDGE', sub: 'A frozen river below. Shortcut ramp open.' },
      { banner: 'LAP 3 — BLIZZARD: AURORA BLACKOUT', sub: 'Ice meteors, neon markers, knife-edge turns.' },
    ],
    palettes: [
      {
        skyTop: '#7ab8e8', skyMid: '#c9e8f7', skyBot: '#ffe3ec', sun: '#fff6d8',
        far: '#8fb8d8', near: '#5e8ab0', groundA: '#e8f4fb', groundB: '#dceef8',
        road: '#7d94a8', roadAlt: '#748aa0', rumbleA: '#ffffff', rumbleB: '#37a8d8',
        lane: '#ffffff', fog: '#d8ecf7', accent: '#37c8e8', hazard: 'water',
      },
      {
        skyTop: '#3a5a9e', skyMid: '#8e7ac8', skyBot: '#ffb8d8', sun: '#ffe9f2',
        far: '#4a5a8e', near: '#2e3c63', groundA: '#b8d4ea', groundB: '#a9c8e2',
        road: '#5e7290', roadAlt: '#566a86', rumbleA: '#eafcff', rumbleB: '#b04dff',
        lane: '#eafcff', fog: '#9aa8d8', accent: '#b04dff', hazard: 'water',
      },
      {
        skyTop: '#040a1e', skyMid: '#0a2a3e', skyBot: '#123a2e', sun: '#a8ffd8',
        far: '#0c1e33', near: '#071426', groundA: '#16283e', groundB: '#122136',
        road: '#2c3e55', roadAlt: '#28384e', rumbleA: '#2ee6a8', rumbleB: '#37c8e8',
        lane: '#c9fff0', fog: '#0e2438', accent: '#2ee6a8', hazard: 'water',
      },
    ],
  },
  {
    id: 'neonharbor',
    name: 'NEON HARBOR',
    tagline: 'A dockside circuit that rebuilds at midnight',
    seed: 987654,
    scenery: 'harbor',
    bridge: [150, 192],
    shortcut: [70, 88],
    sections: [
      [28, 0, 0], [30, 2.6, 8], [26, -3.0, -6], [30, 0, 20], [26, 3.6, -16],
      [32, -1.8, 4], [26, 0, 14], [30, -4.0, -12], [28, 1.8, 0], [32, 0, -10],
      [32, 0.6, 0],
    ],
    morphs: [
      { banner: 'LAP 1 — SUNSET OVER THE HARBOR', sub: 'Cranes, containers, wide dock roads.' },
      { banner: 'LAP 2 — THE TRACK REBUILDS: PIER BRIDGE', sub: 'Over open water. Shortcut ramp open by the cranes.' },
      { banner: 'LAP 3 — BLACKOUT RAIN: NEON STORM', sub: 'The city lights fail. The track does not.' },
    ],
    palettes: [
      {
        skyTop: '#1e2a6e', skyMid: '#8e3a7a', skyBot: '#ff8a5e', sun: '#ffe14d',
        far: '#2a2a55', near: '#1a1a38', groundA: '#2e3a4a', groundB: '#293442',
        road: '#3a3f52', roadAlt: '#353a4c', rumbleA: '#f4f0e6', rumbleB: '#ff2e88',
        lane: '#ffe9b0', fog: '#7a4a6e', accent: '#ff2e88', hazard: 'water',
      },
      {
        skyTop: '#0c1440', skyMid: '#3a1e6e', skyBot: '#c83a7a', sun: '#ff7ac8',
        far: '#1a1e45', near: '#10122e', groundA: '#14304a', groundB: '#10283e',
        road: '#2e3350', roadAlt: '#2a2f48', rumbleA: '#22ffe0', rumbleB: '#22242e',
        lane: '#b8fff2', fog: '#3a2a63', accent: '#22ffe0', hazard: 'water',
      },
      {
        skyTop: '#02040c', skyMid: '#0a1026', skyBot: '#1e0f33', sun: '#b8fff2',
        far: '#0a0f22', near: '#060918', groundA: '#0e1626', groundB: '#0b1220',
        road: '#232840', roadAlt: '#20253a', rumbleA: '#ff2e88', rumbleB: '#22ffe0',
        lane: '#ffd9f2', fog: '#141a33', accent: '#ff2e88', hazard: 'water',
      },
    ],
  },
];

export const TRACK_BY_ID = Object.fromEntries(TRACKS.map((t) => [t.id, t]));
