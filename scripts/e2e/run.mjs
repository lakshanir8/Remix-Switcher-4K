// E2E driver: starts the mock OBS, runs the app (installed exe in CI, dev electron locally) once per layout,
// clicks Preview/Program controls, merges Remix and mock-OBS events into one timeline.
// Env: APP_EXE (installed exe; else local electron + '.'), XVFB=1 (Linux), OUT (default e2e-out), W, H.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const OUT = process.env.OUT || 'e2e-out'; mkdirSync(OUT, { recursive: true });
const W = process.env.W || '1000', H = process.env.H || '640';
const steps = readFileSync('scripts/e2e/steps.js', 'utf8');
const events = []; const iso = t => new Date(t).toISOString().slice(11, 23);
const ev = (src, line, t = Date.now()) => events.push({ t, src, line });
const noise = /GetSourceScreenshot|GetMediaInputStatus|GetStats|GetRecordStatus|GetStreamStatus|GetVersion|GetInputVolume|GetInputMute|GetStudioMode|GetCurrentProgramScene|GetCurrentPreview|GetSceneList|GetInputList|GetSceneItemList|GetInputSettings|GetInputKindList/;
let noisy = 0;
const mock = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'mock/mock-obs.ts'], { stdio: ['ignore', 'pipe', 'pipe'] });
const onMock = d => String(d).split(/\r?\n/).filter(Boolean).forEach(l => { if (l.startsWith('REQ ') && noise.test(l)) { noisy++; return; } ev('mock-obs', l); });
mock.stdout.on('data', onMock); mock.stderr.on('data', onMock);
const sleep = ms => new Promise(r => setTimeout(r, ms));
await sleep(4000);
function launch(name, script, delay) {
  return new Promise(resolve => {
    const env = { ...process.env, DBG: '1', W, H, SHOT: join(OUT, name + '.png'), RES_FILE: join(OUT, 'res-' + name + '.txt'), SHOT_DELAY: String(delay), SCRIPT: script };
    let cmd, args;
    if (process.env.APP_EXE) { cmd = process.env.APP_EXE; args = ['--disable-gpu']; }
    else { cmd = process.env.ELECTRON || 'node_modules/electron/dist/electron'; args = ['.', '--no-sandbox', '--disable-gpu']; }
    if (process.env.XVFB) { args = ['-a', '-s', '-screen 0 1920x1080x24', cmd, ...args]; cmd = 'xvfb-run'; }
    ev('remix', 'launch ' + name);
    const p = spawn(cmd, args, { env, stdio: ['ignore', 'pipe', 'pipe'] }); let res = '';
    const on = d => String(d).split(/\r?\n/).filter(Boolean).forEach(l => { if (l.startsWith('RES ')) res = l.slice(4); else if (/CONSOLE|GONE|NAV/.test(l)) ev('remix', l.slice(0, 220)); });
    p.stdout.on('data', on); p.stderr.on('data', on);
    const kill = setTimeout(() => { ev('remix', 'TIMEOUT ' + name); p.kill(); }, 120000);
    p.on('exit', code => { clearTimeout(kill); ev('remix', 'exit ' + name + ' code ' + code); if (!res && existsSync(env.RES_FILE)) res = readFileSync(env.RES_FILE, 'utf8'); resolve(res); });
  });
}
const seedJs = ui => `new Promise(r=>{localStorage.setItem('remix-setup-done','1');localStorage.setItem('remix-ui','${ui}');localStorage.removeItem('remix-stingers');localStorage.removeItem('remix-split-v2');localStorage.removeItem('remix-split-v3');r('seeded')})`;
const real = /^REQ (SetCurrent|TriggerStudio|SetTBar|StartRecord|StopRecord|TriggerMediaInput|SetSceneItemEnabled)/;
const results = {};
for (const ui of ['v1', 'v2', 'v3']) {
  ev('remix', '=== layout ' + ui + ' ===');
  await launch('seed-' + ui, seedJs(ui), 500);
  const raw = await launch('layout-' + ui, steps, 3000);
  let list = []; try { list = JSON.parse(JSON.parse(JSON.stringify(raw)) ); } catch { try { list = JSON.parse(raw.replace(/^"|"$/g, '').replace(/\\"/g, '"')); } catch { list = []; } }
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch { list = []; } }
  for (const s of list) {
    ev('remix', `[${ui}] step "${s.name}" ${s.ok ? 'OK' : 'FAIL'}: ${s.detail}`, s.t1);
    s.mockReqs = events.filter(e => e.src === 'mock-obs' && e.t >= s.t0 && e.t <= s.t1 + 250 && real.test(e.line)).map(e => e.line.replace(/^REQ /, '').slice(0, 90));
  }
  results[ui] = list;
}
mock.kill();
events.sort((a, b) => a.t - b.t);
writeFileSync(join(OUT, 'events.log'), events.map(e => `${iso(e.t)} [${e.src}] ${e.line}`).join('\n') + `\n(${noisy} polling requests (screenshots, status reads) left out of this log)\n`);
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 1));
const needMock = /^(CUT|AUTO|FTB|T-bar|capture|media)/;
const rows = []; let fails = 0;
for (const [ui, list] of Object.entries(results)) {
  if (!list.length) { rows.push(`${ui} | NO RESULT | the layout run returned nothing`); fails++; continue; }
  for (const s of list) {
    const na = /^n\/a/.test(s.detail); const mockOk = !needMock.test(s.name) || na || s.mockReqs.length > 0; const pass = s.ok && mockOk; if (!pass) fails++;
    rows.push(`${ui} | ${s.name} | ${na ? 'N/A' : pass ? 'PASS' : 'FAIL'} | ${s.detail} | mock got: ${s.mockReqs.length ? s.mockReqs.slice(0, 4).join('; ') : 'nothing'}`);
  }
}
writeFileSync(join(OUT, 'summary.txt'), rows.join('\n') + `\nFAIL COUNT ${fails}\n`);
console.log(rows.join('\n')); console.log('FAIL COUNT', fails);
process.exit(0);
