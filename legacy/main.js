const { app, BrowserWindow } = require('electron');
const path = require('path');
function create() {
  const w = new BrowserWindow({ width: +(process.env.W||1280), height: +(process.env.H||720), backgroundColor: '#1b1f27', title: 'Remix Switcher',
    autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true } });
  w.loadFile(path.join(__dirname, 'src', 'index.html'));
  if (process.env.SHOT) w.webContents.on('did-finish-load', () => setTimeout(async () => {
    if (process.env.SCRIPT) { await w.webContents.executeJavaScript(process.env.SCRIPT).then(v=>{if(process.env.DBG)console.log('RES',v)}); await new Promise(r=>setTimeout(r,1500)); }
    const img = await w.webContents.capturePage();
    require('fs').writeFileSync(process.env.SHOT, img.toPNG()); app.quit();
  }, +(process.env.SHOT_DELAY || 2500)));
}
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
