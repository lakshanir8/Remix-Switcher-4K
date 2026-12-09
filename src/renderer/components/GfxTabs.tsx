import { useEffect, useRef, useState } from 'react';
import { obsCall, useStore, toggleMute } from '../store';
import { applyLogo, applyTicker, startClock, stopClock, updateClock, clockRunning, clockText, setShown, LOGO, TICKER, type LogoCfg, type TickerCfg, type ClockCfg, type Corner } from '../obs/gfx';
const load = <T,>(k: string, d: T): T => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } };
const btn = 'px-2 py-0.5 text-[11px] rounded-[2px] border border-[#0d1014] bg-[#cfd6e0] text-[#1f242c] hover:bg-white whitespace-nowrap';
const on = 'px-2 py-0.5 text-[11px] rounded-[2px] border border-[#0d1014] bg-[#e53935] text-white whitespace-nowrap';
const inp = 'bg-[#0e1013] border border-[#0d1014] text-[11px] text-[#e9edf2] px-1 py-0.5 min-w-0';
const Lab = ({ t, children }: { t: string; children: any }) => <label className="flex items-center gap-1 text-[11px] text-[#9fb0c4]">{t}{children}</label>;
const Corners = ({ v, set }: { v: Corner; set: (c: Corner) => void }) => <div className="flex gap-0.5">{(['TL', 'TR', 'BL', 'BR', 'C'] as Corner[]).map(c => <button key={c} onClick={() => set(c)} className={(v === c ? 'bg-[#3aa7c9] text-white' : 'bg-[#2a313b] text-[#cfd8e3]') + ' px-1.5 py-0.5 text-[10px] rounded-[2px]'}>{c}</button>)}</div>;
const Msg = ({ m }: { m: string }) => <div className="text-[11px] text-[#9fb0c4] truncate" title={m}>{m || ' '}</div>;

export function LogoTab() {
  const [c, setC] = useState<LogoCfg>(() => load('remix-logo', { file: '', corner: 'TR' as Corner, sizePct: 12, opacity: 100, margin: 40 })); const [shown, setShown_] = useState(false); const [m, setM] = useState(''); const ref = useRef<HTMLInputElement>(null);
  const up = (p: Partial<LogoCfg>) => { const n = { ...c, ...p }; setC(n); localStorage.setItem('remix-logo', JSON.stringify(n)); return n; };
  const ap = async (n: LogoCfg) => setM(await applyLogo(n));
  return <div className="h-full flex flex-col gap-1.5 justify-center">
    <div className="flex items-center gap-2 flex-wrap"><button className={btn} onClick={() => ref.current?.click()}>Choose image</button><input ref={ref} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const p = (window as any).remixFiles?.path?.(f) || (f as any).path; if (!p) return setM('Could not read the file path.'); ap(up({ file: p })); }} /><span className="text-[11px] text-[#cfd8e3] truncate max-w-[40%]" title={c.file}>{c.file ? c.file.split(/[\\/]/).pop() : 'no image'}</span>
      <Lab t="Corner"><Corners v={c.corner} set={k => ap(up({ corner: k }))} /></Lab></div>
    <div className="flex items-center gap-3 flex-wrap"><Lab t={'Size ' + c.sizePct + '%'}><input type="range" min={3} max={60} value={c.sizePct} onChange={e => up({ sizePct: +e.target.value })} onMouseUp={() => ap(c)} /></Lab><Lab t={'Opacity ' + c.opacity + '%'}><input type="range" min={10} max={100} value={c.opacity} onChange={e => up({ opacity: +e.target.value })} onMouseUp={() => ap(c)} /></Lab><Lab t="Margin"><input className={inp + ' w-12'} type="number" value={c.margin} onChange={e => up({ margin: +e.target.value })} onBlur={() => ap(c)} /></Lab></div>
    <div className="flex items-center gap-2"><button className={shown ? on : btn} onClick={async () => { const n = !shown; if (n) await ap(c); setM(await setShown(LOGO, n)); setShown_(n); }}>{shown ? 'ON AIR, click to hide' : 'SHOW LOGO'}</button><Msg m={m} /></div></div>;
}

