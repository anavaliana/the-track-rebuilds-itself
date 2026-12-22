// Render the four entry screenshots from the staged states in
// game/src/shots.js (?shot=cover|bridge|storm|finish), captured in headless
// Chromium over CDP at exactly 1280x800 as JPEG. Quality steps down until
// each file is under the 240 KiB safety target (cap is 256 KiB).
//
// Run: node tools/render-shots.mjs   (CHROME_BIN overrides the binary)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { homedir } from 'node:os';

const CHROME = process.env.CHROME_BIN
  ?? join(homedir(), '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell');
const SHOTS = [
  ['1-cover.jpg', 'cover'],
  ['2-bridge.jpg', 'bridge'],
  ['3-storm.jpg', 'storm'],
  ['4-finish.jpg', 'finish'],
];
const TARGET_BYTES = 245760;

const gameRoot = new URL('../game/', import.meta.url).pathname;
const shotsDir = new URL('../screenshots/', import.meta.url).pathname;
await mkdir(shotsDir, { recursive: true });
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
const base = `http://127.0.0.1:${server.address().port}/index.html`;

const chrome = spawn(CHROME, [
  '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--window-size=1280,800', '--remote-debugging-port=0',
  '--user-data-dir=/tmp/kart-racer-shots-profile', 'about:blank',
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
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
});
function cdp(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => pending.set(id, resolve));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await cdp('Page.enable');
for (const [file, shot] of SHOTS) {
  await cdp('Page.navigate', { url: `${base}?shot=${shot}` });
  await sleep(1100);
  let best = null;
  for (const quality of [88, 84, 80, 76, 72, 68, 64, 60, 56, 48]) {
    const msg = await cdp('Page.captureScreenshot', { format: 'jpeg', quality });
    const bytes = Buffer.from(msg.result.data, 'base64');
    best = { bytes, quality };
    if (bytes.length <= TARGET_BYTES) break;
  }
  await writeFile(join(shotsDir, file), best.bytes);
  console.log(`${file}  ${best.bytes.length} bytes  (jpeg q${best.quality})`
    + (best.bytes.length > TARGET_BYTES ? '  OVER 240 KiB SAFETY TARGET!' : ''));
  if (best.bytes.length > TARGET_BYTES) process.exitCode = 1;
}
ws.close();
chrome.kill();
server.close();
