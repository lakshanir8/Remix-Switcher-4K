#!/usr/bin/env node
/**
 * Low-end tablet pass: the surface under a 6x CPU slowdown, with meters and frames
 * running. Reports how long a tap takes to show and the cadence the page keeps.
 * Against the dev mock engine.
 */
import puppeteer from 'puppeteer-core';

const base = process.env.BASE || 'http://127.0.0.1:4173';
const engine = process.env.ENGINE || 'http://127.0.0.1:4199/v1';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
const cdp = await page.createCDPSession();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
await page.goto(`${base}/?theme=light&engine=${encodeURIComponent(engine)}&view=control`, { waitUntil: 'networkidle2' });
await page.waitForFunction("document.querySelector('.app')?.dataset.ready === 'true'", { timeout: 20000 });
await new Promise((r) => setTimeout(r, 1500));

const cadence = await page.evaluate(
  () =>
    new Promise((resolve) => {
      const times = [];
      let last = performance.now();
      let frames = 0;
      const tick = (t) => {
        times.push(t - last);
        last = t;
        frames += 1;
        if (frames < 120) requestAnimationFrame(tick);
        else {
          const sorted = times.slice(5).sort((a, b) => a - b);
          resolve({ medianMs: sorted[Math.floor(sorted.length / 2)], p95Ms: sorted[Math.floor(sorted.length * 0.95)], frames });
        }
      };
      requestAnimationFrame(tick);
    }),
);

const before = await page.$eval('.monitors .monitor:nth-child(2) .src-name', (e) => e.textContent.trim());
const t0 = Date.now();
await page.evaluate((current) => {
  const tiles = [...document.querySelectorAll('.source.scene')];
  const target = tiles.find((t) => t.querySelector('.name')?.textContent.trim() !== current);
  target?.click();
}, before);
await page.waitForFunction(
  (prev) => document.querySelector('.monitors .monitor:nth-child(2) .src-name')?.textContent.trim() !== prev,
  { timeout: 5000 },
  before,
);
const tapMs = Date.now() - t0;

console.log('6x CPU slowdown, 390x844:');
console.log(`  frame cadence: median ${cadence.medianMs.toFixed(1)} ms, p95 ${cadence.p95Ms.toFixed(1)} ms`);
console.log(`  tap to visible preview change: ${tapMs} ms`);
const ok = cadence.medianMs < 50 && tapMs < 800;
console.log(`${ok ? 'PASS' : 'FAIL'}  the surface stays responsive under a 6x slowdown`);
await browser.close();
if (!ok) process.exitCode = 1;
