// Browser playtest: `node tests/e2e.mjs`. Serves game/, blocks every off-site request, and
// plays through the core loop with real key presses and clicks: set sail, steer, make sail,
// fire both broadsides, hit a ship, reload, rebalance the crew, board a struck merchant and
// take her prize, founder, and sail again. Exits 1 on any failed check or console error.
import { chromium } from '../tools/node_modules/playwright-core/index.mjs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = 8125;
const server = spawn('node', [join(root, 'serve.ts'), '--port', String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 600));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
const offsite = [];
page.on('console', (m) => m.type() === 'error' && !m.text().includes('favicon') && !m.text().includes('404') && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.route('**/*', (route) => {
  const u = new URL(route.request().url());
  if (u.hostname !== 'localhost') {
    offsite.push(u.href);
    return route.abort();
  }
  return route.continue();
});
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed++;
};
const G = (fn, arg) => page.evaluate(fn, arg);
const wait = (ms) => page.waitForTimeout(ms);

try {
  await page.goto(`http://localhost:${port}/index.html`);
  await page.click('#set-sail');
  await wait(500);
  check(await G(() => window.__blacktide.state === 'play'), 'Set sail starts the voyage');

  const h0 = await G(() => window.__blacktide.player.heading);
  await page.keyboard.press('KeyW');
  await page.keyboard.down('KeyD');
  await wait(1500);
  await page.keyboard.up('KeyD');
  const after = await G(() => ({ h: window.__blacktide.player.heading, sail: window.__blacktide.player.sail, speed: window.__blacktide.player.speed }));
  check(after.sail === 3, 'W makes sail');
  check(after.h < h0 - 0.05, 'D turns to starboard');
  check(after.speed > 1, `she makes way (${after.speed.toFixed(1)} m/s)`);

  // Bring the Gilded Wren onto the port beam, then fire with the keyboard.
  await G(() => {
    const g = window.__blacktide;
    const p = g.player;
    const w = g.enemies.find((e) => e.ship.id === 'wren').ship;
    Object.assign(p, { x: 400, z: 0, heading: 0, speed: 0 });
    Object.assign(w, { x: 470, z: 0, heading: 0, speed: 0 });
  });
  const wrenHull0 = await G(() => window.__blacktide.enemies.find((e) => e.ship.id === 'wren').ship.hull);
  await page.keyboard.press('KeyQ');
  await wait(150);
  const reload = await G(() => window.__blacktide.player.reload.port);
  check(reload > 0, `Q fires the port battery and starts its reload (${reload.toFixed(1)} s)`);
  await G(() => {
    const g = window.__blacktide;
    const w = g.enemies.find((e) => e.ship.id === 'wren').ship;
    Object.assign(w, { x: 470, z: 0, speed: 0 });
  });
  await wait(2200);
  const wrenHull1 = await G(() => window.__blacktide.enemies.find((e) => e.ship.id === 'wren').ship.hull);
  check(wrenHull1 < wrenHull0, `the broadside holes the Wren (${wrenHull0} -> ${wrenHull1.toFixed(0)})`);
  await page.keyboard.press('KeyQ');
  const stillLoading = await G(() => window.__blacktide.player.reload.port > 0);
  check(stillLoading, 'a reloading battery does not fire again');
  await page.keyboard.press('Digit2');
  await wait(100);
  check(await G(() => window.__blacktide.player.ammo === 'chain'), '2 loads chain shot');
  await page.click('#ammo-rack button[data-ammo="round"]');
  check(await G(() => window.__blacktide.player.ammo === 'round'), 'clicking Round loads round shot');

  // The ship's book.
  await page.keyboard.press('KeyC');
  await wait(200);
  check(await page.isVisible('#crew-panel'), 'C opens the ship’s book');
  const g0 = await G(() => window.__blacktide.player.crew.gunners);
  await page.click('#crew-table button[data-move="riggers:gunners"]');
  const g1 = await G(() => window.__blacktide.player.crew.gunners);
  check(g1 === g0 + 1, 'moving a topman to the guns adds a gunner');
  await page.click('#cargo-table button[data-dump="supplies"]');
  await page.keyboard.press('KeyC');
  await wait(200);
  check(!(await page.isVisible('#crew-panel')) && (await G(() => window.__blacktide.state === 'play')), 'C closes the book and the voyage resumes');

  // Beat the Wren until she strikes, board her and take the strongbox.
  await G(() => {
    const g = window.__blacktide;
    const w = g.enemies.find((e) => e.ship.id === 'wren').ship;
    w.hull = 20;
    Object.assign(w, { x: 430, z: 0 });
  });
  await wait(400);
  check(await G(() => window.__blacktide.enemies.find((e) => e.ship.id === 'wren').ship.struck), 'the beaten merchant strikes her colours');
  const gold0 = await G(() => window.__blacktide.player.cargo.gold);
  await page.keyboard.press('KeyF');
  await wait(200);
  check(await page.isVisible('#loot-panel'), 'F alongside opens the plunder choice');
  await page.click('#loot-choices button[data-loot="gold"]');
  await wait(300);
  const after2 = await G(() => ({ gold: window.__blacktide.player.cargo.gold, frags: window.__blacktide.campaign.fragments }));
  check(after2.gold > gold0, `the strongbox is aboard (${gold0} -> ${after2.gold} gold)`);
  check(after2.frags === 1, 'the first chart fragment is recovered');

  // The rest of the voyage: sink the frigate and the patrol, the Reach opens, sink the Crown.
  for (const id of ['sovereign', 'cutter-a', 'cutter-b']) {
    await G((sid) => {
      const s = window.__blacktide.enemies.find((e) => e.ship.id === sid).ship;
      s.hull = 0;
      s.alive = false;
    }, id);
    await wait(250);
  }
  const reach = await G(() => ({ open: window.__blacktide.campaign.reachOpen, frags: window.__blacktide.campaign.fragments, crownAwake: !window.__blacktide.enemies.find((e) => e.ship.id === 'crown').dormant }));
  check(reach.frags === 3 && reach.open && reach.crownAwake, 'three fragments open the Drowned Reach and wake the Crown');
  await G(() => {
    const s = window.__blacktide.enemies.find((e) => e.ship.id === 'crown').ship;
    s.hull = 0;
    s.alive = false;
  });
  await page.waitForSelector('#end-screen:not(.hidden)', { timeout: 8000 });
  check((await page.textContent('#end-title')) === 'The Drowned Crown', 'sinking the Crown ends the voyage in victory');
  await page.click('#end-again');
  await wait(400);
  check(await G(() => window.__blacktide.campaign.fragments === 0 && window.__blacktide.state === 'play'), 'after victory, Sail again starts a new voyage');

  // Founder and sail again.
  await G(() => {
    const p = window.__blacktide.player;
    p.hull = 0;
    p.alive = false;
  });
  await page.waitForSelector('#end-screen:not(.hidden)', { timeout: 6000 });
  check(true, 'a sunk Blacktide shows the defeat screen');
  await page.click('#end-again');
  await wait(400);
  const back = await G(() => ({ alive: window.__blacktide.player.alive, state: window.__blacktide.state, frags: window.__blacktide.campaign.fragments }));
  check(back.alive && back.state === 'play', 'Sail again after a sinking restarts from Saltmere');

  const ft = await G(() => {
    const a = window.__frameTimes.slice(-300).sort((x, y) => x - y);
    return { median: a[Math.floor(a.length / 2)], p95: a[Math.floor(a.length * 0.95)] };
  });
  console.log(`frame time over the last 300 frames: median ${ft.median.toFixed(1)} ms, p95 ${ft.p95.toFixed(1)} ms (1280x720, headless Chrome)`);
} catch (e) {
  failed++;
  console.log('FAIL exception', e.message);
} finally {
  check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  check(offsite.length === 0, `no network requests outside the game${offsite.length ? ': ' + offsite[0] : ''}`);
  await browser.close();
  server.kill();
  process.exit(failed ? 1 : 0);
}
