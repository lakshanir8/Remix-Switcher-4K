import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { ACTIONS, ALWAYS_ON, bind, comboOf, conflictOf, isEnabled, keyOf, keymap, overrides, reset, setEnabled } from './registry';

const typing = () => { const el = document.activeElement as HTMLElement | null; const t = el?.tagName; return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || !!el?.isContentEditable; };
const pretty = (k: string) => k.replace('Shift+/', '?').replace(/\+/g, ' + ');

// Mount once. Listens for keys, shows a short on-screen hint, and owns the help overlay.
export function Shortcuts() {
  const [hint, setHint] = useState(''); const [open, setOpen] = useState(false); const [, bump] = useState(0);
  const armed = useRef<{ id: string; t: number } | null>(null); const timer = useRef<number>(0);
  const flash = (t: string) => { setHint(t); clearTimeout(timer.current); timer.current = window.setTimeout(() => setHint(''), 1400); };
  useEffect(() => {
    (window as any).__remixKeys = true;
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape' && open) { setOpen(false); return; }
      const c = comboOf(e); if (!c) return;
      const a = keymap().get(c); if (!a) return;
      if (typing() && !(c === 'F1')) return;
      if (!isEnabled() && !ALWAYS_ON.has(a.id)) return;
      if (open && !ALWAYS_ON.has(a.id)) return;          // while the list is open, only its own keys work
      if (!ALWAYS_ON.has(a.id) && !useStore.getState().online) { e.preventDefault(); flash('OBS OFFLINE: key ignored'); return; }
      e.preventDefault();
      if (a.confirm) {
        const n = Date.now();
        if (!armed.current || armed.current.id !== a.id || n - armed.current.t > 3000) { armed.current = { id: a.id, t: n }; flash(`${a.label}: press again to confirm`); return; }
        armed.current = null;
      }
      const t = a.run(); if (t) flash(t);
    };
    const help = () => setOpen(o => !o); const chg = () => bump(n => n + 1);
    window.addEventListener('keydown', down); window.addEventListener('remix-keys-help', help); window.addEventListener('remix-keys-change', chg);
    (window as any).remixShortcuts = {
      list: () => ACTIONS.map(a => ({ id: a.id, group: a.group, label: a.label, key: keyOf(a), default: a.key })),
      run: (id: string) => { const a = ACTIONS.find(x => x.id === id); if (!a) return false; a.run(); return true; },
      bind, reset, enable: setEnabled, enabled: isEnabled,
    };
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('remix-keys-help', help); window.removeEventListener('remix-keys-change', chg); delete (window as any).__remixKeys; };
  }, [open]);
  return <>
    {hint && <div data-testid="key-hint" className="fixed left-1/2 top-3 -translate-x-1/2 z-[999] px-4 py-1.5 rounded-full border border-[#8fb4d8]/60 bg-[#10161e]/90 text-[#e8f1fb] text-[14px] font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,.6)] pointer-events-none">{hint}</div>}
    {open && <Help close={() => setOpen(false)} />}
  </>;
}

function Help({ close }: { close: () => void }) {
  const [q, setQ] = useState(''); const [edit, setEdit] = useState<string | null>(null); const [msg, setMsg] = useState('');
  const online = useStore(s => s.online); const on = isEnabled(); const ov = overrides();
  useEffect(() => {
    if (!edit) return;
    const h = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') { setEdit(null); setMsg(''); return; } const c = comboOf(e); if (!c) return; const r = bind(edit, c); setMsg(r.ok ? `Saved ${pretty(c)}` : `Not saved: ${r.why}`); if (r.ok) setEdit(null); };
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true);
  }, [edit]);
  const groups = [...new Set(ACTIONS.map(a => a.group))];
  const match = (a: typeof ACTIONS[number]) => !q || (a.label + ' ' + keyOf(a)).toLowerCase().includes(q.toLowerCase());
  return (
    <div className="fixed inset-0 z-[998] bg-black/60 flex items-center justify-center" onClick={close} data-testid="keys-help">
      <div onClick={e => e.stopPropagation()} className="w-[860px] max-w-[94vw] max-h-[88vh] flex flex-col rounded-lg border border-[#3d4a5c] bg-gradient-to-b from-[#222a35] to-[#161b23] shadow-[0_20px_60px_rgba(0,0,0,.8)] text-[#d7e0ea]">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#0d1014]">
          <div className="text-[16px] font-bold text-white">Keyboard shortcuts</div>
          <span className={'text-[12px] px-2 py-0.5 rounded-full ' + (on ? 'bg-[#1f3b52] text-[#9fd0f2]' : 'bg-[#4a2a2a] text-[#f2a7a7]')}>{on ? 'ON' : 'OFF'}</span>
          <span className="text-[12px] text-[#8da0b5]">{online ? 'OBS connected' : 'OBS offline: keys are ignored'}</span>
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search" className="ml-auto w-44 bg-[#0e1013] border border-[#0d1014] rounded px-2 py-1 text-[13px] outline-none" />
          <button onClick={() => { setEnabled(!on); }} className="px-2 py-1 text-[12px] rounded border border-[#0d1014] bg-[#2b323c]">{on ? 'Turn off' : 'Turn on'}</button>
          <button onClick={() => { reset(); setMsg('All keys back to default'); }} className="px-2 py-1 text-[12px] rounded border border-[#0d1014] bg-[#2b323c]">Reset all</button>
          <button onClick={close} aria-label="Close" className="px-2 py-1 text-[14px]">x</button>
        </div>
        <div className="overflow-auto p-4 grid grid-cols-2 gap-x-6 gap-y-4 text-[13px]">
          {groups.map(g => { const rows = ACTIONS.filter(a => a.group === g && match(a)); if (!rows.length) return null; return (
            <div key={g}><div className="text-[11px] uppercase tracking-wider text-[#8da0b5] mb-1">{g}</div>
              {rows.map(a => <div key={a.id} className="flex items-center gap-2 py-[3px] border-b border-[#1c232c]">
                <span className="flex-1">{a.label}{a.confirm ? ' (press twice)' : ''}</span>
                <button onClick={() => { setEdit(a.id); setMsg('Press the new key, Esc to cancel'); }} title="Click to change" className={'min-w-[64px] px-2 py-0.5 rounded border text-[12px] font-bold ' + (edit === a.id ? 'border-[#e8821e] text-[#e8821e]' : 'border-[#4b5868] bg-[#2b323c] text-white')}>{edit === a.id ? '...' : pretty(keyOf(a))}</button>
                {ov[a.id] && <button onClick={() => reset(a.id)} title="Back to default" className="text-[11px] text-[#8da0b5]">undo</button>}
              </div>)}
            </div>); })}
        </div>
        <div className="px-4 py-2 border-t border-[#0d1014] text-[12px] text-[#8da0b5] min-h-[28px]">{msg || 'Click a key to change it. Changes stay on this computer. Esc closes.'}</div>
      </div>
    </div>
  );
}
export { conflictOf };
