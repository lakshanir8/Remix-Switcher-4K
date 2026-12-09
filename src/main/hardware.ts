import { app, ipcMain } from 'electron';
import os from 'os';
// Read-only: what this computer is. Nothing is sent anywhere and nothing is changed.
export function registerHardware() {
  ipcMain.handle('hw:info', async () => {
    const cpus = os.cpus(); let gpus: string[] = [];
    try { const g: any = await app.getGPUInfo('basic'); gpus = (g?.gpuDevice || []).map((d: any) => [d.deviceString, d.driverVendor].filter(Boolean).join(' ')).filter(Boolean); } catch { /* no GPU info */ }
    return { cpu: cpus[0]?.model?.trim() || 'unknown', cores: cpus.length, ramGB: Math.round(os.totalmem() / 1073741824 * 10) / 10, gpus, platform: process.platform, arch: process.arch };
  });
}
// The fit test records to a file named remix-fit-test-*. Only such files may be deleted here.
import { unlinkSync } from 'fs'; import { basename } from 'path';
export function registerFitCleanup() {
  // Update check for the bundled Aitum Vertical plugin. Sends the plugin version only (no OBS install id). Reads the version field only; partner blocks are ignored.
  ipcMain.handle('hw:aitum-update', async (_e, cur: string) => { try { if (!/^\d+\.\d+\.\d+$/.test(cur)) return { ok: false, error: 'bad version' }; const r = await fetch('https://api.aitum.tv/plugin/vertical?version=' + cur, { signal: AbortSignal.timeout(8000) }); const j: any = await r.json(); const v = String(j?.data?.version ?? ''); if (!/^\d+\.\d+\.\d+$/.test(v)) return { ok: false, error: 'no version in reply' }; const n = (x: string) => x.split('.').map(Number); const a = n(v), b = n(cur); const newer = a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; return { ok: true, latest: v, newer: newer > 0 }; } catch (e: any) { return { ok: false, error: String(e?.message || e) }; } });
  ipcMain.handle('hw:rm-test', (_e, p: string) => { try { if (typeof p === 'string' && basename(p).startsWith('remix-fit-test-')) { unlinkSync(p); return true; } } catch { /* already gone */ } return false; });
}
