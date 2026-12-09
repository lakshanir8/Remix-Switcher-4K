import { useEffect, useState } from 'react';
import { LENGTHS, SPEEDS, bufferStatus, startBuffer, stopBuffer, saveClip, playClip } from '../obs/replay';
// REPLAY tab (same menu as AUDIO MIXER, LOGO, TICKER). Uses OBS's Replay Buffer. Not tested on real OBS or Windows.
export function ReplayTab() {
  const [on, setOn] = useState<boolean | undefined>(undefined); const [len, setLen] = useState<number>(20); const [speed, setSpeed] = useState<number>(100);
  const [path, setPath] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { let a = true; const f = async () => { const s = await bufferStatus(); if (a) setOn(s); }; f(); const t = setInterval(f, 2000); return () => { a = false; clearInterval(t); }; }, []);
  const b = 'border border-[#0d1014] bg-[#2b323c] hover:bg-[#363f4b] disabled:opacity-40 text-[12px] px-3 h-[28px] whitespace-nowrap';
  const run = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } finally { setBusy(false); } };
  const replay = () => run(async () => { setMsg('Saving the last ' + len + ' s...'); const c = await saveClip(); if (!c.ok || !c.path) return setMsg(c.msg); setPath(c.path); setMsg(await playClip(c.path, speed)); });
  return (<div className="h-full flex flex-col gap-2" data-testid="replay-tab">
    <div className="flex items-center gap-2 flex-wrap">
      <span className={'inline-block h-[9px] w-[9px] rounded-full ' + (on ? 'bg-[#3be34b]' : 'bg-[#6b7684]')} title={on ? 'Replay buffer is recording' : 'Replay buffer is off'} />
      <span className="text-[12px]" data-testid="rp-state">{on === undefined ? 'No answer from OBS' : on ? 'Buffer ON' : 'Buffer OFF'}</span>
      <label className="text-[11px] text-[#9fb0c4]">Keep last <select className="border border-[#0d1014] bg-[#12161b] text-[12px] h-[26px] px-1" disabled={!!on} value={len} onChange={e => setLen(+e.target.value)} data-testid="rp-len">{LENGTHS.map(l => <option key={l} value={l}>{l} s</option>)}</select></label>
      {on ? <button className={b} disabled={busy} onClick={() => run(async () => { setMsg(await stopBuffer()); setOn(await bufferStatus()); })} data-testid="rp-stop">Stop buffer</button>
        : <button className={b + ' !bg-[#2f8f83]'} disabled={busy} onClick={() => run(async () => { setMsg(await startBuffer(len)); setOn(await bufferStatus()); })} data-testid="rp-start">Start buffer</button>}
    </div>
    <div className="flex items-center gap-2 flex-wrap">
      <button className={b + ' !h-[40px] !px-6 !text-[14px] !bg-[#c0392b]'} disabled={busy || !on} onClick={replay} data-testid="rp-go">INSTANT REPLAY</button>
      <div className="flex items-center gap-1 text-[11px] text-[#9fb0c4]">Speed {SPEEDS.map(s => <button key={s} className={b + (speed === s ? ' !bg-[#3aa7c9] text-white' : '')} onClick={() => setSpeed(s)} data-testid={'rp-speed-' + s}>{s === 100 ? 'Normal' : s + '%'}</button>)}</div>
      {path && <button className={b} disabled={busy} onClick={() => run(async () => setMsg(await playClip(path, speed)))} data-testid="rp-again">Play last clip again</button>}
    </div>
    <div className="text-[11px] text-[#cfd8e3]" data-testid="rp-msg">{msg || (on ? 'Press INSTANT REPLAY: saves the last seconds, loads them in scene "Replay" and puts it on Preview. You air it with CUT or AUTO.' : 'Start the buffer first. It keeps recording the last seconds in the background.')}</div>
    {path && <div className="text-[10px] text-[#8c97a8] truncate" title={path}>Last clip: {path}</div>}
    <div className="mt-auto text-[10px] text-[#8c97a8]">Uses OBS's own Replay Buffer and a media source, no plugin. Slow motion changes audio pitch (mute the clip if it sounds odd). Creates a scene "Replay" in OBS. Not tested on real OBS, Windows or hardware encoders; the buffer also needs OBS to be allowed to write to the disk.</div>
  </div>);
}
