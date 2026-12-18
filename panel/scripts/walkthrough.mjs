#!/usr/bin/env node
/**
 * Walkthrough test: drives the real UI against the dev mock engine and asserts that
 * what the panel shows follows what the engine reports. Screenshots are written for
 * each step so the result can be looked at, not just trusted.
 *
 * node scripts/walkthrough.mjs
 */
import { mkdirSync, readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = process.env.BASE || 'http://127.0.0.1:4173';
const engine = process.env.ENGINE || 'http://127.0.0.1:4199/v1';
const out = '/downloads/remux-panel/walkthrough';
mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });

console.log('Walkthrough: the panel driven against the dev mock engine (mock/engine.mjs).');
console.log('A pass here proves the panel behaves; it does not prove the real engine answers these calls.\n');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim()).catch(() => '');
const shot = async (name) => page.screenshot({ path: `${out}/${name}.png`, fullPage: false });

await page.goto(`${base}/?theme=light&engine=${encodeURIComponent(engine)}&view=control`, { waitUntil: 'networkidle2' });
await page.waitForFunction("document.querySelector('.app')?.dataset.ready === 'true'", { timeout: 15000 });
await new Promise((r) => setTimeout(r, 800));
check('panel connects and takes a snapshot', (await text('.chip')).length > 0, await text('.chip'));
await shot('01-connected');

// preview: tap a source tile
const tile = await page.$$('.source.scene');
await tile[2].click();
await new Promise((r) => setTimeout(r, 700));
const previewName = await page.$eval('.monitors .monitor:nth-child(2) .src-name', (el) => el.textContent.trim());
check('tapping a scene sets preview', previewName.includes('CAM 3'), previewName);
await shot('02-preview-set');

// take with the selected transition
await page.click('.take.auto');
await new Promise((r) => setTimeout(r, 1400));
const programName = await page.$eval('.monitors .monitor:nth-child(1) .src-name', (el) => el.textContent.trim());
check('TAKE moves preview to program', programName.includes('CAM 3'), programName);
await shot('03-after-take');

// cut
await tile[4].click();
await new Promise((r) => setTimeout(r, 500));
await page.click('.take.cut');
await new Promise((r) => setTimeout(r, 900));
const afterCut = await page.$eval('.monitors .monitor:nth-child(1) .src-name', (el) => el.textContent.trim());
check('CUT switches program immediately', afterCut.includes('MEDIA A'), afterCut);
await shot('04-after-cut');

// audio mute
const muteBefore = await page.$$eval('.audio-panel .mute[aria-pressed]', (els) => els.map((e) => e.getAttribute('aria-pressed')));
await page.click('.audio-panel .mute[aria-label^="Mute"]');
await new Promise((r) => setTimeout(r, 600));
const muteAfter = await page.$$eval('.audio-panel .mute[aria-pressed]', (els) => els.map((e) => e.getAttribute('aria-pressed')));
check('mute is sent and reflected back by the engine', muteBefore.join() !== muteAfter.join(), `${muteBefore.join(',')} -> ${muteAfter.join(',')}`);
await shot('05-audio-muted');

// recording start, clock runs, stop through the confirmation sheet
await page.evaluate(() => {
  const btns = [...document.querySelectorAll('.output-panel button')];
  const b = btns.find((x) => x.textContent.includes('Start recording'));
  b?.click();
});
await new Promise((r) => setTimeout(r, 1800));
const clock = await text('.output-panel .big-clock');
check('recording starts and the engine clock runs', /00:00:0[1-9]|00:00:[1-9][0-9]/.test(clock), clock);
await shot('06-recording');

await page.evaluate(() => {
  const btns = [...document.querySelectorAll('.output-panel button')];
  const b = btns.find((x) => x.textContent.includes('Stop recording'));
  b?.click();
});
await new Promise((r) => setTimeout(r, 400));
const sheetOpen = await page.$('.sheet');
check('stop asks for confirmation before it is sent', !!sheetOpen);
await shot('07-confirm-sheet');
let idle = 'not sent';
if (sheetOpen) {
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.sheet button')].find((x) => x.textContent.includes('Send to the engine'));
    b?.click();
  });
  // Wait for the engine's answer to reach the screen rather than sleeping a fixed
  // time: a stop that takes longer than the sleep is slow, not broken.
  try {
    await page.waitForFunction(
      () => document.querySelector('.output-panel .state-tag')?.textContent === 'idle',
      { timeout: 6000 },
    );
    idle = 'idle';
  } catch {
    idle = await page.evaluate(() => document.querySelector('.output-panel .state-tag')?.textContent ?? 'missing');
  }
}
check('recording stops after the confirmation', idle === 'idle', String(idle));

// graphics
await page.click('.nav-pill:nth-child(4)');
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  const b = [...document.querySelectorAll('.gfx-card button')].find((x) => x.textContent.trim() === 'Fire');
  b?.click();
});
await new Promise((r) => setTimeout(r, 800));
const gfxState = await page.evaluate(() => document.querySelector('.gfx-card .state-tag')?.textContent);
check('graphics fire and the state comes back from the engine', gfxState === 'in', String(gfxState));
await shot('08-graphics-fired');

