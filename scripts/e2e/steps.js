(async () => {
  const sl = ms => new Promise(r => setTimeout(r, ms));
  const out = []; const T = () => Date.now();
  const text = b => (b.getAttribute('title') || '') + '|' + b.textContent.trim();
  const btn = re => [...document.querySelectorAll('button')].find(b => re.test(b.getAttribute('title') || '') || re.test(b.textContent.trim()));
  const label = k => { const m = document.body.innerText.match(new RegExp(k + '\\s*·\\s*(?:PLAN|LIVE)\\s*\\n?\\s*([^\\n]*)')); return m ? k + ': ' + m[1].trim() : ''; };
  const step = async (name, fn) => { const t0 = T(); let ok = false, detail = ''; try { const r = await fn(); ok = r.ok; detail = r.detail || ''; } catch (e) { detail = 'error ' + e; } out.push({ name, ok, detail, t0, t1: T() }); };
  const click = async (re, wait, what) => { const b = btn(re); if (!b) return { ok: false, detail: 'button not found: ' + what }; const before = label('PROGRAM'); b.click(); await sl(wait); return { ok: true, detail: 'clicked ' + what + '; program label: "' + before + '" -> "' + label('PROGRAM') + '"' }; };
  await step('start (launcher START)', async () => {
    const s = document.querySelector('.lbtns .bev'); if (!s) return { ok: false, detail: 'no START button' }; s.click();
    for (let i = 0; i < 40; i++) { await sl(400); const ob = [...document.querySelectorAll('button')].find(b => /Open anyway/i.test(b.textContent)); if (ob) ob.click(); if (document.querySelector('[data-testid=tbar]') && i > 6) break; }
    return { ok: !!document.querySelector('[data-testid=tbar]'), detail: 'T-bar present: ' + !!document.querySelector('[data-testid=tbar]') + '; ui=' + (localStorage.getItem('remix-ui') || 'default') };
  });
  await step('read preview and program', async () => ({ ok: !!label('PROGRAM') || !!label('PREVIEW'), detail: 'preview "' + label('PREVIEW') + '", program "' + label('PROGRAM') + '"' }));
  await step('CUT', () => click(/^cut$/i, 800, 'CUT'));
  await step('AUTO', () => click(/^auto$|auto take/i, 2200, 'AUTO'));
  await step('FTB', () => click(/^ftb$|fade to black/i, 1800, 'FTB'));
  await step('T-bar drag', async () => {
    const tb = document.querySelector('[data-testid=tbar]'); if (!tb) return { ok: false, detail: 'no T-bar' };
    Element.prototype.setPointerCapture = function () {}; /* synthetic pointer ids cannot be captured; test only */ const R = tb.getBoundingClientRect(); const ev = (t, f) => tb.dispatchEvent(new PointerEvent(t, { clientX: R.left + R.width / 2, clientY: R.top + R.height * f, bubbles: true, pointerId: 1, buttons: t === 'pointerup' ? 0 : 1 }));
    ev('pointerdown', 0.05); for (const f of [0.2, 0.4, 0.6, 0.8, 1.0]) { ev('pointermove', f); await sl(250); } ev('pointerup', 1.0); await sl(1200);
    return { ok: true, detail: 'dragged to 100%; program "' + label('PROGRAM') + '"' };
  });
  await step('media player PLAY (V2/V3 only)', async () => { const b = btn(/^play$/i); if (!b) return { ok: true, detail: 'n/a: no Media Players panel in this layout', na: true }; b.click(); await sl(900); return { ok: true, detail: 'clicked PLAY' }; });
  await step('capture still and REC (V2/V3 only)', async () => {
    const tab = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'CAPTURE'); if (!tab) return { ok: true, detail: 'n/a: no CAPTURE tab in this layout', na: true };
    tab.click(); await sl(700); const g = t => document.querySelector('[data-testid=capture] button[title="' + t + '"]');
    const a = g('Capture a still from the selected input'); if (!a) return { ok: false, detail: 'capture still button missing' }; a.click(); await sl(900);
    const r = g('Start recording in OBS'); if (!r) return { ok: false, detail: 'REC button missing' }; r.click(); await sl(1800); const s = g('Stop recording'); if (!s) return { ok: false, detail: 'stop button missing' }; s.click(); await sl(1500);
    return { ok: true, detail: 'still, REC start, REC stop clicked' };
  });
  return JSON.stringify(out);
})()
