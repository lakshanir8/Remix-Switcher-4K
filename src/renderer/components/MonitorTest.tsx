import { useState } from 'react';

type D = { id: number; n: number; primary: boolean; label: string; w: number; h: number; scale: number; pw: number; ph: number; hz: number; x: number; y: number; rotation: number; internal: boolean; depth: number; hdr: boolean };
// What the screen can show, from its real pixel size. Our own simple bands, not a benchmark.
const band = (pw: number, ph: number) => { const m = Math.max(pw, ph), s = Math.min(pw, ph); return m >= 3840 && s >= 2160 ? '4K' : m >= 2560 && s >= 1440 ? '2K (1440p)' : m >= 1920 && s >= 1080 ? '1080p' : 'below 1080p'; };

// Topbar button: runs a screen check and shows every connected monitor in a popup.
export function MonitorTest({ btn }: { btn: string }) {
  const [open, setOpen] = useState(false); const [list, setList] = useState<D[] | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const api = (window as any).remixScreens;
  const run = async () => { setBusy(true); setMsg(''); try { setList(await api.detect()); } catch { setList([]); setMsg('Could not read the screens.'); } setBusy(false); };
  const show = async () => { setOpen(true); await run(); };
  const go = async (id: number, view: string) => { const r = await api?.open?.(id, view); setMsg(r?.ok ? 'Opened. Press Esc on that screen to close.' : 'Could not open: ' + (r?.error || 'not available')); };
  if (!api?.detect) return null;
  return (<>
    <button className={btn} onClick={show} title="Detect connected monitors, their size and resolution" data-testid="mon-detect">Monitors</button>
    {open && <div className="fixed inset-0 z-[300] flex items-start justify-center bg-black/55 pt-16" onClick={() => setOpen(false)} role="dialog" aria-label="Monitor check">
      <div className="w-[640px] max-w-[94vw] rounded-md border border-[#0d1014] bg-[#222831] p-4 text-[#e6ebf2] shadow-2xl" onClick={e => e.stopPropagation()} data-testid="mon-popup">
        <div className="mb-1 flex items-center"><div className="flex-1 text-[15px] font-bold">Monitor check</div><button className="px-2 text-[#9fb0c4]" onClick={() => setOpen(false)} aria-label="Close">x</button></div>
        <div className="mb-3 text-[12px] text-[#9fb0c4]">{busy ? 'Checking...' : list ? `${list.length} screen${list.length === 1 ? '' : 's'} found.` : ''} Resolution is the real pixel count. Size is what the system reports after scaling.</div>
        <div className="space-y-2">{(list || []).map(d => <div key={d.id} className="rounded border border-[#0d1014] bg-[#1b2027] p-2.5 text-[12px]" data-testid="mon-row">
          <div className="mb-1 flex items-center gap-2"><b className="text-[13px]">Screen {d.n}</b>{d.primary && <span className="rounded bg-[#2f8f83] px-1.5 text-[10px]">main</span>}{d.internal && <span className="rounded bg-[#3a414d] px-1.5 text-[10px]">built-in</span>}<span className="flex-1" /><span className="text-[#e6c53a]">{band(d.pw, d.ph)}</span></div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[#cfd8e3]"><span>Resolution: <b>{d.pw} x {d.ph}</b></span><span>Size after scaling: <b>{d.w} x {d.h}</b></span><span>Scaling: <b>{Math.round(d.scale * 100)}%</b></span><span>Refresh: <b>{d.hz ? d.hz + ' Hz' : 'not reported'}</b></span><span>Position: <b>{d.x}, {d.y}</b></span><span>Rotation: <b>{d.rotation}</b></span><span>Colour depth: <b>{d.depth} bit</b></span><span>Orientation: <b>{d.h > d.w ? 'vertical' : 'landscape'}</b></span></div>
          <div className="mt-2 flex items-center gap-1.5"><span className="flex-1 text-[#7d8998]">Show full screen:</span><button className="px-2 py-0.5 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" onClick={() => go(d.id, 'preview')}>Preview</button><button className="px-2 py-0.5 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" onClick={() => go(d.id, 'program')}>Program</button></div></div>)}</div>
        {list && list.length < 2 && !busy && <div className="mt-2 text-[12px] text-[#e6c53a]">Only one screen. Plug in or extend a second display (Windows: Win+P, Extend), then press Detect again.</div>}
        {msg && <div className="mt-2 text-[12px] text-[#9fb0c4]">{msg}</div>}
        <div className="mt-3 flex justify-end gap-2"><button className="px-3 py-1 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" onClick={run} disabled={busy}>Detect again</button><button className="px-3 py-1 bg-[#2f8f83] text-white" onClick={() => setOpen(false)}>Close</button></div>
      </div></div>}
  </>);
}
