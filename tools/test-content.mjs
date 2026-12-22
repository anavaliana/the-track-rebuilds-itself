// Content/discipline tests: offline guarantee, file structure, screenshot
// spec and counted content. Run: node tools/test-content.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
let passed = 0;
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ok  ${name}${detail ? ` — ${detail}` : ''}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`); }
}

const srcFiles = readdirSync(join(root, 'game/src')).filter((f) => f.endsWith('.js'));
check('18-26 single-purpose modules in game/src',
  srcFiles.length >= 18 && srcFiles.length <= 26, `${srcFiles.length} files`);
let totalLines = 0;
for (const file of srcFiles) {
  const text = readFileSync(join(root, 'game/src', file), 'utf8');
  const lines = text.split('\n').length;
  totalLines += lines;
  check(`${file} under 400 lines`, lines < 400, `${lines}`);
}
console.log(`  game/src total: ${totalLines} lines across ${srcFiles.length} files`);

const gameFiles = ['game/index.html', ...srcFiles.map((f) => `game/src/${f}`)];
for (const file of gameFiles) {
  const text = readFileSync(join(root, file), 'utf8');
  const network = /https?:\/\/|fetch\(|XMLHttpRequest|WebSocket|import\(/.test(text);
  check(`${file} makes no network request`, !network);
}

const index = readFileSync(join(root, 'game/index.html'), 'utf8');
check('index.html loads only local module', index.includes('./src/main.js'));

function jpegSize(path) {
  const buf = readFileSync(path);
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

const shots = readdirSync(join(root, 'screenshots')).filter((f) => !f.startsWith('.')).sort();
check('3-4 screenshots', shots.length >= 3 && shots.length <= 4, shots.join(', '));
for (const shot of shots) {
  const path = join(root, 'screenshots', shot);
  const bytes = statSync(path).size;
  const dims = jpegSize(path);
  check(`${shot} <= 240KiB safety target`, bytes <= 245760, `${bytes} bytes`);
  check(`${shot} dimensions 1280x800`,
    dims && dims.width === 1280 && dims.height === 800,
    dims ? `${dims.width}x${dims.height}` : 'unparsed');
}

const shotsJson = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
check('shots.json matches screenshots/',
  shotsJson.length === shots.length
  && shotsJson.every((s, i) => s.name === shots[i]));

const readme = readFileSync(join(root, 'README.md'), 'utf8');
check('README has make.fun badge for anavaliana/the-track-rebuilds-itself',
  readme.includes('anavaliana/the-track-rebuilds-itself'));
check('README states the twist title',
  readme.includes('THE TRACK REBUILDS ITSELF'));

const vendor = readFileSync(join(root, 'vendor/makefun-game.ts'), 'utf8');
check('vendor/makefun-game.ts present with buildDossier',
  vendor.includes('buildDossier') && vendor.length > 20000, `${vendor.length} chars`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
