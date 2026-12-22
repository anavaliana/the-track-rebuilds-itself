# THE TRACK REBUILDS ITSELF

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/anavaliana/the-track-rebuilds-itself/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/anavaliana/the-track-rebuilds-itself/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**THE TRACK REBUILDS ITSELF: every lap, the circuit you learned is gone —
8 karts, 3 morphing laps, 12 items, cross the finish first.**

A pseudo-3D kart racer with one law: *the track rebuilds itself every lap.*
Lap 1 is dusk over a volcano, wide and honest. Cross the line and the
circuit rebuilds — a bridge rises over the lava and a shortcut ramp opens.
Lap 3 rebuilds again into night: ash storm, falling meteors, neon rumble
strips and corners a third sharper than the ones you memorised. A banner
announces every rebuild, because the track is fair about being unfair.

## How to play

Open `game/index.html` in desktop Chrome (or `node serve.ts`, then
http://localhost:8080). No build step, no network, no downloads.

| Input | Action |
|---|---|
| ↑ ↓ ← → / WASD | Accelerate, brake, steer |
| SPACE or SHIFT (hold, then release) | Drift — release to cash the charge as a boost (two tiers) |
| E or CTRL | Use item |
| Mouse (hold + move) | Drive: hold to accelerate, mouse position steers; right-click uses item |
| Mouse (click) | Menu cards, mode/circuit/kart/difficulty picks, buttons |
| P / M / R ×2 / Esc | Pause / mute / restart race / back to menu |
| Enter | Start race / next race |

Pick one of **4 modes** in the menu — **Single Race**, **Cup** (3 races),
**Time Trial** (solo against your saved best-lap ghost, with a live
±seconds delta), or **Daily Challenge** (circuit, difficulty and weather
seeded from the calendar date, the same for everyone that day) — then a
circuit, kart and difficulty, and start. The **★ Achievements** button
opens the panel of **12 achievements**; unlocks and time-trial ghosts are
saved on your device.

Don't touch the throttle during the countdown: jumping the lights stalls
your engine. Sit in a rival's wake to build slipstream. Off-road is slow
and dusty. The bridge has rails; the lava does not forgive.

## What's in it (counted)

- **3 circuits**, each morphing across **3 laps** (9 distinct lap variants):
  Emberfall Circuit (volcano), Frostbite Glacier (aurora blizzard),
  Neon Harbor (blackout rain). Lap 2 raises a bridge + shortcut ramp;
  lap 3 adds meteors/ice/rain, night palettes and sharper curves.
- **8 karts per race**: you plus 7 named rivals (Vesk, Mira, Orlo, Sable,
  Pip, Juno, Karg), each with their own colour, skill, aggression and
  racing line, gentle rubber-banding, item use and trap dodging.
- **4 player karts** with real stat trade-offs (speed / acceleration /
  grip): Ember Dart, Glacier Wedge, Harbor Rocket, Boulder Brute.
- **12 items** from floating `?` boxes, rolled on a position-weighted
  table — the further back you are, the stronger the item (the leader can
  never roll Storm Call): Ember Boost, Triple Boost, Ash Cloud, Oil Slick,
  Obsidian Shield, Magnet Core, Storm Call, Rocket Kart, Swap Gate,
  Peel Trap, Comet Crown, Phoenix Heart. A roulette animates every roll.
- **4 modes**: Single Race; Cup (3 races, one per circuit, with a
  15-12-10-8-6-4-2-1 points table and a champion); Time Trial (solo, no
  items — your best lap is recorded and replayed as a translucent ghost
  kart with a live delta readout); Daily Challenge (the date seeds the
  circuit, difficulty, weather and race, identical for everyone that day).
- **12 achievements** (First Win, Podium Finish, Drift King, Storm
  Survivor, Cup Champion, Photo Finish, Item Master, Comeback Kid, Ghost
  Buster, Daily Driver, Meteor Dodger, Speed Demon) with unlock toasts,
  saved on-device.
- **4 weathers with real physics** in the Daily Challenge — Clear (full
  grip), Rain (grip 0.82, corners push 1.16×), Ash Gusts (crosswind,
  corners push 1.34×), Heatwave (top speed 1.03×, grip 0.94) — rain is
  drawn on screen, not just a number.
- **3 difficulties**: Rookie / Pro / Legend.
- Full race furniture: start grid with 3-2-1-GO and false starts, live
  position 1-8, big lap counter, speedometer, race clock + best lap,
  minimap with live kart dots, standings ticker, drift meter, confetti
  finish and a results panel.
- Procedural WebAudio sound (engine pitch follows speed; countdown,
  pickup, boost, crash, lightning, fanfare) — no audio files.
- Everything drawn in code on one 1280×800 canvas; no images, no fonts,
  no libraries, zero network requests.

## Verify it yourself

```sh
node tools/test-logic.mjs    # 88 checks: headless races, items, morphs, ghost, daily, achievements
node tools/test-content.mjs  # 66 checks: offline, file discipline, screenshot spec
node tools/render-shots.mjs  # re-render screenshots/ in headless Chromium
node tools/playtest.mjs      # 56 checks: real keyboard/mouse playtest over CDP
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

88 logic checks + 66 content checks + 56 playtest checks. The logic tests
drive a full race with the AI controller in the player seat and assert the
finish, the lap-2/lap-3 rebuild events, that all three lap variants of
every circuit really differ, that item power favours the back of the
field, that cup points sum correctly, and that the ghost delta, daily
seed, weather physics and achievement unlocks behave.

## Layout

- `game/` — the static game (`index.html` + 25 single-purpose ES modules
  in `game/src/`, 4,071 lines of source, simulation fully separated from
  rendering so Node can test it headlessly).
- `main.ts` — make.fun entry program; copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
  (kit copy, unchanged).
- `screenshots/` — 4 real renders of the game (cover = start grid under
  the headline; then bridge, storm, finish), staged via `?shot=` states in
  `game/src/shots.js`.
- `tools/` — tests, screenshot renderer, CDP playtest.
- `serve.ts` — tiny local static server.

MIT licensed. Built for the make.fun kart racer bounty, December 2026.
