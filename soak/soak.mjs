// Remux UltraHD soak and fault test.
// Runs the built renderer in headless Chrome against the mock OBS, drives a repeating workload, samples
// renderer heap and process memory every 60 s, saves a project every 10 minutes, then injects faults.
//
//   SOAK_MINUTES=240 node soak/soak.mjs        (default 240)
//   FAULTS=1 node soak/soak.mjs                run the fault block at the end (default on)
//   CHROME=/path/to/chrome node soak/soak.mjs  override the browser
//
// Writes soak-samples.csv and soak-summary.json next to the working directory, and prints a checkpoint table.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { spawn, execSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const DIST = path.join(root, 'out', 'renderer');
const MINUTES = Number(process.env.SOAK_MINUTES || 240);
const RUN_FAULTS = process.env.FAULTS !== '0';
const CSV = path.join(process.cwd(), 'soak-samples.csv');
const SUMMARY = path.join(process.cwd(), 'soak-summary.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (m) => console.log(`[${new Date().toISOString()}] ${m}`);

// ---------- static server for the built renderer ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webm': 'video/webm', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  const f = path.join(DIST, u === '/' ? 'index.html' : u);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

// ---------- mock OBS ----------
let mock = null, mockLog = '';
function startMock(auth = false) {
  mockLog = '';
  mock = spawn(process.execPath, [path.join(here, 'mock-obs.mjs')], { env: { ...process.env, MOCK_AUTH: auth ? '1' : '0' } });
  mock.stdout.on('data', (d) => (mockLog += String(d)));
  mock.stderr.on('data', (d) => (mockLog += 'ERR ' + String(d)));
  return sleep(1200);
}
const killMock = () => { if (mock) { mock.kill('SIGKILL'); mock = null; } };
const conns = () => (mockLog.match(/^CONN /gm) || []).length;
const authFails = () => (mockLog.match(/^AUTHFAIL /gm) || []).length;

// ---------- chrome ----------
function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const cands = [
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ];
  for (const c of cands) if (fs.existsSync(c)) return c;
  throw new Error('no Chrome found; set CHROME=');
}
let chrome = null;
function startChrome(profile) {
  const args = ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9222',
    '--window-size=1600,900', '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${profile}`, 'about:blank'];
  chrome = spawn(chromePath(), args, { stdio: 'ignore' });
}

// ---------- memory ----------
function rssMB() {
  try {
    if (fs.existsSync('/proc')) {
      let total = 0, n = 0;
      for (const pid of fs.readdirSync('/proc')) {
        if (!/^\d+$/.test(pid)) continue;
        let cmd = '';
        try { cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' '); } catch { continue; }
        if (!/chrome|electron|msedge/i.test(cmd)) continue;
        try {
          const m = fs.readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s+(\d+) kB/);
          if (m) { total += +m[1]; n += 1; }
        } catch { }
      }
      return { totalMB: total / 1024, procs: n };
    }
    // Windows: sum chrome.exe working set
    const out = execSync('tasklist /FI "IMAGENAME eq chrome.exe" /FO CSV /NH', { encoding: 'utf8' });
    let total = 0, n = 0;
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/"chrome\.exe","(\d+)","[^"]*","[^"]*","([\d,]+) K"/);
      if (m) { total += Number(m[2].replace(/,/g, '')) / 1024; n += 1; }
    }
    return { totalMB: total, procs: n };
  } catch { return { totalMB: null, procs: 0 }; }
}

// ---------- CDP ----------
const getJSON = (u) => new Promise((res, rej) => http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej));
let ws, id = 0; const pend = new Map();
async function attach() {
  for (let i = 0; i < 120; i++) {
    try {
      const list = await getJSON('http://127.0.0.1:9222/json/list');
      const page = list.find((t) => t.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
        await new Promise((r) => (ws.onopen = r));
        return true;
      }
    } catch { }
    await sleep(1000);
  }
  return false;
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval failed');
  return r.result?.result?.value;
}

const KEY = (code, key) => `(()=>{const e=new KeyboardEvent('keydown',{code:${JSON.stringify(code)},key:${JSON.stringify(key)},bubbles:true,cancelable:true});window.dispatchEvent(e);document.dispatchEvent(e);return 1})()`;
const clickText = (t) => `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===${JSON.stringify(t)});if(!b)return 'miss';b.click();return 'ok'})()`;
const openAudio = `(()=>{const el=[...document.querySelectorAll('[title]')].find(e=>e.title.includes('Right-click'));if(!el)return 'miss';const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2}));return 'ok'})()`;
const setGain = (v) => `(()=>{const r=[...document.querySelectorAll('input[type=range]')].find(x=>x.max==='24');if(!r)return 'miss';const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;s.call(r,${JSON.stringify(String(v))});r.dispatchEvent(new Event('input',{bubbles:true}));return 'ok'})()`;
const pill = () => ev(`(()=>{const e=[...document.querySelectorAll('[data-topbar-tools] span')].find(x=>/OBS/.test(x.textContent));return e?e.textContent.trim():'none'})()`);

