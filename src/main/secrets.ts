import { app, ipcMain, safeStorage } from 'electron';
import { join } from 'path'; import { readFileSync, writeFileSync, existsSync } from 'fs';
// Stream keys are secrets. They are encrypted with the OS (Windows DPAPI, macOS Keychain, Linux keyring) and kept in the app data folder.
// They are never written to the repo, logs or screenshots. If the OS cannot encrypt, nothing is stored and the renderer keeps the key in memory only.
const OK = /^stream[12]-key$/;
const file = () => join(app.getPath('userData'), 'secrets.json');
const load = (): Record<string, string> => { try { return existsSync(file()) ? JSON.parse(readFileSync(file(), 'utf8')) : {}; } catch { return {}; } };
export function registerSecrets() {
  ipcMain.handle('secret:available', () => { try { return safeStorage.isEncryptionAvailable(); } catch { return false; } });
  ipcMain.handle('secret:set', (_e, name: string, value: string) => {
    if (!OK.test(String(name)) || typeof value !== 'string' || value.length > 512) return { ok: false, reason: 'bad request' };
    try { if (!safeStorage.isEncryptionAvailable()) return { ok: false, reason: 'OS encryption not available' }; const d = load(); d[name] = safeStorage.encryptString(value).toString('base64'); writeFileSync(file(), JSON.stringify(d), { mode: 0o600 }); return { ok: true }; } catch (e: any) { return { ok: false, reason: String(e?.message || e) }; }
  });
  ipcMain.handle('secret:get', (_e, name: string) => { if (!OK.test(String(name))) return { ok: false }; try { const v = load()[name]; return v ? { ok: true, value: safeStorage.decryptString(Buffer.from(v, 'base64')) } : { ok: true, value: '' }; } catch { return { ok: false }; } });
  ipcMain.handle('secret:del', (_e, name: string) => { if (!OK.test(String(name))) return false; try { const d = load(); delete d[name]; writeFileSync(file(), JSON.stringify(d), { mode: 0o600 }); return true; } catch { return false; } });
}
