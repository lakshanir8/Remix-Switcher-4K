import { contextBridge, ipcRenderer } from 'electron';
// Only OBS launcher info is exposed. The page still talks to OBS over WebSocket itself.
contextBridge.exposeInMainWorld('remixObs', { ensure: () => ipcRenderer.invoke('obs:ensure'), info: () => ipcRenderer.invoke('obs:info'), restart: () => ipcRenderer.invoke('obs:restart') });
contextBridge.exposeInMainWorld('remixHw', { info: () => ipcRenderer.invoke('hw:info'), rmTest: (p: string) => ipcRenderer.invoke('hw:rm-test', p), aitumUpdate: (v: string) => ipcRenderer.invoke('hw:aitum-update', v) });
contextBridge.exposeInMainWorld('remixScreens', { list: () => ipcRenderer.invoke('screen:list'), detect: () => ipcRenderer.invoke('screen:detect'), open: (id: number, view: string) => ipcRenderer.invoke('screen:open', id, view) });