export function TickerTab() {
  const { toggleOverlay, overlays } = useStore();
  const [c, setC] = useState<TickerCfg>(() => load('remix-ticker', { text: 'Welcome to the live show. Type your headline here.', size: 40, speed: 120, color: '#ffffff', bar: '#1b4f9c', top: false })); const [m, setM] = useState('');
  const up = (p: Partial<TickerCfg>) => { const n = { ...c, ...p }; setC(n); localStorage.setItem('remix-ticker', JSON.stringify(n)); return n; };
  const ap = async (n = c) => setM(await applyTicker(n));
  const live = !!overlays[TICKER];
  return <div className="h-full flex flex-col gap-1.5 justify-center">
    <div className="flex gap-1"><input className={inp + ' flex-1'} value={c.text} onChange={e => up({ text: e.target.value })} onKeyDown={e => e.key === 'Enter' && ap()} /><button className={btn} onClick={() => ap()}>Update</button></div>
    <div className="flex items-center gap-3 flex-wrap"><Lab t={'Speed ' + c.speed + ' px/s'}><input type="range" min={0} max={400} step={10} value={c.speed} onChange={e => up({ speed: +e.target.value })} onMouseUp={() => ap()} /></Lab><Lab t="Size"><input className={inp + ' w-12'} type="number" min={14} max={120} value={c.size} onChange={e => up({ size: +e.target.value })} onBlur={() => ap()} /></Lab><Lab t="Text"><input type="color" value={c.color} onChange={e => ap(up({ color: e.target.value }))} /></Lab><Lab t="Bar"><input type="color" value={c.bar} onChange={e => ap(up({ bar: e.target.value }))} /></Lab><button className={btn} onClick={() => ap(up({ top: !c.top }))}>{c.top ? 'Top' : 'Bottom'}</button></div>
    <div className="flex items-center gap-2"><button className={live ? on : btn} onClick={async () => { if (!live) await ap(); toggleOverlay(TICKER); }}>{live ? 'ON AIR, click to hide' : 'SHOW TICKER'}</button><Msg m={m} /></div></div>;
}

export function ClockTab() {
  useStore(s => s.rec); const [c, setC] = useState<ClockCfg>(() => load('remix-clock', { mode: 'time', h24: true, secs: true, offset: 0, target: '20:00', label: '', corner: 'TR' as Corner, size: 72 })); const [m, setM] = useState(''); const [, tick] = useState(0); const [live, setLive] = useState(clockRunning());
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 500); return () => clearInterval(t); }, []);
  const up = (p: Partial<ClockCfg>) => { const n = { ...c, ...p }; setC(n); localStorage.setItem('remix-clock', JSON.stringify(n)); updateClock(n); };
  const modes: [ClockCfg['mode'], string][] = [['time', 'Time of day'], ['countdown', 'Countdown to'], ['rec', 'REC time'], ['stream', 'Stream time']];
  return <div className="h-full flex flex-col gap-1.5 justify-center">
    <div className="flex items-center gap-3"><div className="font-mono text-[30px] leading-none text-[#e9edf2]">{clockText(c)}</div><div className="flex gap-0.5 flex-wrap">{modes.map(([k, l]) => <button key={k} onClick={() => up({ mode: k })} className={(c.mode === k ? 'bg-[#3aa7c9] text-white' : 'bg-[#2a313b] text-[#cfd8e3]') + ' px-1.5 py-0.5 text-[10px] rounded-[2px]'}>{l}</button>)}</div></div>
    <div className="flex items-center gap-3 flex-wrap">{c.mode === 'time' && <><Lab t="24h"><input type="checkbox" checked={c.h24} onChange={e => up({ h24: e.target.checked })} /></Lab><Lab t="Seconds"><input type="checkbox" checked={c.secs} onChange={e => up({ secs: e.target.checked })} /></Lab><Lab t="Hours offset"><input className={inp + ' w-12'} type="number" min={-12} max={14} step={0.5} value={c.offset} onChange={e => up({ offset: +e.target.value })} /></Lab></>}
      {c.mode === 'countdown' && <Lab t="Target time"><input className={inp} type="time" value={c.target} onChange={e => up({ target: e.target.value })} /></Lab>}
      <Lab t="Label"><input className={inp + ' w-20'} value={c.label} onChange={e => up({ label: e.target.value })} /></Lab><Lab t="Corner"><Corners v={c.corner} set={k => up({ corner: k })} /></Lab></div>
    <div className="flex items-center gap-2"><button className={live ? on : btn} onClick={async () => { if (live) { setM(await stopClock()); setLive(false); } else { setM(await startClock(c)); setLive(clockRunning()); } }}>{live ? 'ON AIR, click to hide' : 'SHOW ON PROGRAM'}</button><Msg m={m} /></div></div>;
}

