import { app, BrowserWindow, ipcMain } from 'electron';
import { join } from 'path';
import { writeFileSync } from 'fs';
import { registerObs } from './obs-manager';

function create() {
  const w = new BrowserWindow({
    width: +(process.env.W || 1280), height: +(process.env.H || 720), minWidth: 800, minHeight: 450,
    backgroundColor: '#3c4353', title: 'Remux UltraHD', autoHideMenuBar: true,
    webPreferences: { autoplayPolicy: 'no-user-gesture-required', contextIsolation: true, sandbox: true, preload: join(__dirname, '../preload/preload.js') },
  });
  if (process.env.ELECTRON_RENDERER_URL) w.loadURL(process.env.ELECTRON_RENDERER_URL);
  else w.loadFile(join(__dirname, '../renderer/index.html'));
  // Preview / Program pop-out windows (opened from Windows menu). Same app, ?view=preview|program.
  w.webContents.setWindowOpenHandler(({ url }) => url.includes('view=') ? { action: 'allow', overrideBrowserWindowOptions: { width: 640, height: 380, minWidth: 320, minHeight: 200, backgroundColor: '#000000', autoHideMenuBar: true, title: 'Remux UltraHD', webPreferences: { autoplayPolicy: 'no-user-gesture-required', contextIsolation: true, sandbox: true } } } : { action: 'deny' });
  if (process.env.DBG) { w.webContents.on('render-process-gone', (_e, d) => console.log('GONE', JSON.stringify(d))); w.webContents.on('console-message', (_e, lvl, m) => { if (lvl >= 2) console.log('CONSOLE', m.slice(0, 200)); }); w.webContents.on('did-start-navigation', (_e, u) => console.log('NAV', u.slice(0, 80))); }
  if (process.env.OPEN_MONITORS) w.webContents.on('did-finish-load', () => setTimeout(() => { w.webContents.executeJavaScript("document.querySelector('.lbtns .bev').click()").catch(() => {}); setTimeout(() => w.webContents.executeJavaScript("window.open('?view=preview','remix-preview','popup,left=10,top=740,width=640,height=380');window.open('?view=program','remix-program','popup,left=670,top=740,width=640,height=380')").catch(() => {}), 2500); }, 1000));
  // Test helper: SHOT=file.png [SCRIPT=js] takes a real screenshot of the window and quits.
  if (process.env.SHOT) w.webContents.on('did-finish-load', () => setTimeout(async () => {
    if (process.env.SCRIPT) { const v = await w.webContents.executeJavaScript(process.env.SCRIPT).catch((e: unknown) => String(e)); if (process.env.DBG) console.log('RES', v); await new Promise(r => setTimeout(r, 1500)); }
    writeFileSync(process.env.SHOT!, (await w.webContents.capturePage()).toPNG()); app.quit();
  }, +(process.env.SHOT_DELAY || 2500)));
}
if (process.env.SHOT_ALL) setTimeout(async () => { for (const [i, bw] of BrowserWindow.getAllWindows().entries()) writeFileSync(`${process.env.SHOT_ALL}-${i}.png`, (await bw.webContents.capturePage()).toPNG()); app.quit(); }, 9000);
registerObs();
// Title-bar buttons in the app's own top bar. They act on the window that sent them.
ipcMain.handle('win:minimize', (e) => { const w = BrowserWindow.fromWebContents(e.sender); w?.minimize(); });
ipcMain.handle('win:close', (e) => { const w = BrowserWindow.fromWebContents(e.sender); w?.close(); });
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
