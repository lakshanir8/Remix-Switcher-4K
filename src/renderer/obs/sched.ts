// Rundown scheduler: timed actions that run while the app is open (the runner lives here, not in the tab, so switching tabs does not stop it).
import { useStore } from '../store';
import { setShown, applyText, CLOCK, LOGO } from './gfx';
export type Kind = 'take' | 'show' | 'hide' | 'rec' | 'stoprec' | 'stream' | 'stopstream';
export type Job = { id: string; at: number; kind: Kind; arg: string; label: string; done?: boolean; result?: string };
export const KINDS: [Kind, string][] = [['take', 'Take scene'], ['show', 'Show overlay'], ['hide', 'Hide overlay'], ['rec', 'Start REC'], ['stoprec', 'Stop REC'], ['stream', 'Go live'], ['stopstream', 'Stop stream']];
export const TARGETS = ['Logo Image', 'Ticker', 'Lower third', 'Score', 'Prod Clocks', 'Next Up'];
let jobs: Job[] = (() => { try { return JSON.parse(localStorage.getItem('remix-jobs') || '[]'); } catch { return []; } })();
const subs = new Set<() => void>(); let nextUp = false;
const save = () => { localStorage.setItem('remix-jobs', JSON.stringify(jobs)); subs.forEach(f => f()); };
export const getJobs = () => jobs; export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const addJob = (j: Omit<Job, 'id'>) => { jobs = [...jobs, { ...j, id: String(Date.now()) + Math.random().toString(36).slice(2, 5) }].sort((a, b) => a.at - b.at); save(); refreshNext(); };
export const removeJob = (id: string) => { jobs = jobs.filter(j => j.id !== id); save(); refreshNext(); };
export const clearDone = () => { jobs = jobs.filter(j => !j.done); save(); };
export const describe = (j: Job) => (KINDS.find(k => k[0] === j.kind)?.[1] || j.kind) + (j.arg ? ': ' + j.arg : '') + (j.label ? ' (' + j.label + ')' : '');
export const fmt = (t: number) => new Date(t).toLocaleTimeString([], { hour12: false });
async function run(j: Job): Promise<string> {
  const s = useStore.getState() as any;
  switch (j.kind) {
    case 'take': s.preview(j.arg); await new Promise(r => setTimeout(r, 300)); s.mix(); return 'taken';
    case 'show': case 'hide': { const on = j.kind === 'show';
      if (['Ticker', 'Lower third', 'Score'].includes(j.arg)) { if (!!s.overlays[j.arg] !== on) s.toggleOverlay(j.arg); return on ? 'shown' : 'hidden'; }
      return setShown(j.arg, on); }
    case 'rec': if (!s.rec) s.toggleRec(); return 'REC started';
    case 'stoprec': if (s.rec) s.toggleRec(); return 'REC stopped';
    case 'stream': if (!s.stream) s.toggleStream(); return 'stream started';
    case 'stopstream': if (s.stream) s.toggleStream(); return 'stream stopped';
  }
}
export const NEXT = 'Next Up';
export async function refreshNext() { if (!nextUp) return; const n = jobs.find(j => !j.done && j.at > Date.now()); await applyText(NEXT, n ? `NEXT ${fmt(n.at).slice(0, 5)}  ${n.label || describe(n)}` : 'NEXT  nothing scheduled', { corner: 'BL', size: 40, fg: '#ffffff', bg: '#1b4f9c' }); }
export async function setNextUp(on: boolean) { nextUp = on; if (on) { await refreshNext(); return setShown(NEXT, true); } return setShown(NEXT, false); }
export const nextUpOn = () => nextUp;
setInterval(async () => { const now = Date.now(); let ch = false;
  for (const j of jobs) { if (j.done || j.at > now) continue; j.done = true; ch = true; j.result = now - j.at > 60000 ? 'missed (app was closed)' : await run(j).catch(e => 'failed: ' + e); }
  if (ch) { save(); refreshNext(); } }, 1000);
void CLOCK; void LOGO;
