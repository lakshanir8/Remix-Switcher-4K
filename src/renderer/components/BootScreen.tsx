import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { COL } from '../preflight';
import { codeFor } from '../errors';

// Startup check. Progress is real: finished checks / planned checks. Plain-language results with a fix button where one exists.
const WORD = { ok: 'Passed', warn: 'Check', block: 'Failed', run: 'Running' } as const;
export function BootScreen() {
  const { boot, openApp, start, fixStep } = useStore();
  const [auto, setAuto] = useState(() => localStorage.getItem('remix-auto-open') !== '0');
  const [count, setCount] = useState<number | null>(null);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  useEffect(() => { if (boot.phase === 'running') { setOpen({}); return; } const o: Record<number, boolean> = {}; boot.steps.forEach((s, i) => { if (s.status === 'warn' || s.status === 'block') o[i] = true; }); setOpen(o); }, [boot.phase]);
  useEffect(() => { if (boot.phase === 'ready' && auto) { setCount(3); } else setCount(null); }, [boot.phase, auto]);
  useEffect(() => { if (count === null) return; if (count <= 0) { openApp(); return; } const t = setTimeout(() => setCount(count - 1), 1000); return () => clearTimeout(t); }, [count, openApp]);
  useEffect(() => { const el = document.getElementById('boot-list'); if (el) el.scrollTop = el.scrollHeight; }, [boot.steps]);
  if (boot.phase === 'idle') return null;
  const cur = [...boot.steps].reverse().find(s => s.status === 'run');
  const n = (l: string) => boot.steps.filter(s => s.status === l).length;
  const head = boot.phase === 'running' ? 'Checking your setup' : boot.phase === 'ready' ? (n('warn') ? 'Ready, with notes' : 'Ready to go') : 'Needs attention before you go live';
  const hc = boot.phase === 'ready' ? (n('warn') ? COL.warn : COL.ok) : boot.phase === 'blocked' ? COL.block : '#8fb4d8';
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80" role="status" aria-live="polite" data-testid="bootscreen">
      <div className="w-[620px] max-w-[94vw] rounded-[10px] border border-[#2a3542] bg-[#11171e] shadow-[0_18px_60px_rgba(0,0,0,0.75)] p-5 text-[13px] text-[#dce3ec]">
        <div className="flex items-center gap-3">
          <span className="inline-block h-3 w-3 rounded-full" style={{ background: hc, boxShadow: `0 0 10px ${hc}` }} />
          <div className="flex-1"><div className="text-[16px] font-semibold">{head}</div>
            <div className="text-[12px] text-[#8da0b5]">{boot.phase === 'running' ? (cur ? cur.label + (cur.info ? ': ' + cur.info : '') : 'Working...') : `${n('ok')} passed, ${n('warn')} to check, ${n('block')} failed`}</div></div>
          <div className="text-[12px] tabular-nums text-[#8da0b5]">{boot.pct}%</div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#0a0e13]"><div className="h-full rounded-full transition-[width] duration-300" style={{ width: boot.pct + '%', background: hc }} /></div>
        <div id="boot-list" className="mt-3 h-64 overflow-auto rounded-[6px] bg-[#0a0e13] p-1.5">
          {boot.steps.map((s, i) => (
            <div key={i} className="rounded-[5px] px-2 py-1.5 hover:bg-[#141c25]">
              {(() => { const bad = s.status === 'warn' || s.status === 'block'; const e = bad ? codeFor(s.label) : undefined; const isOpen = !!open[i]; return (<>
              <div className="flex items-center gap-2"><span className="w-16 shrink-0 text-[11px] font-bold uppercase tracking-wide" style={{ color: s.status === 'run' ? '#8da0b5' : (COL as any)[s.status] }}>{s.status === 'run' ? '...' : WORD[s.status]}</span><span className="flex-1">{s.label}</span>
                {bad && <button className="rounded border border-[#2a3542] px-1.5 font-mono text-[11px]" style={{ color: (COL as any)[s.status] }} aria-expanded={isOpen} onClick={() => setOpen({ ...open, [i]: !isOpen })}>{e?.code ?? 'RMX-GEN-001'} {isOpen ? '\u25B4' : '\u25BE'}</button>}
                {s.fix && s.status !== 'run' && <button className="bev" onClick={() => fixStep(i)}>{s.fix === 'restart' ? 'RESTART OBS' : 'FIX IT'}</button>}</div>
              {!bad && s.info && <div className="pl-[72px] text-[12px] text-[#8da0b5]">{s.info}</div>}
              {bad && isOpen && <div className="ml-[72px] mt-1 rounded border border-[#222d3a] bg-[#0f151c] p-2 text-[12px] leading-5"><div><b>What:</b> {e?.what ?? 'A check did not pass.'}</div><div><b>Why:</b> {e?.cause ?? 'See the detail below.'}</div><div><b>Fix:</b> {s.help ?? e?.fix ?? 'Press Retry all.'}</div>{s.info && <div className="text-[#8da0b5]"><b>Detail:</b> {s.info}</div>}</div>}
              </>); })()}
            </div>))}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <label className="flex flex-1 items-center gap-1.5 text-[12px] text-[#9fb0c4]"><input type="checkbox" checked={auto} onChange={e => { setAuto(e.target.checked); localStorage.setItem('remix-auto-open', e.target.checked ? '1' : '0'); }} />Open automatically when everything passes</label>
          {boot.phase !== 'running' && <button className="bev" onClick={() => start()}>RETRY ALL</button>}
          <button className="bev" onClick={openApp}>{boot.phase === 'ready' ? (count !== null ? `OPEN (${count})` : 'OPEN') : boot.phase === 'running' ? 'SKIP, OPEN NOW' : 'OPEN ANYWAY'}</button>
        </div>
      </div>
    </div>
  );
}