const STEPS = [
  () => ev(KEY('Digit1', '1')), () => ev(KEY('Enter', 'Enter')),
  () => ev(KEY('Digit3', '3')), () => ev(KEY('Space', ' ')),
  () => ev(KEY('Digit5', '5')), () => ev(KEY('Enter', 'Enter')),
  () => ev(clickText('Ticker')), () => ev(clickText('Logo')), () => ev(clickText('Clock')),
  () => ev(clickText('Roll Text')), () => ev(clickText('Logo')), () => ev(clickText('Roll Text')),
  () => ev(clickText('Ticker')), () => ev(openAudio), () => ev(setGain(6)),
  () => ev(clickText('MUTE')), () => ev(clickText('ON')), () => ev(clickText('AUTO')),
  () => ev(`document.body.click()`), () => ev(KEY('Digit2', '2')), () => ev(KEY('Space', ' ')),
  () => ev(KEY('Digit6', '6')), () => ev(KEY('Enter', 'Enter')),
  () => ev(clickText('M')), () => ev(clickText('F')), () => ev(clickText('S')),
];

let actions = 0, errors = 0, step = 0, reloads = 0;
const marker = 'soak-' + Date.now();
const samples = [];
let lastSample = 0;

async function sample() {
  let heap = null, nodes = null;
  try {
    const m = await send('Performance.getMetrics');
    const g = (n) => (m.result.metrics.find((x) => x.name === n) || {}).value;
    heap = g('JSHeapUsedSize');
    nodes = g('Nodes');
  } catch (e) { log('metrics failed: ' + e.message); }
  let alive = null;
  try { alive = await ev(`window.__soakMarker === ${JSON.stringify(marker)}`); } catch { alive = false; }
  if (alive === false) reloads += 1;
  const r = rssMB();
  const row = {
    t: new Date().toISOString(), minute: +((Date.now() - t0) / 60000).toFixed(1),
    heapUsedMB: heap == null ? null : +(heap / 1048576).toFixed(2), nodes,
    rssTotalMB: r.totalMB == null ? null : +r.totalMB.toFixed(1), procs: r.procs,
    conns: conns(), actions, errors, reloads, markerAlive: alive,
  };
  samples.push(row);
  fs.appendFileSync(CSV, Object.values(row).join(',') + '\n');
  lastSample = Date.now();
  return row;
}

