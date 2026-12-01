// A scripted captain: `node tools/playtest.mjs [seconds]`. Starts from the title screen and plays
// with key presses only (helm A/D, sail W/S, broadsides Q/E): sails for the Gilded Wren, fights
// her with whichever side bears, and saves a frame every few seconds to shots-raw/play-*.jpg so
// ordinary play (not staged shots) can be looked at. Prints what happened.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const seconds = Number(process.argv[2] ?? 90);
mkdirSync(join(root, 'shots-raw'), { recursive: true });
const port = 8126;
const server = spawn('node', [join(root, 'serve.ts'), '--port', String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 600));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${port}/index.html`);
await page.click('#set-sail');
await page.keyboard.press('KeyW');
let held = null;
const hold = async (key) => {
  if (held === key) return;
  if (held) await page.keyboard.up(held);
  if (key) await page.keyboard.down(key);
  held = key;
};
const t0 = Date.now();
let shot = 0;
let fired = 0;
while ((Date.now() - t0) / 1000 < seconds) {
  const s = await page.evaluate(() => {
    const g = window.__blacktide;
    const p = g.player;
    const foe = g.enemies.find((e) => e.ship.alive && !e.dormant && !e.ship.struck);
    if (!foe) return { done: true };
    const f = foe.ship;
    const bearing = Math.atan2(f.x - p.x, f.z - p.z);
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    const rel = Math.atan2(Math.sin(bearing - p.heading), Math.cos(bearing - p.heading));
    return { d, rel, reload: p.reload, hull: p.hull, foe: f.name, foeHull: f.hull, state: g.state, frags: g.campaign.fragments };
  });
  if (s.done || s.state !== 'play') break;
  // close to 120 m, then hold the foe on the beam
  let want = s.rel;
  if (s.d < 150) want = s.rel > 0 ? s.rel - Math.PI / 2 : s.rel + Math.PI / 2;
  await hold(want > 0.08 ? 'KeyA' : want < -0.08 ? 'KeyD' : null);
  if (s.d < 140) {
    if (s.rel > 1.1 && s.rel < 2.0 && s.reload.port <= 0) {
      await page.keyboard.press('KeyQ');
      fired++;
    }
    if (s.rel < -1.1 && s.rel > -2.0 && s.reload.starboard <= 0) {
      await page.keyboard.press('KeyE');
      fired++;
    }
  }
  const el = (Date.now() - t0) / 1000;
  if (el > shot * 12 + 4) {
    await page.screenshot({ path: join(root, 'shots-raw', `play-${shot}.jpg`), type: 'jpeg', quality: 80 });
    console.log(`t=${el.toFixed(0)}s foe ${s.foe} ${s.d.toFixed(0)} m, foe hull ${s.foeHull.toFixed(0)}, our hull ${s.hull.toFixed(0)}, broadsides ${fired}`);
    shot++;
  }
  await page.waitForTimeout(100);
}
const end = await page.evaluate(() => ({ frags: window.__blacktide.campaign.fragments, hull: window.__blacktide.player.hull, state: window.__blacktide.state, struck: window.__blacktide.enemies.filter((e) => e.ship.struck).map((e) => e.ship.name) }));
console.log('end', JSON.stringify(end), 'errors', errors.length ? errors.slice(0, 3) : 'none');
await browser.close();
server.kill();
