import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { codeFor } from '../errors';
import { Hero, Mark } from '../art/Art';

// Startup screen. Calm, one column, thin progress. Progress is real: finished checks / planned checks.
const FONT = 'Inter, -apple-system, "SF Pro Display", "Segoe UI Variable", "Segoe UI", Inter, system-ui, sans-serif';
const TONE = { ok: '#5ec27a', warn: '#e8b04a', block: '#f0645a', run: '#7f8b99' } as const;
const Dot = ({ s }: { s: keyof typeof TONE }) => s === 'run'
  ? <span className="inline-block h-[14px] w-[14px] animate-spin rounded-full border-2 border-[#3a4552] border-t-[#9fb4c9]" />
  : <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="8" r="7" fill="none" stroke={TONE[s]} strokeWidth="1.4" />{s === 'ok' ? <path d="M4.8 8.3l2.2 2.2 4.2-4.4" fill="none" stroke={TONE[s]} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M8 4.6v4.2M8 11v.2" stroke={TONE[s]} strokeWidth="1.6" strokeLinecap="round" />}</svg>;
export function BootScreen() {
  const { boot, openApp, start, fixStep } = useStore();
  const [auto, setAuto] = useState(() => localStorage.getItem('remix-auto-open') !== '0');
  const [count, setCount] = useState<number | null>(null);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [all, setAll] = useState(false);
  useEffect(() => { if (boot.phase === 'running') { setOpen({}); setAll(false); return; } const o: Record<number, boolean> = {}; boot.steps.forEach((s, i) => { if (s.status === 'warn' || s.status === 'block') o[i] = true; }); setOpen(o); }, [boot.phase]);
  useEffect(() => { if (boot.phase === 'ready' && auto) { setCount(3); } else setCount(null); }, [boot.phase, auto]);
  useEffect(() => { if (count === null) return; if (count <= 0) { openApp(); return; } const t = setTimeout(() => setCount(count - 1), 1000); return () => clearTimeout(t); }, [count, openApp]);
  if (boot.phase === 'idle') return null;
  const cur = [...boot.steps].reverse().find(s => s.status === 'run');
  const n = (l: string) => boot.steps.filter(s => s.status === l).length;
  const running = boot.phase === 'running'; const bad = n('warn') + n('block');
  const head = running ? 'Getting ready' : boot.phase === 'ready' ? (bad ? 'Ready, with notes' : 'Ready') : 'Needs attention';
  const sub = running ? (cur ? cur.label : 'Starting') : bad ? `${bad} item${bad > 1 ? 's' : ''} to look at. ${n('ok')} checks passed.` : `All ${n('ok')} checks passed.`;
  const accent = boot.phase === 'blocked' ? TONE.block : bad ? TONE.warn : running ? '#9fb4c9' : TONE.ok;
  const shown = boot.steps.map((s, i) => ({ s, i })).filter(({ s }) => all || running || s.status === 'warn' || s.status === 'block' || s.status === 'run');
  if (running) {
    // Launch splash: big title left, artwork right, real loading lines bottom-left, thin real progress along the bottom.
    const lines = boot.steps.slice(-4);
    return (
      <div className="fixed inset-0 z-[200] overflow-hidden" role="status" aria-live="polite" data-testid="bootscreen" style={{ fontFamily: FONT, background: '#0b0f14', color: '#e9eef4' }}>
        <Hero className="absolute inset-0 h-full w-full opacity-90 [animation:remix-drift_14s_ease-in-out_infinite_alternate]" />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg,#0b0f14 8%,rgba(11,15,20,.55) 48%,rgba(11,15,20,0) 80%)' }} />
        <div className="absolute left-[8vw] top-[20vh] [animation:remix-rise_0.9s_ease-out_both]"><Mark size={44} />
          <h1 className="mt-6 text-[56px] font-semibold leading-none tracking-[-0.03em]">Remix Switcher</h1><div className="mt-2 text-[20px] text-[#7f8b99]">v0.3 test build</div></div>
        <div className="absolute bottom-[9vh] left-[8vw] w-[460px] max-w-[84vw] font-mono text-[11px] uppercase leading-[18px] tracking-[0.12em] text-[#8da0b5]">
          {lines.map((l, k) => <div key={l.label + k} style={{ opacity: 0.35 + 0.65 * (k + 1) / lines.length }}>{l.status === 'run' ? 'Loading ' : ''}{l.label}</div>)}
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/10"><div className="h-full transition-[width] duration-500 ease-out" style={{ width: boot.pct + '%', background: accent }} /></div>
        <button className="absolute bottom-[7vh] right-[6vw] rounded-full border border-white/15 px-5 py-1.5 text-[13px] text-[#9aa7b6]" onClick={openApp}>Skip</button>
      </div>);
  }
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center" role="status" aria-live="polite" data-testid="bootscreen"
      style={{ fontFamily: FONT, background: 'radial-gradient(1200px 700px at 50% 30%, #1a222c 0%, #0b0f14 70%)', color: '#e9eef4' }}>
      <div className="w-[560px] max-w-[92vw]">
        <div className="text-[12px] uppercase tracking-[0.22em] text-[#7f8b99]">Remix Switcher</div>
        <h1 className="mt-3 text-[40px] font-semibold leading-[1.1] tracking-[-0.02em]">{head}</h1>
        <p className="mt-2 min-h-[24px] text-[16px] text-[#9aa7b6]">{sub}</p>
        <div className="mt-6 h-[3px] w-full overflow-hidden rounded-full bg-[#202a35]"><div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: boot.pct + '%', background: accent }} /></div>
        <div className="mt-1.5 text-right text-[12px] tabular-nums text-[#6d7886]">{boot.pct}%</div>
        <div className="mt-4 max-h-[340px] overflow-auto rounded-[14px] border border-white/[0.06] bg-white/[0.035] backdrop-blur-xl" id="boot-list">
          {shown.length === 0 && <div className="px-4 py-3 text-[14px] text-[#7f8b99]">Starting checks...</div>}
          {shown.map(({ s, i }, k) => {
            const isBad = s.status === 'warn' || s.status === 'block'; const e = isBad ? codeFor(s.label) : undefined; const isOpen = !!open[i];
            return (
              <div key={i} className={k ? 'border-t border-white/[0.06]' : ''}>
                <div className="flex items-center gap-3 px-4 py-3"><Dot s={s.status} /><div className="flex-1 text-[15px]">{s.label}{!isBad && s.info && <div className="text-[13px] text-[#7f8b99]">{s.info}</div>}</div>
                  {isBad && <button aria-expanded={isOpen} onClick={() => setOpen({ ...open, [i]: !isOpen })} className="rounded-full bg-white/[0.07] px-2.5 py-0.5 font-mono text-[12px]" style={{ color: TONE[s.status] }}>{e?.code ?? 'RMX-GEN-001'} <span aria-hidden>{isOpen ? '\u2303' : '\u2304'}</span></button>}
                </div>
                {isBad && isOpen && <div className="mx-4 mb-3 rounded-[10px] bg-black/25 px-3.5 py-3 text-[14px] leading-6 text-[#c3ccd7]">
                  <div className="text-[15px] font-medium text-[#e9eef4]">{e?.what ?? 'A check did not pass.'}</div>
                  <div className="mt-1"><span className="text-[#7f8b99]">Why </span>{e?.cause ?? 'See the detail below.'}</div>
                  <div><span className="text-[#7f8b99]">Fix </span>{s.help ?? e?.fix ?? 'Press Try again.'}</div>
                  {s.info && <div className="text-[13px] text-[#7f8b99]">Detail: {s.info}</div>}
                  {s.fix && <button className="mt-2 rounded-full bg-[#9fb4c9] px-4 py-1 text-[13px] font-medium text-[#0b0f14]" onClick={() => fixStep(i)}>{s.fix === 'restart' ? 'Restart OBS' : 'Fix it'}</button>}
                </div>}
              </div>);
          })}
        </div>
        {!running && n('ok') > 0 && <button className="mt-2 text-[13px] text-[#7f8b99]" onClick={() => setAll(!all)}>{all ? 'Hide passed checks' : `Show ${n('ok')} passed checks`}</button>}
        <div className="mt-6 flex items-center gap-3">
          <label className="flex flex-1 items-center gap-2 text-[13px] text-[#7f8b99]"><input type="checkbox" checked={auto} onChange={e => { setAuto(e.target.checked); localStorage.setItem('remix-auto-open', e.target.checked ? '1' : '0'); }} />Open when everything passes</label>
          {!running && <button className="rounded-full border border-white/15 px-5 py-2 text-[14px]" onClick={() => start()}>Try again</button>}
          <button className="rounded-full px-6 py-2 text-[14px] font-medium text-[#0b0f14]" style={{ background: '#e9eef4' }} onClick={openApp}>{boot.phase === 'ready' ? (count !== null ? `Open (${count})` : 'Open') : running ? 'Skip' : 'Open anyway'}</button>
        </div>
      </div>
    </div>
  );
}
