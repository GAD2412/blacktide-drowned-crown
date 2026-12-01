// Capture the game's screenshots in desktop Chrome: `node tools/shots.mjs [name ...] [--out dir]`.
// Serves game/ with the repo's serve.ts, blocks every request that is not to that local server,
// opens ?shot=<name>, waits for window.__shotReady and saves a 1280x720 JPEG.
// Prints console errors, failed or off-site requests, and the measured frame time.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outDir = outIdx >= 0 ? args.splice(outIdx, 2)[1] : join(root, 'shots-raw');
const names = args.length ? args : ['tide', 'board', 'adventure', 'boss'];
const files = { tide: '1-black-tide.jpg', board: '2-board.jpg', combat: 'combat.jpg', adventure: '3-adventure.jpg', boss: '4-crown.jpg', atlas: 'atlas.jpg', captain: 'captain.jpg', port: 'port.jpg', crown: 'crown-moon.jpg' };
mkdirSync(outDir, { recursive: true });

const port = 8123;
const server = spawn('node', [join(root, 'serve.ts'), '--port', String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 600));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  for (const name of names) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const problems = [];
    page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
    page.on('pageerror', (e) => problems.length < 3 && problems.push(`pageerror: ${e.stack}`));
    await page.route('**/*', (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== 'localhost') {
        problems.push(`blocked off-site request: ${u.href}`);
        return route.abort();
      }
      return route.continue();
    });
    page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
    await page.goto(`http://localhost:${port}/index.html?shot=${name}&seed=7`);
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    const ft = await page.evaluate(() => {
      const a = window.__frameTimes.slice(-120).sort((x, y) => x - y);
      return { median: a[Math.floor(a.length / 2)], p95: a[Math.floor(a.length * 0.95)] };
    });
    const file = join(outDir, files[name] ?? `${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 86 });
    console.log(`${name}: ${file} ${Math.round(statSync(file).size / 1024)} KiB, frame median ${ft.median?.toFixed(1)} ms p95 ${ft.p95?.toFixed(1)} ms${problems.length ? '\n  ' + problems.join('\n  ') : ''}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
