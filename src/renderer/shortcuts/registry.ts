// One list of every keyboard action in Remix. The app, the help overlay and the docs
// are all generated from this list, so a shortcut cannot exist in one place only.
import { nudgeVCrop, setVCrop, nudgeVZoom, setVZoom, isVLocked, unlockVCrop, lockVCrop } from '../vcrop';
import { useStore, INPUTS, MEDIA, TRANSITIONS } from '../store';

export type Group = 'Switching' | 'Transitions' | 'Overlays' | 'Record and stream' | 'App';
export type Action = {
  id: string; group: Group; label: string; key: string; note?: string;
  wired: 'obs' | 'app';          // obs = sends a request to OBS, app = changes only this window
  confirm?: boolean;             // needs the key pressed twice within 3 s
  run: () => string | void;      // returns the text shown in the on-screen hint
};
const S = () => useStore.getState();
const RATES = [250, 500, 750, 1000, 1500, 2000, 2500];
const bus: Action[] = [];
[...INPUTS, ...MEDIA].forEach((name, i) => {
  const n = i + 1;
  bus.push({ id: `preview-${n}`, group: 'Switching', label: `Preview: ${name}`, key: `${n}`, wired: 'obs', run: () => { S().preview(name); return `PREVIEW ${name}`; } });
});
[...INPUTS, ...MEDIA].forEach((name, i) => {
  const n = i + 1;
  bus.push({ id: `program-${n}`, group: 'Switching', label: `Program (hot cut): ${name}`, key: `Shift+${n}`, wired: 'obs', run: () => { S().program(name); return `PROGRAM ${name}`; } });
});
const trans: Action[] = TRANSITIONS.map(([name], i) => ({ id: `trans-${i + 1}`, group: 'Transitions' as Group, label: `Pick transition: ${name}`, key: `Alt+${i + 1}`, wired: 'obs' as const, run: () => { S().setTrans(name); return `TRANSITION ${name}`; } }));

export const ACTIONS: Action[] = [
  { id: 'cut', group: 'Switching', label: 'CUT (preview to program)', key: 'Enter', wired: 'obs', run: () => { S().cut(); return 'CUT'; } },
  { id: 'auto', group: 'Switching', label: 'AUTO / MIX (timed transition)', key: 'Space', wired: 'obs', run: () => { S().mix(); return 'AUTO'; } },
  { id: 'ftb', group: 'Switching', label: 'Fade to black', key: 'F', note: 'Switches program to the Black scene.', wired: 'obs', run: () => { S().ftb(); return 'FTB'; } },
  ...bus,
  ...trans,
  { id: 'rate-down', group: 'Transitions', label: 'Faster transition (shorter rate)', key: '[', wired: 'obs', run: () => { const r = S().rate; const n = [...RATES].reverse().find(x => x < r) ?? RATES[0]; S().setRate(n); return `RATE ${n} ms`; } },
  { id: 'rate-up', group: 'Transitions', label: 'Slower transition (longer rate)', key: ']', wired: 'obs', run: () => { const r = S().rate; const n = RATES.find(x => x > r) ?? RATES[RATES.length - 1]; S().setRate(n); return `RATE ${n} ms`; } },
  { id: 'gfx1', group: 'Overlays', label: 'GFX1: logo on/off', key: 'G', wired: 'obs', run: () => { S().toggleOverlay('Logo'); return 'GFX1 LOGO'; } },
  { id: 'gfx2', group: 'Overlays', label: 'GFX2: lower third on/off', key: 'L', wired: 'obs', run: () => { S().toggleOverlay('Lower third'); return 'GFX2 LOWER THIRD'; } },
  { id: 'rec', group: 'Record and stream', label: 'Record start / stop', key: 'Ctrl+Alt+R', wired: 'obs', run: () => { const on = S().rec; S().toggleRec(); return on ? 'REC STOP' : 'REC START'; } },
  { id: 'pause', group: 'Record and stream', label: 'Record pause / resume', key: 'Ctrl+Alt+P', wired: 'obs', run: () => { S().togglePause(); return 'REC PAUSE'; } },
  { id: 'stream', group: 'Record and stream', label: 'Go live / stop stream', key: 'Ctrl+Alt+S', confirm: true, note: 'Press twice within 3 seconds. A single press only arms it.', wired: 'obs', run: () => { const on = S().stream; S().toggleStream(); return on ? 'STREAM STOP' : 'STREAM START'; } },
  { id: 'vcrop-unlock', group: 'App', label: '9:16 crop: unlock for one adjustment', key: 'Alt+U', note: 'Locks again after you finish. Preview only.', wired: 'app', run: () => { if (isVLocked()) { unlockVCrop(); return '9:16 CROP UNLOCKED'; } lockVCrop(); return '9:16 CROP LOCKED'; } },
  { id: 'vcrop-left', group: 'App', label: '9:16 crop: move left', key: 'Alt+,', note: 'Preview only. You can also drag on a vertical monitor.', wired: 'app', run: () => { if (isVLocked()) return '9:16 CROP LOCKED (Alt+U)'; nudgeVCrop(-5); return '9:16 CROP LEFT'; } },
  { id: 'vcrop-right', group: 'App', label: '9:16 crop: move right', key: 'Alt+.', note: 'Preview only.', wired: 'app', run: () => { if (isVLocked()) return '9:16 CROP LOCKED (Alt+U)'; nudgeVCrop(5); return '9:16 CROP RIGHT'; } },
  { id: 'vcrop-center', group: 'App', label: '9:16 crop: centre', key: 'Alt+/', note: 'Preview only.', wired: 'app', run: () => { if (isVLocked()) return '9:16 CROP LOCKED (Alt+U)'; setVCrop(50); return '9:16 CROP CENTRE'; } },
  { id: 'vzoom-in', group: 'App', label: '9:16 crop: zoom in', key: 'Alt+=', note: 'Preview only. Mouse wheel on a vertical monitor also zooms.', wired: 'app', run: () => { if (isVLocked()) return '9:16 CROP LOCKED (Alt+U)'; nudgeVZoom(0.1); return '9:16 ZOOM IN'; } },
  { id: 'vzoom-out', group: 'App', label: '9:16 crop: zoom out', key: 'Alt+-', note: 'Preview only.', wired: 'app', run: () => { if (isVLocked()) return '9:16 CROP LOCKED (Alt+U)'; nudgeVZoom(-0.1); return '9:16 ZOOM OUT'; } },
  { id: 'vzoom-reset', group: 'App', label: '9:16 crop: reset zoom and centre', key: 'Alt+0', note: 'Preview only.', wired: 'app', run: () => { if (isVLocked()) return '9:16 CROP LOCKED (Alt+U)'; setVZoom(1); setVCrop(50); return '9:16 RESET'; } },
  { id: 'help', group: 'App', label: 'Show or hide the shortcut list', key: 'F1', wired: 'app', run: () => { window.dispatchEvent(new CustomEvent('remix-keys-help')); } },
  { id: 'help2', group: 'App', label: 'Show or hide the shortcut list (second key)', key: 'Shift+/', wired: 'app', run: () => { window.dispatchEvent(new CustomEvent('remix-keys-help')); } },
  { id: 'toggle', group: 'App', label: 'Turn all shortcuts on / off', key: 'Ctrl+Alt+K', note: 'This key and the help keys always work.', wired: 'app', run: () => { const on = !isEnabled(); setEnabled(on); return on ? 'SHORTCUTS ON' : 'SHORTCUTS OFF'; } },
];
export const ALWAYS_ON = new Set(['help', 'help2', 'toggle']);

