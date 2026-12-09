import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { COL, MARK } from '../preflight';

// Startup check screen: real progress bar, live list of steps with their info, then Proceed or automatic soft open.
export function BootScreen() {
  const { boot, openApp, start, fixStep } = useStore();
  const [auto, setAuto] = useState(() => localStorage.getItem('remix-auto-open') !== '0');
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => { if (boot.phase === 'ready' && auto) { setCount(3); } else setCount(null); }, [boot.phase, auto]);
  useEffect(() => { if (count === null) return; if (count <= 0) { openApp(); return; } const t = setTimeout(() => setCount(count - 1), 1000); return () => clearTimeout(t); }, [count, openApp]);
  useEffect(() => { const el = document.getElementById('boot-list'); if (el) el.scrollTop = el.scrollHeight; }, [boot.steps]);
  if (boot.phase === 'idle') return null;
  const cur = [...boot.steps].reverse().find(s => s.status === 'run');
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80" role="status">
      <div className="w-[560px] max-w-[94vw] bg-[#242932] border border-[#12151a] rounded-[4px] shadow-[0_12px_40px_rgba(0,0,0,0.7)] p-4 text-[12px] text-[#dce3ec]">
        <div className="font-bold text-[14px]">Remix Switcher, startup check</div>
        <div className="text-[#8c97a8] text-[11px] mb-2">{boot.phase === 'running' ? (cur ? cur.label + (cur.info ? ': ' + cur.info : '') : 'Working...') : boot.phase === 'ready' ? 'All checks done.' : 'Some checks need attention.'}</div>
        <div className="h-3 bg-[#1b1f26] border border-[#12151a] rounded-[2px] overflow-hidden"><div className="h-full bg-[#f2ba36] transition-[width] duration-300" style={{ width: boot.pct + '%' }} /></div>
        <div className="text-right text-[10px] text-[#8c97a8] mt-0.5">{boot.pct}%</div>
        <div id="boot-list" className="h-56 overflow-auto mt-1 bg-[#1b1f26] border border-[#12151a] rounded-[3px] p-2 font-mono text-[11px]">
          {boot.steps.map((s, i) => (
            <div key={i} className="py-0.5"><span className="inline-block w-12 font-bold" style={{ color: s.status === 'run' ? '#8c97a8' : COL[s.status] }}>{s.status === 'run' ? '...' : MARK[s.status]}</span>{s.label}{s.info && <span className="block pl-12 text-[#8c97a8]">{s.info}</span>}{s.status !== 'ok' && s.status !== 'run' && (s.help || s.fix) && <span className="block pl-12 text-[#f2ba36]">{s.help}{s.fix && <button className="bev ml-2" style={{ height: 16, fontSize: 10 }} onClick={() => fixStep(i)}>{s.fix === 'restart' ? 'RESTART OBS' : 'FIX'}</button>}</span>}</div>))}
        </div>
        <div className="flex items-center gap-2 mt-3">
          <label className="flex items-center gap-1.5 text-[11px] text-[#aeb7c4] flex-1"><input type="checkbox" checked={auto} onChange={e => { setAuto(e.target.checked); localStorage.setItem('remix-auto-open', e.target.checked ? '1' : '0'); }} />Open automatically when all is OK</label>
          {boot.phase !== 'running' && <button className="bev" onClick={() => start()}>RETRY</button>}
          <button className="bev" onClick={openApp}>{boot.phase === 'ready' ? (count !== null ? `PROCEED (${count})` : 'PROCEED') : boot.phase === 'running' ? 'SKIP, OPEN NOW' : 'OPEN ANYWAY'}</button>
        </div>
      </div>
    </div>
  );
}
