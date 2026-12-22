// Real-input playtest in headless Chromium over CDP: loads the menu with
// zero console errors, clicks START, waits out the countdown, drives with
// held arrow keys, uses an item key, pauses and resumes — asserting against
// the game's own exposed state and checking the frame actually changes.
//
// Run: node tools/playtest.mjs   (CHROME_BIN overrides the binary)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { homedir } from 'node:os';

const CHROME = process.env.CHROME_BIN
  ?? join(homedir(), '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell');
const SHOT_DIR = process.env.PLAYTEST_SHOTS ?? '/tmp/kart-racer-playtest';
await mkdir(SHOT_DIR, { recursive: true });

const gameRoot = new URL('../game/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const rel = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html';
  const path = normalize(join(gameRoot, rel));
  if (!path.startsWith(gameRoot)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    res.end(await readFile(path));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const pageUrl = `http://127.0.0.1:${server.address().port}/index.html`;

const chrome = spawn(CHROME, [
  '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--window-size=1280,800', '--remote-debugging-port=0',
  `--user-data-dir=/tmp/kart-racer-playtest-${process.pid}`, 'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });
let debugPort = null;
chrome.stderr.on('data', (chunk) => {
  const match = String(chunk).match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
  if (match) debugPort = Number(match[1]);
});
for (let i = 0; i < 100 && !debugPort; i++) await new Promise((r) => setTimeout(r, 100));
if (!debugPort) throw new Error('Chromium did not announce a DevTools port');
const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const consoleErrors = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(JSON.stringify(msg.params.args));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(JSON.stringify(msg.params.exceptionDetails?.exception?.description));
  }
});
function cdp(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => pending.set(id, resolve));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function evaluate(expression) {
  const msg = await cdp('Runtime.evaluate', { expression, returnByValue: true });
  if (msg.result?.exceptionDetails) {
    throw new Error(JSON.stringify(msg.result.exceptionDetails));
  }
  return msg.result?.result?.value;
}
async function shot(name) {
  const msg = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
  const bytes = Buffer.from(msg.result.data, 'base64');
  await writeFile(join(SHOT_DIR, name), bytes);
  return bytes;
}
async function key(code, type = 'keyDown') {
  await cdp('Input.dispatchKeyEvent', {
    type, code, key: code.replace('Key', '').toLowerCase(), windowsVirtualKeyCode: 0,
  });
}
async function click(x, y) {
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

let passed = 0;
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ok  ${name}${detail ? ` — ${detail}` : ''}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`); }
}


// --- state-driven waiting: poll the game's own state, never fixed sleeps.
// A click that lands before a frame runs is retried once, then the state
// predicate decides pass/fail. This is the anti-flake contract.
async function waitFor(expression, label, timeoutMs = 9000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await evaluate(expression)) return true;
    await sleep(50);
  }
  console.log(`  ..  waitFor timed out: ${label}`);
  return false;
}
async function clickAndWait(x, y, expression, label) {
  await click(x, y);
  if (await waitFor(expression, label, 2500)) return true;
  await click(x, y); // one retry: frame may not have run yet
  return waitFor(expression, label, 4000);
}
async function press(code) {
  await key(code);
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code });
}
const G = 'window.__game';

await cdp('Page.enable');
await cdp('Runtime.enable');
await cdp('Page.navigate', { url: pageUrl });
check('menu loads', await waitFor(`${G} && ${G}.screen === 'menu'`, 'menu'));
const menuShot = await shot('menu.jpg');

// Selection cycling: every circuit/kart/difficulty, state-verified.
for (const [x, id] of [[254, 'emberfall'], [646, 'frostbite'], [1038, 'neonharbor'], [646, 'frostbite']]) {
  check(`track select ${id}`, await clickAndWait(x, 185,
    `${G}.ui.trackId === '${id}'`, `track ${id}`));
}
check('kart select glacier', await clickAndWait(502, 345,
  `${G}.ui.kartId === 'glacier'`, 'kart'));
check('difficulty select legend', await clickAndWait(552, 455,
  `${G}.ui.difficultyId === 'legend'`, 'diff'));
check('difficulty back to pro', await clickAndWait(356, 455,
  `${G}.ui.difficultyId === 'pro'`, 'diff pro'));

// Achievements panel: opens, blocks menu, closes.
check('achievements panel opens', await clickAndWait(801, 455,
  `${G}.ui.showAchievements === true`, 'ach panel'));
await shot('achievements.jpg');
check('achievements panel closes', await clickAndWait(640, 691,
  `${G}.ui.showAchievements === false`, 'ach close'));

// Keyboard-only menu: Tab to a track, Enter selects, Tab round to START.
await press('Tab');
check('keyboard focus appears', await waitFor(`${G}.ui.kbFocus === true`, 'kb focus'));
for (let i = 0; i < 20; i++) {
  if (await evaluate(`${G}.ui.focusId`) === 'track:neonharbor') break;
  await press('Tab');
  await sleep(60);
}
await press('Enter');
check('keyboard selects circuit', await waitFor(
  `${G}.ui.trackId === 'neonharbor'`, 'kb track'));
for (let i = 0; i < 20; i++) {
  if (await evaluate(`${G}.ui.focusId`) === 'start') break;
  await press('Tab');
  await sleep(60);
}
await press('Enter');
check('keyboard START begins countdown', await waitFor(
  `${G}.screen === 'race' && ${G}.race.phase === 'countdown'`, 'kb start'));
await shot('countdown.jpg');

// Pause during countdown freezes it; resume reaches racing, no false start.
await press('KeyP');
check('pause during countdown', await waitFor(`${G}.paused === true`, 'pause cd'));
const frozenT = await evaluate(`${G}.race.countdownT`);
await sleep(500);
check('countdown frozen while paused',
  Math.abs(await evaluate(`${G}.race.countdownT`) - frozenT) < 0.001);
await press('KeyP');
check('countdown reaches racing', await waitFor(
  `${G}.race.phase === 'racing'`, 'racing', 7000));
check('no false start from menu keys', await evaluate(`${G}.race.falseStart`) === false);

// Drive + triple boost: one E press burns exactly one charge.
await key('ArrowUp');
check('kart accelerates', await waitFor(`${G}.race.player.speed > 6000`, 'speed'));
await evaluate(`${G}.race.player.item = 'triple-boost'; ${G}.race.player.itemCharges = 3; true`);
await press('KeyE');
check('one E press = one triple-boost charge', await waitFor(
  `${G}.race.player.itemCharges === 2`, 'triple charge'));
await sleep(350);
check('no second charge burned by substeps',
  await evaluate(`${G}.race.player.itemCharges`) === 2);
const raceShot = await shot('racing.jpg');
check('frame changes between menu and racing',
  Buffer.compare(menuShot, raceShot) !== 0
  && Math.abs(menuShot.length - raceShot.length) > 2000,
  `${menuShot.length} vs ${raceShot.length} bytes`);

// Item key while paused must not fire on resume; mute toggles both ways.
await press('KeyP');
check('pause engages', await waitFor(`${G}.paused === true`, 'pause'));
await shot('paused.jpg');
await press('KeyE');
await press('KeyP');
await sleep(400);
check('item not fired from pause',
  await evaluate(`${G}.race.player.itemCharges`) === 2);
await press('KeyM');
check('mute on', await waitFor(`${G}.muted === true`, 'mute on'));
await press('KeyM');
check('mute off', await waitFor(`${G}.muted === false`, 'mute off'));
await cdp('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowUp', key: 'ArrowUp' });

// Restart spam: R R restarts, single R only arms, Esc clears the arm.
await press('KeyR');
check('single R only arms restart', await waitFor(
  `${G}.restartArmed === true && ${G}.screen === 'race'`, 'arm'));
await press('KeyR');
check('R R restarts to countdown', await waitFor(
  `${G}.race.phase === 'countdown' && ${G}.race.player.dist < 0`, 'restart'));
await press('KeyR');
await press('Escape');
check('Esc to menu clears restart arm', await waitFor(
  `${G}.screen === 'menu' && ${G}.restartArmed === false`, 'esc menu'));

// Mouse-only driving: click START, hold mouse to drive + steer, right-click item.
check('mouse START', await clickAndWait(1090, 485,
  `${G}.screen === 'race'`, 'mouse start'));
await evaluate(`${G}.race.countdownT = 0.61; true`);
check('mouse race racing', await waitFor(`${G}.race.phase === 'racing'`, 'mouse racing'));
const xBefore = await evaluate(`${G}.race.player.x`);
await cdp('Input.dispatchMouseEvent',
  { type: 'mousePressed', x: 640, y: 400, button: 'left', clickCount: 1 });
check('holding mouse drives', await waitFor(
  `${G}.race.player.speed > 6000`, 'mouse drive', 6000));
await cdp('Input.dispatchMouseEvent',
  { type: 'mouseMoved', x: 980, y: 400, button: 'left' });
check('mouse position steers right', await waitFor(
  `${G}.race.player.x > ${xBefore} + 0.15`, 'mouse steer', 6000));
await cdp('Input.dispatchMouseEvent',
  { type: 'mouseReleased', x: 980, y: 400, button: 'left', clickCount: 1 });
await evaluate(`${G}.race.player.item = 'ember-boost'; true`);
await cdp('Input.dispatchMouseEvent',
  { type: 'mousePressed', x: 640, y: 400, button: 'right', clickCount: 1 });
check('right-click uses item', await waitFor(
  `${G}.race.player.item === null && ${G}.race.player.boostT > 0`, 'rclick item'));
await press('Escape');
await waitFor(`${G}.screen === 'menu'`, 'menu after mouse');

// Time trial: solo, ghost recorded after lap 1, live delta on lap 2.
check('select time trial', await clickAndWait(617, 516,
  `${G}.ui.mode === 'timetrial'`, 'tt mode'));
await clickAndWait(1090, 485, `${G}.screen === 'race'`, 'tt start');
check('time trial is solo', await evaluate(`${G}.race.racers.length`) === 1);
await evaluate(`${G}.race.countdownT = 0.61; true`);
await waitFor(`${G}.race.phase === 'racing'`, 'tt racing');
await key('ArrowUp');
await waitFor(`${G}.race.player.speed > 8000`, 'tt speed');
// Fast-forward near the lap line (state poke; driving itself is real input).
await evaluate(`${G}.race.player.dist = 512000 - 42000; true`);
check('ghost recorded + delta live on lap 2', await waitFor(
  `${G}.race.player.lap === 2 && ${G}.race.ghost !== null && ${G}.race.ghostDelta !== null`,
  'ghost delta', 12000));
await shot('timetrial.jpg');
// Rewind the player's lap clock so the ghost runs ahead and must render.
await evaluate(`(() => { const r = ${G}.race; const n = r.ghost.samples.length;`
  + ` r.ghost.samples.forEach((s, i) => { s.d = (i / (n - 1)) * 512000;`
  + ` s.t = (i / (n - 1)) * 46; s.x = 0.65; }); r.ghost.lapTime = 46;`
  + ` r.player.dist = 512000 + 20000; r.player.lapStartTime = r.time - 2.0;`
  + ` return true; })()`);
check('ghost kart renders ahead of player', await waitFor(
  `${G}.race.ghostPos && ${G}.race.ghostPos.dist > ${G}.race.player.dist + 800`
  + ` && ${G}.race.ghostPos.dist < ${G}.race.player.dist + 12000`,
  'ghost ahead', 6000));
await shot('ghost-ahead.jpg');
await cdp('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowUp', key: 'ArrowUp' });
await press('Escape');
await waitFor(`${G}.screen === 'menu'`, 'menu after tt');
check('ghost best shown back in menu state',
  await evaluate(`${G}.ui.ghostBest`) !== null);

// Daily challenge: menu applies seeded circuit/difficulty, race carries weather.
check('select daily', await clickAndWait(839, 516,
  `${G}.ui.mode === 'daily' && ${G}.ui.trackId === ${G}.daily.trackId`, 'daily mode'));
await clickAndWait(1090, 485, `${G}.screen === 'race'`, 'daily start');
check('daily race carries seeded weather + banner data', await evaluate(
  `${G}.race.mode === 'daily' && ${G}.race.weather.id === ${G}.daily.weatherId`
  + ` && ${G}.race.daily.label.length > 10`));
await shot('daily.jpg');
await press('Escape');
await waitFor(`${G}.screen === 'menu'`, 'menu after daily');
// Manual circuit pick exits daily mode.
await clickAndWait(254, 185, `${G}.ui.trackId === 'emberfall'`, 'manual track');
check('manual pick exits daily', await evaluate(`${G}.ui.mode`) === 'single');

// Cup: 3 races to a champion, points never double-awarded, R on results inert.
check('select cup', await clickAndWait(395, 516,
  `${G}.ui.mode === 'cup'`, 'cup mode'));
await clickAndWait(1090, 485, `${G}.screen === 'race'`, 'cup start');
for (let raceIdx = 0; raceIdx < 3; raceIdx++) {
  await evaluate(`${G}.race.countdownT = 0.61; true`);
  await waitFor(`${G}.race.phase === 'racing'`, `cup race ${raceIdx} racing`);
  // Stage the finish: player ahead, whole field near the line.
  await evaluate(`(() => { const r = ${G}.race;`
    + ` r.racers.forEach((k, i) => { k.dist = 1536000 - 2600 - i * 700; k.speed = 11200; k.lap = 3; });`
    + ` r.player.dist = 1536000 - 1800; r.player.speed = 11500; return true; })()`);
  await key('ArrowUp');
  check(`cup race ${raceIdx + 1} reaches results`, await waitFor(
    `${G}.screen === 'results'`, `cup results ${raceIdx}`, 9000));
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowUp', key: 'ArrowUp' });
  const total = await evaluate(
    `Object.values(${G}.cup.points).reduce((a, b) => a + b, 0)`);
  check(`cup points after race ${raceIdx + 1}`, total === 58 * (raceIdx + 1),
    `sum ${total}`);
  if (raceIdx < 2) {
    if (raceIdx === 0) {
      await press('Enter'); // keyboard NEXT TRACK
      check('keyboard advances cup', await waitFor(
        `${G}.screen === 'race' && ${G}.cup.raceIndex === 1`, 'cup next kb'));
    } else {
      await clickAndWait(1070, 582,
        `${G}.screen === 'race' && ${G}.cup.raceIndex === 2`, 'cup next click');
    }
  }
}
const champion = await evaluate(
  `Object.entries(${G}.cup.points).sort((a, b) => b[1] - a[1])[0][0]`);
check('cup champion decided', typeof champion === 'string' && champion.length > 0,
  champion);
await shot('cup-results.jpg');
await press('KeyP');
await sleep(300);
check('pause key inert on results screen',
  await evaluate(`${G}.screen`) === 'results'
  && await evaluate(`${G}.paused`) === false);
const pointsBefore = await evaluate(`JSON.stringify(${G}.cup.points)`);
await press('KeyR');
await press('KeyR');
await sleep(450);
check('R R on cup results does not replay/double-award',
  await evaluate(`${G}.screen`) === 'results'
  && await evaluate(`JSON.stringify(${G}.cup.points)`) === pointsBefore);
check('achievements unlocked during playtest cup',
  await evaluate(`${G}.meta.unlocked.size`) > 0,
  await evaluate(`[...${G}.meta.unlocked].join(',')`));
// Keyboard results: arrow to MENU, Enter.
await press('ArrowRight');
await press('Enter');
check('keyboard results -> menu', await waitFor(`${G}.screen === 'menu'`, 'kb menu'));

// Small window: canvas letterboxes, keeps 16:10, stays clickable-mapped.
await cdp('Emulation.setDeviceMetricsOverride',
  { width: 480, height: 800, deviceScaleFactor: 1, mobile: false });
await sleep(350);
const rect = await evaluate(
  `(() => { const r = document.getElementById('game').getBoundingClientRect();`
  + ` return { w: r.width, h: r.height }; })()`);
check('small window letterboxes without stretch',
  rect.w <= 480 && Math.abs(rect.w / rect.h - 1.6) < 0.02,
  `${rect.w}x${rect.h}`);
await shot('small-window.jpg');
await cdp('Emulation.clearDeviceMetricsOverride');
await sleep(350);

check('zero console errors', consoleErrors.length === 0, consoleErrors.join(' | '));

console.log(`\n${passed} passed, ${failed} failed  (shots in ${SHOT_DIR})`);
ws.close();
chrome.kill();
server.close();
process.exit(failed ? 1 : 0);
