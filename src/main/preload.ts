import { contextBridge, ipcRenderer } from 'electron';
// Only OBS launcher info is exposed. The page still talks to OBS over WebSocket itself.
contextBridge.exposeInMainWorld('remixObs', { ensure: () => ipcRenderer.invoke('obs:ensure'), info: () => ipcRenderer.invoke('obs:info'), restart: () => ipcRenderer.invoke('obs:restart') });
