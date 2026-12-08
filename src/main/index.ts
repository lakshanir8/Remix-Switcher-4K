import { app, BrowserWindow } from 'electron';
import { join } from 'path';
import { writeFileSync } from 'fs';

function create() {
  const w = new BrowserWindow({
    width: +(process.env.W || 1280), height: +(process.env.H || 720), minWidth: 800, minHeight: 450,
    backgroundColor: '#3c4353', title: 'Remix Switcher', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, preload: join(__dirname, '../preload/preload.js') },
  });
  if (process.env.ELECTRON_RENDERER_URL) w.loadURL(process.env.ELECTRON_RENDERER_URL);
  else w.loadFile(join(__dirname, '../renderer/index.html'));
  // Test helper: SHOT=file.png [SCRIPT=js] takes a real screenshot of the window and quits.
  if (process.env.SHOT) w.webContents.on('did-finish-load', () => setTimeout(async () => {
    if (process.env.SCRIPT) { const v = await w.webContents.executeJavaScript(process.env.SCRIPT).catch((e: unknown) => String(e)); if (process.env.DBG) console.log('RES', v); await new Promise(r => setTimeout(r, 1500)); }
    writeFileSync(process.env.SHOT!, (await w.webContents.capturePage()).toPNG()); app.quit();
  }, +(process.env.SHOT_DELAY || 2500)));
}
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
