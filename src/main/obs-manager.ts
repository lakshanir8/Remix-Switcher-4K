// Finds the OBS the user installed (or a portable one, or a bundled one if this build has it), seeds a Remux profile and hands the renderer its websocket password.
// Bundled layout (electron-builder extraResources -> <resources>/obs):
//   win:   obs/bin/64bit/obs64.exe   (official OBS Studio portable zip, GPL-2.0)
//   linux: obs/run-obs.sh            (wrapper around the OBS .deb contents)
import { app, ipcMain } from 'electron';
import { spawn, execFileSync, ChildProcess } from 'child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'fs';
import { join } from 'path';
import { randomBytes, createHash } from 'crypto';
import net from 'net';

const PORT = 4455;
let child: ChildProcess | undefined;
let info = { managed: false, exe: '', password: '', port: PORT, state: 'idle' as string, note: '' };

const bundledExe = () => {
  const root = join(process.resourcesPath || '', 'obs'); const env = process.env.REMIX_OBS_DIR;
  const cands = process.platform === 'win32' ? [env && join(env, 'bin/64bit/obs64.exe'), join(root, 'bin/64bit/obs64.exe')]
    : [env && join(env, 'run-obs.sh'), join(root, 'run-obs.sh')];
  return cands.find((c): c is string => !!c && existsSync(c));
};
// OBS is not bundled: the app drives an OBS the user already has. These are the normal install locations.
const systemExe = () => {
  const pf = process.env['ProgramFiles'] || 'C:/Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)';
  const local = process.env.LOCALAPPDATA || '';
  const win = [
    `${pf}/obs-studio/bin/64bit/obs64.exe`,
    `${pf86}/obs-studio/bin/64bit/obs64.exe`,
    local && `${local}/Programs/obs-studio/bin/64bit/obs64.exe`,
  ].filter(Boolean) as string[];
  if (process.platform === 'win32') return win.find(existsSync);
  return process.platform === 'linux' ? ['/usr/bin/obs', '/usr/local/bin/obs'].find(existsSync) : undefined;
};
const portOpen = (p: number) => new Promise<boolean>(res => { const s = net.connect(p, '127.0.0.1'); s.once('connect', () => { s.destroy(); res(true); }); s.once('error', () => res(false)); s.setTimeout(800, () => { s.destroy(); res(false); }); });

// OBS 28 is the first release with obs-websocket v5 built in. Anything older cannot be driven.
export const MIN_OBS = '28.0.0';
const semver = (v?: string) => (v || '').match(/(\d+)\.(\d+)\.(\d+)/)?.slice(1).map(Number);
const cmp = (a?: string, b?: string) => {
  const x = semver(a), y = semver(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};
// Version of an installed OBS, read from the binary's own version info. Never runs OBS.
function exeVersion(exe: string): string | undefined {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Item -LiteralPath '${exe.replace(/'/g, "''")}').VersionInfo.ProductVersion`], { encoding: 'utf8', timeout: 10000 }).trim();
      return semver(out) ? out : undefined;
    }
    const out = execFileSync('sh', ['-c', `'${exe.replace(/'/g, "'\\''")}' --version 2>/dev/null | head -1`], { encoding: 'utf8', timeout: 8000 });
    const m = out.match(/\d+\.\d+\.\d+/); return m ? m[0] : undefined;
  } catch { return undefined; }
}
// Version of the copy this installer ships, from the OBS-VERSION.txt written at build time.
function bundledVersion(exe: string): string | undefined {
  const root = exe.includes('run-obs.sh') ? exe.replace(/run-obs\.sh$/, '') : exe.replace(/bin[\\/]64bit[\\/]obs64\.exe$/, '');
  const f = join(root, 'OBS-VERSION.txt');
  if (!existsSync(f)) return undefined;
  try { const m = readFileSync(f, 'utf8').match(/\d+\.\d+\.\d+/); return m ? m[0] : undefined; } catch { return undefined; }
}

