import { create } from 'zustand';
import { byCode, codeForStatus } from './errors';
export type Alert = { code: string; t: number; detail: string; open: boolean; level: 'warn' | 'block' };
export const useAlerts = create<{ list: Alert[]; toggle: (c: string) => void; clear: (c: string) => void }>((set, get) => ({
  list: [], toggle: c => set({ list: get().list.map(a => a.code === c ? { ...a, open: !a.open } : a) }), clear: c => set({ list: get().list.filter(a => a.code !== c) }),
}));
// One row per code. Raw detail goes to the log, the screen shows the readable message from the registry.
export function raise(code: string, detail = '', level: 'warn' | 'block' = 'warn') {
  console.error('[remix]', code, detail); const l = useAlerts.getState().list; const old = l.find(a => a.code === code);
  useAlerts.setState({ list: old ? l.map(a => a.code === code ? { ...a, t: Date.now(), detail } : a) : [...l, { code, t: Date.now(), detail, open: level === 'block', level }] });
}
export function raiseFromRequest(e: any, type: string) { const c = typeof e?.code === 'number' ? codeForStatus(e.code) : null; if (c && c !== 'RMX-WS-002') raise(c, `${type}: ${e.message || e}`); }
// Live watcher: one poll every 3 s while streaming or recording. Reads OBS stats only.
type St = { stream: boolean; rec: boolean };
export function makeWatcher(get: () => St, call: (t: string) => Promise<any>) {
  let streamStart = 0, wasStream = false, wasRec = false, userStop = { stream: false, rec: false }, hist: number[][] = [];
  const iv = setInterval(async () => {
    const { stream, rec } = get();
    if (wasStream && !stream && !userStop.stream) raise(Date.now() - streamStart < 15000 ? 'RMX-STR-002' : 'RMX-STR-003', 'stream state went to stopped without a stop press', 'block');
    if (wasRec && !rec && !userStop.rec) raise('RMX-REC-002', 'record state went to stopped without a stop press', 'block');
    if (stream && !wasStream) { streamStart = Date.now(); useAlerts.getState().clear('RMX-STR-002'); useAlerts.getState().clear('RMX-STR-003'); }
    if (rec && !wasRec) useAlerts.getState().clear('RMX-REC-002');
    wasStream = stream; wasRec = rec; userStop = { stream: false, rec: false };
    if (!stream && !rec) { hist = []; return; }
    const st = await call('GetStats'); const ss = stream ? await call('GetStreamStatus') : null;
    if (st) {
      if (st.cpuUsage > 90) raise('RMX-CPU-002', 'cpu ' + st.cpuUsage); if (rec && st.availableDiskSpace / 1024 < 5) raise('RMX-REC-003', 'free MB ' + st.availableDiskSpace);
      hist.push([st.outputSkippedFrames + st.renderSkippedFrames, st.outputTotalFrames + st.renderTotalFrames]); if (hist.length > 20) hist.shift();
      const a = hist[0], b = hist[hist.length - 1]; const tot = b[1] - a[1]; if (hist.length >= 5 && tot > 0 && (b[0] - a[0]) / tot > 0.01) raise('RMX-ENC-002', `skipped ${b[0] - a[0]} of ${tot}`);
    }
    if (ss) { if (ss.outputReconnecting) raise('RMX-STR-004', 'reconnecting'); else useAlerts.getState().clear('RMX-STR-004'); if (ss.outputCongestion > 0.3) raise('RMX-STR-005', 'congestion ' + ss.outputCongestion); if (ss.outputTotalFrames > 300 && ss.outputSkippedFrames / ss.outputTotalFrames > 0.01) raise('RMX-STR-006', `skipped ${ss.outputSkippedFrames} of ${ss.outputTotalFrames}`); }
  }, 3000);
  return { markUserStop: (k: 'stream' | 'rec') => { userStop[k] = true; }, stop: () => clearInterval(iv) };
}
export { byCode };