// ---- user changes (kept in localStorage, never in OBS) ----
const KEY = 'remix-keys', ON = 'remix-keys-on';
export const isEnabled = () => localStorage.getItem(ON) !== '0';
export const setEnabled = (v: boolean) => { localStorage.setItem(ON, v ? '1' : '0'); window.dispatchEvent(new CustomEvent('remix-keys-change')); };
export const overrides = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
export const keyOf = (a: Action) => overrides()[a.id] ?? a.key;
export const keymap = () => { const m = new Map<string, Action>(); for (const a of ACTIONS) m.set(keyOf(a), m.get(keyOf(a)) ?? a); return m; };
export const conflictOf = (id: string, key: string) => ACTIONS.find(a => a.id !== id && keyOf(a) === key);
export function bind(id: string, key: string): { ok: boolean; why?: string } {
  if (!ACTIONS.some(a => a.id === id)) return { ok: false, why: 'unknown action' };
  const c = conflictOf(id, key); if (c) return { ok: false, why: `already used by "${c.label}"` };
  const o = overrides(); o[id] = key; localStorage.setItem(KEY, JSON.stringify(o)); window.dispatchEvent(new CustomEvent('remix-keys-change')); return { ok: true };
}
export const reset = (id?: string) => { const o = overrides(); if (id) delete o[id]; localStorage.setItem(KEY, JSON.stringify(id ? o : {})); window.dispatchEvent(new CustomEvent('remix-keys-change')); };

// ---- turning a key press into a name like "Ctrl+Alt+R" ----
const CODE: Record<string, string> = { BracketLeft: '[', BracketRight: ']', Slash: '/', Comma: ',', Period: '.', Minus: '-', Equal: '=', Backquote: '`', Semicolon: ';', Quote: "'", Backslash: '\\' };
export function comboOf(e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): string | null {
  let k = e.code;
  if (/^(Control|Shift|Alt|Meta)(Left|Right)$/.test(k) || !k) return null;
  if (/^Key[A-Z]$/.test(k)) k = k.slice(3); else if (/^Digit\d$/.test(k)) k = k.slice(5); else if (/^Numpad\d$/.test(k)) k = 'Num' + k.slice(6); else if (CODE[k]) k = CODE[k];
  const p: string[] = []; if (e.ctrlKey || e.metaKey) p.push('Ctrl'); if (e.altKey) p.push('Alt'); if (e.shiftKey) p.push('Shift');
  return [...p, k].join('+');
}
