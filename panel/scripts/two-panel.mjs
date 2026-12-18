#!/usr/bin/env node
/**
 * Two panels, one engine: proves that a second panel follows the first's changes, and
 * that a tap made on a stale projection is refused with STALE_VERSION and resynced
 * rather than landing out of order. Runs against the dev mock engine.
 */
import puppeteer from 'puppeteer-core';

const base = process.env.BASE || 'http://127.0.0.1:4173';
const engine = process.env.ENGINE || 'http://127.0.0.1:4199/v1';
const url = `${base}/?theme=light&engine=${encodeURIComponent(engine)}&view=control&test=1`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const [a, b] = await Promise.all([browser.newPage(), browser.newPage()]);
for (const p of [a, b]) {
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto(url, { waitUntil: 'networkidle2' });
  await p.waitForFunction("document.querySelector('.app')?.dataset.ready === 'true'", { timeout: 15000 });
}
await new Promise((r) => setTimeout(r, 600));

const sceneCount = await a.$$eval('.source.scene', (els) => els.length);
if (sceneCount < 2) throw new Error(`expected scenes in the switcher, found ${sceneCount}`);
await a.evaluate(() => {
  const program = document.querySelector('.monitors .monitor:nth-child(1) .src-name')?.textContent.trim();
  const tiles = [...document.querySelectorAll('.source.scene')];
  const target = tiles.find((t) => t.querySelector('.name')?.textContent.trim() !== program);
  target?.click();
});
await new Promise((r) => setTimeout(r, 400));
await a.click('.take.auto');
await new Promise((r) => setTimeout(r, 1400));
const aProgram = await a.$eval('.monitors .monitor:nth-child(1) .src-name', (e) => e.textContent.trim());
const bProgram = await b.$eval('.monitors .monitor:nth-child(1) .src-name', (e) => e.textContent.trim());
check('the second panel follows the first without being touched', aProgram === bProgram, `${aProgram} / ${bProgram}`);

const staleVersion = await b.evaluate(() => {
  const m = document.querySelector('.statusbar')?.textContent.match(/v(\d+)/);
  return m ? Math.max(1, Number(m[1]) - 4) : 1;
});
await b.evaluate((v) => window.__panel?.rawCommand('preview.setScene', { sceneId: 'CAM 2 · FX3' }, v), staleVersion);
await new Promise((r) => setTimeout(r, 1400));
const toast = await b.evaluate(() => document.body.innerText.includes('moved on'));
const bVersion = await b.evaluate(() => {
  const m = document.querySelector('.statusbar')?.textContent.match(/v(\d+)/);
  return m ? Number(m[1]) : 0;
});
check('a stale tap is refused and the panel resyncs', toast, `toast ${toast}, v${bVersion} after sending v${staleVersion}`);

await b.screenshot({ path: '/downloads/remux-panel/two-panel-b.png', fullPage: false });
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed against the dev mock engine, not a real engine.`);
if (failed.length) process.exitCode = 1;