// What is on this machine, before anything is started or changed. The renderer shows this and asks.
export async function detectObs() {
  const bExe = bundledExe(), sExe = systemExe();
  const running = await portOpen(PORT);
  const system = { found: !!sExe, path: sExe || '', version: sExe ? exeVersion(sExe) : undefined };
  const bundled = { found: !!bExe, path: bExe || '', version: bExe ? bundledVersion(bExe) : undefined, verified: bExe ? verifyBundle(bExe).ok : false };
  const systemOk = system.found && (!system.version || cmp(system.version, MIN_OBS) >= 0);
  const systemOld = system.found && !!system.version && cmp(system.version, MIN_OBS) < 0;
  const bundledOk = bundled.found && (!bundled.version || cmp(bundled.version, MIN_OBS) >= 0);
  return {
    min: MIN_OBS, system, bundled, running, systemOk, bundledOk,
    reason: running ? 'running' : systemOk ? 'system-ok' : systemOld ? 'system-old' : bundled.found ? 'none-bundled' : 'none',
    needDecision: !running && !systemOk,
    note: systemOk ? 'OBS ' + (system.version || '') + ' is already installed and new enough. It will be used as it is.'
      : systemOld ? 'The installed OBS is ' + system.version + ', older than ' + MIN_OBS + '. It cannot be used as it is.'
      : bundled.found ? 'No OBS is installed. This build carries OBS ' + (bundled.version || 'of unknown version') + ' as files.'
      : 'No OBS found and this build carries no copy.',
  };
}
export type ObsSource = 'system' | 'bundled';

// Integrity check of the bundled OBS: compares the SHA-256 of the main binary with obs/MANIFEST.sha256 written at build time.
export function verifyBundle(exe: string): { ok: boolean; note: string } {
  const man = join(exe.includes('run-obs.sh') ? exe.replace(/run-obs\.sh$/, '') : exe.replace(/bin[\\/]64bit[\\/]obs64\.exe$/, ''), 'MANIFEST.sha256');
  if (!existsSync(man)) return { ok: false, note: 'no manifest next to bundled OBS' };
  const [want, file] = readFileSync(man, 'utf8').trim().split(/\s+/, 2); const target = join(man, '..', file);
  if (!existsSync(target)) return { ok: false, note: 'manifest file missing: ' + file };
  const got = createHash('sha256').update(readFileSync(target)).digest('hex');
  return got === want ? { ok: true, note: 'OBS binary matches manifest' } : { ok: false, note: 'OBS binary does not match manifest' };
}

function seed(cfgRoot: string, resRoot: string) {
  // Only seeds once; never overwrites an existing config.
  const marker = join(cfgRoot, 'remix-seeded.json'); mkdirSync(cfgRoot, { recursive: true });
  if (existsSync(marker)) return JSON.parse(readFileSync(marker, 'utf8')).password as string;
  const password = randomBytes(12).toString('base64url');
  const wsDir = join(cfgRoot, 'plugin_config/obs-websocket'); mkdirSync(wsDir, { recursive: true });
  writeFileSync(join(wsDir, 'config.json'), JSON.stringify({ alerts_enabled: false, auth_required: true, first_load: false, server_enabled: true, server_password: password, server_port: PORT }));
  const sc = join(cfgRoot, 'basic/scenes'), pr = join(cfgRoot, 'basic/profiles/Remix'); mkdirSync(sc, { recursive: true }); mkdirSync(pr, { recursive: true });
  const sting = join(resRoot, 'remix-stinger.webm'); const outDir = join(app.getPath('videos'), 'Remix');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(sc, 'Remix.json'), readFileSync(join(resRoot, 'Remix.template.json'), 'utf8').replace('@STINGER@', sting.replace(/\\/g, '/')));
  writeFileSync(join(pr, 'basic.ini'), `[General]\nName=Remix\n[Output]\nMode=Simple\n[SimpleOutput]\nRecQuality=Small\nRecEncoder=x264\nRecFormat2=mp4\nFilePath=${outDir.replace(/\\/g, '/')}\nVBitrate=6000\nABitrate=160\n[Video]\nBaseCX=1920\nBaseCY=1080\nOutputCX=1920\nOutputCY=1080\nFPSCommon=30\n`);
  writeFileSync(join(cfgRoot, 'global.ini'), `[General]\nFirstRun=true\nEnableAutoUpdates=false\nConfirmOnExit=false\n[Basic]\nProfile=Remix\nProfileDir=Remix\nSceneCollection=Remix\nSceneCollectionFile=Remix\n`);
  writeFileSync(marker, JSON.stringify({ password, at: new Date().toISOString() }));
  return password;
}

