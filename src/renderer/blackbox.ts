// Incident blackbox: keeps the last 60 s of status samples and the last 200 events in memory.
// It is a status log, not a recording of video or audio.
import { useStore } from './store';
type Sample = { t: number; online: boolean; prog: string; prev: string; rec: boolean; stream: boolean; trans: string; rateMs: number };
const samples: Sample[] = []; const events: { t: number; text: string }[] = [];
let started = false;
export const bbEvent = (text: string) => { events.push({ t: Date.now(), text }); if (events.length > 200) events.shift(); };
export function startBlackbox() {
  if (started) return; started = true;
  let last = useStore.getState();
  useStore.subscribe(s => {
    if (s.online !== last.online) bbEvent(s.online ? 'OBS connected' : 'OBS connection lost' + (last.rec || last.stream ? ' WHILE ' + [last.rec && 'recording', last.stream && 'streaming'].filter(Boolean).join(' and ') : ''));
    if (s.obsReconnects !== last.obsReconnects) bbEvent('OBS reconnect attempt ' + s.obsReconnects);
    if (s.obsError && s.obsError !== last.obsError) bbEvent('OBS problem: ' + s.obsError);
    if (s.prog !== last.prog) bbEvent('Program: ' + s.prog); if (s.prev !== last.prev) bbEvent('Preview: ' + s.prev);
    if (s.rec !== last.rec) bbEvent(s.rec ? 'Recording started' : 'Recording stopped');
    if (s.stream !== last.stream) bbEvent(s.stream ? 'Stream started' : 'Stream stopped');
    if (s.trans !== last.trans) bbEvent('Transition: ' + s.trans);
    last = s;
  });
  setInterval(() => { const s = useStore.getState(); samples.push({ t: Date.now(), online: s.online, prog: s.prog, prev: s.prev, rec: s.rec, stream: s.stream, trans: s.trans, rateMs: s.rate }); while (samples.length && samples[0].t < Date.now() - 60000) samples.shift(); }, 1000);
}
export const bbCounts = () => ({ samples: samples.length, events: events.length });
export const bbRecent = (n = 8) => events.slice(-n).map(e => new Date(e.t).toLocaleTimeString() + '  ' + e.text);
export function bbDump(note = ''): string {
  const iso = (t: number) => new Date(t).toISOString();
  return JSON.stringify({ app: 'remux-ultrahd', kind: 'incident-blackbox', note: note || undefined, savedAt: new Date().toISOString(), windowSeconds: 60,
    samples: samples.map(x => ({ ...x, t: iso(x.t) })), events: events.map(e => ({ t: iso(e.t), text: e.text })) }, null, 2);
}