const act = (i: string, a: string) => obsCall('TriggerMediaInputAction', { inputName: i, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_' + a });
export function MediaSlot({ input }: { input: string }) {
  const { preview, program } = useStore(); const ref = useRef<HTMLInputElement>(null);
  const [st, setSt] = useState<{ state: string; dur: number; pos: number }>({ state: '', dur: 0, pos: 0 }); const [loop, setLoop] = useState(true); const [vol, setVol] = useState(100); const [m, setM] = useState('');
  useEffect(() => { let a = true; const f = async () => { const r = await obsCall('GetMediaInputStatus', { inputName: input }); if (a && r.ok) setSt({ state: String(r.data.mediaState || '').replace('OBS_MEDIA_STATE_', ''), dur: r.data.mediaDuration || 0, pos: r.data.mediaCursor || 0 }); }; f(); const t = setInterval(f, 500); return () => { a = false; clearInterval(t); }; }, [input]);
  const t = (ms: number) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  return <div className="h-full flex flex-col gap-1.5 justify-center">
    <div className="flex items-center gap-1 flex-wrap"><b className="text-[12px] mr-1">{input}</b><button className={btn} onClick={() => ref.current?.click()}>Open file</button><input ref={ref} type="file" accept="video/*,audio/*,.mkv,.mov,.mp4,.mp3,.wav" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const p = (window as any).remixFiles?.path?.(f) || (f as any).path; if (!p) return setM('Could not read the file path.'); const r = await obsCall('SetInputSettings', { inputName: input, inputSettings: { local_file: p, is_local_file: true, close_when_inactive: false, looping: loop }, overlay: true }); setM(r.ok ? 'Loaded ' + f.name : 'OBS refused: ' + r.err); }} />
      <button className={btn} onClick={() => act(input, 'PLAY')}>Play</button><button className={btn} onClick={() => act(input, 'PAUSE')}>Pause</button><button className={btn} onClick={() => act(input, 'RESTART')}>Restart</button><button className={btn} onClick={() => act(input, 'STOP')}>Stop</button>
      <Lab t="Loop"><input type="checkbox" checked={loop} onChange={async e => { setLoop(e.target.checked); await obsCall('SetInputSettings', { inputName: input, inputSettings: { looping: e.target.checked }, overlay: true }); }} /></Lab></div>
    <div className="flex items-center gap-2 text-[11px] text-[#9fb0c4]"><span className="w-12">{st.state.toLowerCase() || '...'}</span><input className="flex-1" type="range" min={0} max={Math.max(1, st.dur)} value={st.pos} onChange={e => obsCall('SetMediaInputCursor', { inputName: input, mediaCursor: +e.target.value })} /><span>{t(st.pos)} / {t(st.dur)}</span></div>
    <div className="flex items-center gap-2 flex-wrap"><Lab t={'Volume ' + vol + '%'}><input type="range" min={0} max={100} value={vol} onChange={e => { setVol(+e.target.value); obsCall('SetInputVolume', { inputName: input, inputVolumeMul: Math.pow(+e.target.value / 100, 3) }); }} /></Lab><button className={btn} onClick={() => toggleMute(input)}>Mute</button><button className={btn} onClick={() => preview(input)}>TO PREVIEW</button><button className={btn} onClick={() => program(input)}>TO PROGRAM</button><Msg m={m} /></div></div>;
}
