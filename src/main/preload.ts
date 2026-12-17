import { contextBridge, ipcRenderer } from 'electron';
// OBS launcher info and the two window buttons. The page still talks to OBS over WebSocket itself.
contextBridge.exposeInMainWorld('remixObs', {
  ensure: (opts?: { source?: 'system' | 'bundled' }) => ipcRenderer.invoke('obs:ensure', opts),
  detect: () => ipcRenderer.invoke('obs:detect'),
  info: () => ipcRenderer.invoke('obs:info'),
  restart: () => ipcRenderer.invoke('obs:restart'),
});
contextBridge.exposeInMainWorld('remixWin', {
  minimize: () => ipcRenderer.invoke('win:minimize'),
  close: () => ipcRenderer.invoke('win:close'),
});
