import { app, BrowserWindow, screen, ipcMain } from 'electron';
import { join } from 'path';
import { writeFileSync, statfsSync, statSync, existsSync } from 'fs';
import { registerObs } from './obs-manager';
import { registerHardware, registerFitCleanup } from './hardware';
import { registerSecrets } from './secrets';

// Second-screen output: open the Preview or Program monitor full screen on another display.
function registerScreens() {
  // Free disk space of the folder OBS records to (when OBS runs on this PC).
  ipcMain.handle('file:size', (_e, f: string) => { try { if (typeof f !== 'string' || !existsSync(f)) return { ok: false }; return { ok: true, bytes: statSync(f).size }; } catch { return { ok: false }; } });
  ipcMain.handle('disk:free', (_e, dir: string) => { try { if (typeof dir !== 'string' || !existsSync(dir)) return { ok: false }; const f = statfsSync(dir); return { ok: true, freeBytes: Number(f.bavail) * Number(f.bsize) }; } catch { return { ok: false }; } });
  ipcMain.handle('win:minimize', e => BrowserWindow.fromWebContents(e.sender)?.minimize());
  ipcMain.handle('win:close', e => BrowserWindow.fromWebContents(e.sender)?.close());
  ipcMain.handle('screen:list', () => screen.getAllDisplays().map((d, i) => ({ id: d.id, label: `Screen ${i + 1} (${d.size.width}x${d.size.height})${d.id === screen.getPrimaryDisplay().id ? ' main' : ''}`, primary: d.id === screen.getPrimaryDisplay().id })));
  ipcMain.handle('screen:detect', () => screen.getAllDisplays().map((d, i) => ({ id: d.id, n: i + 1, primary: d.id === screen.getPrimaryDisplay().id, label: d.label || '', w: d.size.width, h: d.size.height, scale: d.scaleFactor, pw: Math.round(d.size.width * d.scaleFactor), ph: Math.round(d.size.height * d.scaleFactor), hz: d.displayFrequency || 0, x: d.bounds.x, y: d.bounds.y, rotation: d.rotation, internal: !!d.internal, depth: d.colorDepth, hdr: !!(d as any).colorSpace && /hdr|2020|pq|hlg/i.test(String((d as any).colorSpace)) })));
  ipcMain.handle('screen:open', (_e, displayId: number, view: string) => {
    if (view !== 'preview' && view !== 'program') return { ok: false, error: 'bad view' };
    const d = screen.getAllDisplays().find(x => x.id === displayId); if (!d) return { ok: false, error: 'screen not found' };
    const w = new BrowserWindow({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, fullscreen: true, backgroundColor: '#000', title: 'Remix ' + view, autoHideMenuBar: true,
      webPreferences: { autoplayPolicy: 'no-user-gesture-required', contextIsolation: true, sandbox: true, preload: join(__dirname, '../preload/preload.js') } });
    w.webContents.on('before-input-event', (_ev, i) => { if (i.type === 'keyDown' && i.key === 'Escape') w.close(); });
    if (process.env.ELECTRON_RENDERER_URL) w.loadURL(process.env.ELECTRON_RENDERER_URL + '?view=' + view);
    else w.loadFile(join(__dirname, '../renderer/index.html'), { query: { view } });
    return { ok: true };
  });
}

function create() {
  const w = new BrowserWindow({
    width: +(process.env.W || 1280), height: +(process.env.H || 720), minWidth: 800, minHeight: 450,
    backgroundColor: '#3c4353', title: 'Remix Switcher', autoHideMenuBar: true,
    ...(existsSync(join(__dirname, '../../build/icon.png')) ? { icon: join(__dirname, '../../build/icon.png') } : {}),
    webPreferences: { autoplayPolicy: 'no-user-gesture-required', contextIsolation: true, sandbox: true, preload: join(__dirname, '../preload/preload.js') },
  });
  if (process.env.ELECTRON_RENDERER_URL) w.loadURL(process.env.ELECTRON_RENDERER_URL);
  else w.loadFile(join(__dirname, '../renderer/index.html'));
  // Preview / Program pop-out windows (opened from Windows menu). Same app, ?view=preview|program.
  w.webContents.setWindowOpenHandler(({ url }) => url.includes('view=') ? { action: 'allow', overrideBrowserWindowOptions: { width: 640, height: 380, minWidth: 320, minHeight: 200, backgroundColor: '#000000', autoHideMenuBar: true, title: 'Remix Switcher', webPreferences: { autoplayPolicy: 'no-user-gesture-required', contextIsolation: true, sandbox: true } } } : { action: 'deny' });
  if (process.env.DBG) { w.webContents.on('render-process-gone', (_e, d) => console.log('GONE', JSON.stringify(d))); w.webContents.on('console-message', (_e, lvl, m) => { if (lvl >= 2) console.log('CONSOLE', m.slice(0, 200)); }); w.webContents.on('did-start-navigation', (_e, u) => console.log('NAV', u.slice(0, 80))); }
  if (process.env.OPEN_MONITORS) w.webContents.on('did-finish-load', () => setTimeout(() => { w.webContents.executeJavaScript("document.querySelector('.lbtns .bev').click()").catch(() => {}); setTimeout(() => w.webContents.executeJavaScript("window.open('?view=preview','remix-preview','popup,left=10,top=740,width=640,height=380');window.open('?view=program','remix-program','popup,left=670,top=740,width=640,height=380')").catch(() => {}), 2500); }, 1000));
  // Test helper: SHOT=file.png [SCRIPT=js] takes a real screenshot of the window and quits.
  if (process.env.SHOT) w.webContents.on('did-finish-load', () => setTimeout(async () => {
    if (process.env.SCRIPT) { const v = await w.webContents.executeJavaScript(process.env.SCRIPT).catch((e: unknown) => String(e)); if (process.env.DBG) console.log('RES', v); if (process.env.RES_FILE) writeFileSync(process.env.RES_FILE, String(v)); await new Promise(r => setTimeout(r, 1500)); }
    writeFileSync(process.env.SHOT!, (await w.webContents.capturePage()).toPNG()); app.quit();
  }, +(process.env.SHOT_DELAY || 2500)));
}
if (process.env.SHOT_ALL) setTimeout(async () => { for (const [i, bw] of BrowserWindow.getAllWindows().entries()) writeFileSync(`${process.env.SHOT_ALL}-${i}.png`, (await bw.webContents.capturePage()).toPNG()); app.quit(); }, 9000);
registerObs(); registerSecrets(); registerHardware(); registerFitCleanup(); registerScreens();
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
