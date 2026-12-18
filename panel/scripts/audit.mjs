#!/usr/bin/env node
/**
 * Measures the panel at real viewports and saves a screenshot of each.
 * Checks: horizontal overflow, text under 11px, hit regions under 44px, clipped text.
 *
 * node scripts/audit.mjs --views control,audio --widths 320,390,768,1440 --themes light,dark
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const views = arg('views', 'control').split(',');
const widths = arg('widths', '320,390,768,1440').split(',').map(Number);
const themes = arg('themes', 'light,dark').split(',');
const base = arg('base', 'http://127.0.0.1:4173');
const engine = arg('engine', 'http://127.0.0.1:4199/v1');
const outDir = arg('out', '/downloads/remux-panel');
const heights = { 320: 780, 390: 844, 768: 1024, 1440: 900 };

mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-device-scale-factor=1'],
});

const results = [];
for (const view of views) {
  for (const theme of themes) {
    for (const width of widths) {
      const height = heights[width] ?? 900;
      const page = await browser.newPage();
      await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: width < 620, hasTouch: width < 620 });
      const url = `${base}/?theme=${theme}&engine=${encodeURIComponent(engine)}&view=${view}`;
      await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
      await page.waitForFunction("document.querySelector('.app')?.dataset.ready === 'true'", { timeout: 15000 });
      await new Promise((r) => setTimeout(r, 700));

      const m = await page.evaluate(() => {
        const isVisible = (el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.01;
        };
        const label = (el) => {
          const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48);
          return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').filter(Boolean).join('.') : ''}${t ? ` "${t}"` : ''}`;
        };

        const smallText = [];
        const clipped = [];
        const all = document.querySelectorAll('body *');
        for (const el of all) {
          if (!isVisible(el)) continue;
          const cs = getComputedStyle(el);
          if (el.classList.contains('sr') || el.closest('.sr')) continue;
          const hasOwnText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
          if (hasOwnText) {
            const fs = parseFloat(cs.fontSize);
            if (fs < 11) smallText.push({ el: label(el), size: +fs.toFixed(2) });
          }
          if (hasOwnText && el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') {
            clipped.push({ el: label(el), scroll: el.scrollWidth, client: el.clientWidth });
          }
        }

        const controls = [...document.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [role="slider"], [role="tab"], [role="switch"]')]
          .filter(isVisible)
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { el: label(el), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
          });
        const smallTargets = controls.filter((c) => c.w < 44 || c.h < 44);

        const fonts = [];
        for (const el of document.querySelectorAll('body *')) {
          if (!isVisible(el)) continue;
          const hasOwnText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
          if (hasOwnText) fonts.push(parseFloat(getComputedStyle(el).fontSize));
        }
        const de = document.documentElement;
        return {
          minFont: fonts.length ? +Math.min(...fonts).toFixed(2) : null,
          minTargetW: controls.length ? +Math.min(...controls.map((c) => c.w)).toFixed(1) : null,
          minTargetH: controls.length ? +Math.min(...controls.map((c) => c.h)).toFixed(1) : null,
          overflowX: de.scrollWidth - de.clientWidth,
          bodyOverflowX: document.body.scrollWidth - document.body.clientWidth,
          pageHeight: de.scrollHeight,
          controlCount: controls.length,
          smallText,
          smallTargets,
          clipped,
        };
      });

      const file = `${outDir}/${view}-${width}-${theme}.png`;
      await page.screenshot({ path: file, fullPage: true });
      results.push({ view, width, height, theme, file, ...m });
      console.log(
        `${view.padEnd(9)} ${String(width).padStart(4)} ${theme.padEnd(5)} overflow ${String(m.overflowX).padStart(3)}  ` +
          `font ${String(m.minFont).padStart(5)}  target ${String(m.minTargetW).padStart(6)}x${String(m.minTargetH).padStart(5)}  ` +
          `smallText ${String(m.smallText.length).padStart(2)}  smallTargets ${String(m.smallTargets.length).padStart(2)}  ` +
          `clipped ${String(m.clipped.length).padStart(2)}  controls ${m.controlCount}  page ${m.pageHeight}px`,
      );
      await page.close();
    }
  }
}

await browser.close();
const report = arg('report', '/tmp/audit.json');
const merge = args.includes('--merge') && existsSync(report);
const body = merge ? [...JSON.parse(readFileSync(report, 'utf8')), ...results] : results;
writeFileSync(report, JSON.stringify(body, null, 2));
console.log(`\nreport: ${report}`);
