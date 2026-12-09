// PlayList: play several files one after another through the "Media Sequencer" input. Runs while the app is open.
import { obsCall, useStore } from '../store';
export type Item = { path: string; name: string; secs: number }; // secs 0 = play to the end of the file
const IN = 'Media Sequencer';
let items: Item[] = (() => { try { return JSON.parse(localStorage.getItem('remix-playlist') || '[]'); } catch { return []; } })();
let idx = -1, running = false, loop = true, token = 0; const subs = new Set<() => void>();
const note = () => subs.forEach(f => f());
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const state = () => ({ items, idx, running, loop });
const save = () => { localStorage.setItem('remix-playlist', JSON.stringify(items)); note(); };
export const add = (i: Item) => { items = [...items, i]; save(); };
export const remove = (n: number) => { items = items.filter((_, k) => k !== n); save(); };
export const move = (n: number, d: number) => { const m = n + d; if (m < 0 || m >= items.length) return; const a = [...items]; [a[n], a[m]] = [a[m], a[n]]; items = a; save(); };
export const setSecs = (n: number, s: number) => { items = items.map((x, k) => k === n ? { ...x, secs: s } : x); save(); };
export const setLoop = (v: boolean) => { loop = v; note(); };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
export async function play(from = 0): Promise<string> {
  if (!items.length) return 'Add files first.'; const my = ++token; running = true; note();
  (async () => { let i = from;
    while (my === token && running) {
      if (i >= items.length) { if (!loop) break; i = 0; }
      idx = i; note(); const it = items[i];
      const r = await obsCall('SetInputSettings', { inputName: IN, inputSettings: { local_file: it.path, is_local_file: true, looping: false, restart_on_activate: true, close_when_inactive: false }, overlay: true });
      if (!r.ok) { i++; if (i >= items.length && !loop) break; await sleep(500); continue; }
      await obsCall('TriggerMediaInputAction', { inputName: IN, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART' });
      const st = useStore.getState() as any; if (st.prog !== IN) { st.preview(IN); await sleep(300); st.mix(); }
      const t0 = Date.now(); await sleep(1200);
      while (my === token && running) {
        if (it.secs > 0) { if (Date.now() - t0 >= it.secs * 1000) break; }
        else { const s = await obsCall('GetMediaInputStatus', { inputName: IN }); if (s.ok && /ENDED|STOPPED/.test(String(s.data.mediaState))) break; if (Date.now() - t0 > 6 * 3600 * 1000) break; }
        await sleep(300);
      }
      i++;
    }
    if (my === token) { running = false; idx = -1; note(); } })();
  return 'Playing.';
}
export function stop() { token++; running = false; idx = -1; note(); obsCall('TriggerMediaInputAction', { inputName: IN, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_STOP' }); }
export const next = () => { if (running) play(Math.min(items.length - 1, idx + 1)); };