export async function ensureObs(opts: { source?: ObsSource } = {}) {
  if (await portOpen(PORT) && child === undefined) { info = { ...info, state: 'external', note: 'Using the OBS that is already running.' }; return info; }
  const exe = bundledExe(); const sys = systemExe();
  const plan = await detectObs();
  // Never pick silently between an installed OBS and the bundled copy: the renderer asks first.
  let use: string | undefined;
  if (opts.source === 'system') use = sys;
  else if (opts.source === 'bundled') use = exe;
  else if (plan.reason === 'system-ok') use = sys;
  else if (!plan.needDecision) use = exe || sys;
  else { info = { ...info, state: 'needs-decision', note: plan.note }; return info; }
  if (!use) { info = { ...info, state: 'missing', note: opts.source === 'system' ? 'No installed OBS was found. Install OBS 28 or newer from https://obsproject.com/download, then press Retry.' : 'This build carries no OBS copy and none is installed. Install OBS 28 or newer from https://obsproject.com/download, then press Retry.' }; return info; }
  const usingBundle = use === exe;
  if (usingBundle && exe) { const v = verifyBundle(exe); if (!v.ok && !process.env.REMIX_OBS_SKIP_VERIFY) { info = { ...info, managed: true, exe, state: 'bad-bundle', note: v.note }; return info; } }
  const resRoot = app.isPackaged ? join(process.resourcesPath, 'obs-seed') : join(app.getAppPath(), 'assets/obs');
  const cfgRoot = join(app.getPath('userData'), 'obs-config/obs-studio');
  const password = seed(cfgRoot, resRoot);
  const env = { ...process.env, XDG_CONFIG_HOME: join(app.getPath('userData'), 'obs-config') };
  const args = ['--disable-shutdown-check', '--minimize-to-tray', ...(process.platform === 'win32' ? ['--portable'] : [])];
  child = spawn(use, args, { env, cwd: join(use, '..'), stdio: 'ignore' });
  child.on('exit', c => { info.state = 'exited'; info.note = 'OBS exited with code ' + c; child = undefined; });
  info = { managed: usingBundle, exe: use, password, port: PORT, state: 'starting', note: usingBundle ? 'Started the copy that ships with Remux UltraHD.' : 'Started the OBS installed on this machine.' };
  for (let i = 0; i < 60; i++) { if (await portOpen(PORT)) { info.state = 'running'; return info; } await new Promise(r => setTimeout(r, 500)); }
  info.state = 'timeout'; info.note = 'OBS started but the websocket did not open in 30 s.'; return info;
}
export function registerObs() {
  ipcMain.handle('obs:ensure', (_e, opts?: { source?: ObsSource }) => ensureObs(opts || {}));
  ipcMain.handle('obs:detect', () => detectObs());
  ipcMain.handle('obs:info', () => info);
  ipcMain.handle('obs:restart', async () => { try { child?.kill(); } catch {} child = undefined; await new Promise(r => setTimeout(r, 1500)); return ensureObs(); });
  app.on('before-quit', () => { try { child?.kill(); } catch {} });
}