const t0 = Date.now();
(async () => {
  fs.writeFileSync(CSV, 'iso,minute,heapUsedMB,nodes,rssTotalMB,procs,wsConns,actions,errors,reloads,markerAlive\n');
  server.listen(8099);
  await startMock(false);
  startChrome(path.join(process.cwd(), '.chrome-soak'));
  if (!(await attach())) { log('FATAL: no CDP target'); process.exit(1); }
  await send('Page.enable'); await send('Runtime.enable');
  await send('Performance.enable').catch(() => { });
  await send('Page.navigate', { url: 'http://127.0.0.1:8099/?ws=ws://127.0.0.1:4455' });
  await sleep(3500);
  await ev(`document.querySelector('.lbtns .bev')?.click()`).catch(() => { });
  for (let i = 0; i < 60; i++) {
    if (await ev(`!!([...document.querySelectorAll('button.bev')].find(b=>/PROCEED|OPEN ANYWAY|SKIP/.test(b.textContent)))`).catch(() => false)) break;
    await sleep(500);
  }
  await ev(`[...document.querySelectorAll('button.bev')].find(b=>/PROCEED|OPEN ANYWAY|SKIP/.test(b.textContent))?.click()`).catch(() => { });
  await sleep(2500);
  const inApp = await ev(`!!document.querySelector('[data-topbar-tools]')`).catch(() => false);
  await ev(`window.__soakMarker = ${JSON.stringify(marker)}`).catch(() => { });
  log(`in app: ${inApp}, OBS: ${await pill()}, mock connections: ${conns()}`);
  if (!inApp) { log('FATAL: the app did not open'); process.exit(1); }
  await sample();

  const END = t0 + MINUTES * 60000;
  const marks = [60, 120, 180, 240].filter((m) => m <= MINUTES);
  while (Date.now() < END) {
    try { await STEPS[step % STEPS.length](); actions += 1; } catch (e) { errors += 1; if (errors < 15) log('workload error: ' + e.message); }
    step += 1;
    if ((Date.now() - t0) % (10 * 60000) < 9000 && Date.now() - lastSample > 9 * 60000) {
      try { await ev(clickText('Project')); await sleep(400); await ev(clickText('Save to file')); await sleep(600); await ev(clickText('Close')); log('project saved'); }
      catch (e) { log('project save failed: ' + e.message); }
    }
    if (Date.now() - lastSample >= 60000) {
      const row = await sample();
      const done = (Date.now() - t0) / 60000;
      if (marks.some((m) => done >= m && done < m + 1.2)) log(`CHECKPOINT ${Math.round(done)} min: heap ${row.heapUsedMB} MB, nodes ${row.nodes}, RSS ${row.rssTotalMB} MB, conns ${row.conns}, errors ${row.errors}`);
    }
    await sleep(8000);
  }
  const last = await sample();
  log(`SOAK DONE: ${((Date.now() - t0) / 60000).toFixed(1)} min, ${actions} actions, ${errors} errors, ${reloads} reloads, heap ${last.heapUsedMB} MB, RSS ${last.rssTotalMB} MB`);

  const faults = {};
  if (RUN_FAULTS) {
    // A: kill the socket mid-session
    const before = await pill();
    killMock();
    const seen = [];
    for (let i = 0; i < 8; i++) { await sleep(700); seen.push(await pill()); }
    // React needs a tick to render the dialog: click, wait, then read. Reading in the same tick gave a false negative.
    const opened = await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Project');if(!b)return false;b.click();return true})()`).catch(() => false);
    await sleep(500);
    const rendered = await ev(`document.body.innerText.includes('A project file keeps audio')`).catch(() => false);
    await ev(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Close')?.click()`).catch(() => { });
    const responsive = opened === true && rendered === true;
    faults.kill = { pillBefore: before, pillAfter: [...new Set(seen)], uiResponsive: responsive };
    log('FAULT kill: ' + JSON.stringify(faults.kill));

    // B: hold it down 30 s
    const g0 = Date.now(); let checks = 0;
    while (Date.now() - g0 < 30000) {
      const clicked = await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Blackbox');if(!b)return false;b.click();return true})()`).catch(() => false);
      await sleep(400);
      const shown = await ev(`document.body.innerText.includes('Incident blackbox')`).catch(() => false);
      await ev(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Close')?.click()`).catch(() => { });
      if (clicked === true && shown === true) checks += 1;
      await sleep(4000);
    }
    await sleep(700);
    await startMock(false);
    const r0 = Date.now(); let recovered = false;
    while (Date.now() - r0 < 40000) { if ((await pill()) === 'OBS connected') { recovered = true; break; } await sleep(500); }
    faults.gap30s = { heldMs: Date.now() - g0, uiChecks: checks, recovered, recoveryMs: Date.now() - r0, conns: conns() };
    log('FAULT gap: ' + JSON.stringify(faults.gap30s));

    // C: wrong password, then the right one
    killMock(); await sleep(900);
    await startMock(true);
    await sleep(1200);
    const setPw = async (pw) => {
      await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Pre-Flight');b&&b.click()})()`);
      await sleep(900);
      const set = await ev(`(()=>{const i=document.querySelector('input[type=password]');if(!i)return 'no input';const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;s.call(i,${JSON.stringify(pw)});i.dispatchEvent(new Event('input',{bubbles:true}));const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Save password');if(!b)return 'no button';b.click();return 'saved'})()`).catch((e) => 'err ' + e.message);
      await sleep(1200);
      await ev(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Close')?.click()`).catch(() => { });
      return set;
    };
    const wrong = await setPw('wrongpass');
    await sleep(7000);
    const pillWrong = await pill();
    const attemptsWrong = conns();
    const right = await setPw('secret');
    const r1 = Date.now(); let ok2 = false;
    while (Date.now() - r1 < 25000) { if ((await pill()) === 'OBS connected') { ok2 = true; break; } await sleep(500); }
    faults.auth = { setWrong: wrong, pillWithWrong: pillWrong, connAttemptsWithWrong: attemptsWrong, authFails: authFails(), setRight: right, recoveredWithRight: ok2, recoveryMs: Date.now() - r1 };
    log('FAULT auth: ' + JSON.stringify(faults.auth));
  }

  const summary = {
    ranMinutes: +((Date.now() - t0) / 60000).toFixed(1), requestedMinutes: MINUTES, actions, errors, reloads,
    first: samples[0], last: samples[samples.length - 1],
    checkpoints: marks.map((m) => { const row = samples.reduce((a, b) => (Math.abs(b.minute - m) < Math.abs(a.minute - m) ? b : a), samples[0]); return { minute: m, heapUsedMB: row.heapUsedMB, nodes: row.nodes, rssTotalMB: row.rssTotalMB, conns: row.conns }; }),
    faults,
  };
  fs.writeFileSync(SUMMARY, JSON.stringify(summary, null, 2));
  log('SUMMARY ' + JSON.stringify(summary.checkpoints));
  killMock(); chrome?.kill(); server.close();
  process.exit(0);
})();