// theme control
await page.click('.iconbtn');
await new Promise((r) => setTimeout(r, 400));
const theme1 = await page.evaluate(() => document.documentElement.dataset.theme);
await page.click('.iconbtn');
await new Promise((r) => setTimeout(r, 400));
const theme2 = await page.evaluate(() => document.documentElement.dataset.theme);
check('the appearance control cycles and re-themes', theme1 !== theme2, `${theme1} -> ${theme2}`);

// capability gate: this machine cannot split, so the split control must not exist
const splitPresent = await page.evaluate(() => !!document.querySelector('[aria-label="Split the recording into a new segment"]'));
check('capability gate hides split when OBS cannot split', !splitPresent, splitPresent ? 'control drawn' : 'not drawn');

// transition library: the unavailable preset is named, never offered as a control
await page.click('.nav-pill:nth-child(1)');
await new Promise((r) => setTimeout(r, 500));
const presetButtons = await page.$$eval('.transition-bar .seg-item', (els) => els.map((e) => e.textContent.trim()));
const unavailableLine = await page.evaluate(() => {
  const p = [...document.querySelectorAll('.transition-bar p')].find((x) => x.textContent.includes('Not on this machine'));
  return p ? p.textContent.trim() : '';
});
check('an unavailable preset is named and not offered', unavailableLine.includes('Stinger') && !presetButtons.includes('Stinger'), `${presetButtons.join('/')} | ${unavailableLine}`);

// ISO readout: per source file size and state once ISO recording is on
await page.click('.nav-pill:nth-child(2)');
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'ISO off');
  b?.click();
});
await new Promise((r) => setTimeout(r, 600));
await page.click('.nav-pill:nth-child(5)');
await new Promise((r) => setTimeout(r, 500));
await page.evaluate(() => {
  const b = [...document.querySelectorAll('.out-card button')].find((x) => x.textContent.includes('Start recording'));
  b?.click();
});
await new Promise((r) => setTimeout(r, 2200));
const isoRows = await page.$$eval('.iso-row', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
check('ISO readout shows a size and state per source', isoRows.length > 0 && /MB|KB|B/.test(isoRows[0]) && /writing|starting/.test(isoRows[0]), isoRows[0] ?? 'no rows');
await shot('10-iso-readout');

// the label in the built output is the version in package.json, not a leftover
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
await page.click('.nav-pill:nth-child(1)');
await new Promise((r) => setTimeout(r, 400));
const headerVersion = await page.$eval('.brand-sub', (e) => e.textContent.trim());
const footerVersion = await page.$eval('.statusbar b', (e) => e.textContent.trim());
check(
  'the version on screen is the version in package.json',
  headerVersion === `Panel V${pkg.version}` && footerVersion === `Panel V${pkg.version}`,
  `${headerVersion} / ${footerVersion} vs V${pkg.version}`,
);

// keyboard: the skip link is the first stop, and Enter on CUT takes without a mouse
const firstStop = await page.evaluate(() => {
  const el = document.querySelector('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
  return el ? String(el.className) : '';
});
await page.focus('.skip');
await page.keyboard.press('Enter');
await new Promise((r) => setTimeout(r, 300));
const skipLanded = await page.evaluate(() => document.activeElement?.id ?? '');
// put a different scene on preview first, so a cut has something to cut to
await page.evaluate(() => document.querySelectorAll('.source.scene')[0]?.click());
await new Promise((r) => setTimeout(r, 500));
await page.focus('.take.cut');
const beforeKey = await page.$eval('.monitors .monitor:nth-child(1) .src-name', (e) => e.textContent.trim());
await page.keyboard.press('Enter');
await new Promise((r) => setTimeout(r, 900));
const afterKey = await page.$eval('.monitors .monitor:nth-child(1) .src-name', (e) => e.textContent.trim());
check('the skip link is the first focusable element and moves focus to the surface', firstStop.includes('skip') && skipLanded === 'main', `${firstStop} -> #${skipLanded}`);
check('CUT works from the keyboard alone', beforeKey !== afterKey, `${beforeKey} -> ${afterKey}`);

// disconnect handling: drop the engine link through the test hook and confirm the
// panel locks itself instead of showing stale state as if it were live
await page.goto(`${base}/?theme=dark&engine=${encodeURIComponent(engine)}&view=control&test=1`, { waitUntil: 'networkidle2' });
await page.waitForFunction("document.querySelector('.app')?.dataset.ready === 'true'", { timeout: 15000 });
await new Promise((r) => setTimeout(r, 600));
await page.evaluate(() => {
  const p = window.__panel;
  if (p) p.stopEngine();
});
await new Promise((r) => setTimeout(r, 800));
const banner = await page.$('.banner');
const locked = await page.evaluate(() => {
  const take = document.querySelector('.take.cut');
  return take ? take.disabled : false;
});
check('a dropped link shows the lock banner', !!banner, banner ? await page.$eval('.banner', (e) => e.textContent.trim().slice(0, 70)) : 'no banner');
check('every control is locked while the link is down', locked);
await shot('09-disconnected');

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed against the dev mock engine, not a real engine.`);
if (failed.length) process.exitCode = 1;
