import { contextBridge, ipcRenderer, webUtils } from 'electron';
// Only OBS launcher info is exposed. The page still talks to OBS over WebSocket itself.
contextBridge.exposeInMainWorld('remixObs', { ensure: () => ipcRenderer.invoke('obs:ensure'), info: () => ipcRenderer.invoke('obs:info'), restart: () => ipcRenderer.invoke('obs:restart') });
contextBridge.exposeInMainWorld('remixHw', { info: () => ipcRenderer.invoke('hw:info'), rmTest: (p: string) => ipcRenderer.invoke('hw:rm-test', p), aitumUpdate: (v: string) => ipcRenderer.invoke('hw:aitum-update', v) });
contextBridge.exposeInMainWorld('remixScreens', { list: () => ipcRenderer.invoke('screen:list'), detect: () => ipcRenderer.invoke('screen:detect'), open: (id: number, view: string) => ipcRenderer.invoke('screen:open', id, view) });
contextBridge.exposeInMainWorld('remixSecrets', { available: () => ipcRenderer.invoke('secret:available'), set: (n: string, v: string) => ipcRenderer.invoke('secret:set', n, v), get: (n: string) => ipcRenderer.invoke('secret:get', n), del: (n: string) => ipcRenderer.invoke('secret:del', n) });

contextBridge.exposeInMainWorld('remixFiles', { path: (f: File) => { try { return webUtils.getPathForFile(f); } catch { return ''; } } });
contextBridge.exposeInMainWorld('remixDisk', { free: (dir: string) => ipcRenderer.invoke('disk:free', dir), size: (f: string) => ipcRenderer.invoke('file:size', f) });
contextBridge.exposeInMainWorld('remixWin', { minimize: () => ipcRenderer.invoke('win:minimize'), close: () => ipcRenderer.invoke('win:close') });
