import { useEffect, useRef, useState } from 'react';
import { obsCall, useStore, toggleMute, grab } from '../store';
import { applyText } from '../obs/gfx';
import { addJob, removeJob, clearDone, getJobs, subscribe, KINDS, TARGETS, describe, fmt, setNextUp, nextUpOn, type Kind } from '../obs/sched';
import { SCENE_NAMES } from '../obs/setup';
import { applyLogo, applyTicker, startClock, stopClock, updateClock, restartClock, clockRunning, pcRender, pcSize, type PC, type PCfg, setShown, LOGO, TICKER, type LogoCfg, type TickerCfg, type Corner } from '../obs/gfx';
const load = <T,>(k: string, d: T): T => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } };
const btn = 'px-2 py-0.5 text-[11px] rounded-[2px] border border-[#0d1014] bg-[#cfd6e0] text-[#1f242c] hover:bg-white whitespace-nowrap';
const on = 'px-2 py-0.5 text-[11px] rounded-[2px] border border-[#0d1014] bg-[#e53935] text-white whitespace-nowrap';
const inp = 'bg-[#0e1013] border border-[#0d1014] text-[11px] text-[#e9edf2] px-1 py-0.5 min-w-0';
const Lab = ({ t, children }: { t: string; children: any }) => <label className="flex items-center gap-1 text-[11px] text-[#9fb0c4]">{t}{children}</label>;
const Corners = ({ v, set }: { v: Corner; set: (c: Corner) => void }) => <div className="flex gap-0.5">{(['TL', 'TR', 'BL', 'BR', 'C'] as Corner[]).map(c => <button key={c} onClick={() => set(c)} className={(v === c ? 'bg-[#3aa7c9] text-white' : 'bg-[#2a313b] text-[#cfd8e3]') + ' px-1.5 py-0.5 text-[10px] rounded-[2px]'}>{c}</button>)}</div>;
const Msg = ({ m }: { m: string }) => <div className="text-[11px] text-[#9fb0c4] truncate" title={m}>{m || ' '}</div>;

// Small stand-in for the program frame: the real program picture (refreshed once a second) with the graphic drawn on top from the current settings.
function Mini({ children }: { children: (w: number) => any }) {
  const prog = useStore(s => s.prog); const [pic, setPic] = useState(''); const box = useRef<HTMLDivElement>(null); const [w, setW] = useState(230);
  useEffect(() => { let a = true; const f = async () => { const d = prog ? await grab(prog) : undefined; if (a && d) setPic(d); }; f(); const t = setInterval(f, 1000); return () => { a = false; clearInterval(t); }; }, [prog]);
  useEffect(() => { const o = new ResizeObserver(() => box.current && setW(box.current.clientWidth)); box.current && o.observe(box.current); return () => o.disconnect(); }, []);
  return <div ref={box} className="w-[38%] aspect-video shrink-0 self-center relative overflow-hidden bg-[#1b2530] border border-[#0d1014]" title="Preview of how it looks on the program frame">{pic && <img src={pic} className="absolute inset-0 w-full h-full object-cover opacity-80" />}{children(w)}<span className="absolute left-0 top-0 text-[9px] bg-black/60 px-1 text-[#9fb0c4]">PREVIEW</span></div>;
}
const Tpl = ({ list, pick }: { list: [string, () => void][]; pick: (i: number) => void }) => <div className="flex items-center gap-1 flex-wrap"><span className="text-[11px] text-[#9fb0c4]">Templates</span>{list.map(([n], i) => <button key={n} className={btn} onClick={() => pick(i)}>{n}</button>)}</div>;
const fileUrl = (p: string) => (blobs[p] || (p ? 'file:///' + p.replace(/\\/g, '/').replace(/^\//, '') : ''));
const blobs: Record<string, string> = {};

export function LogoTab() {
  const [c, setC] = useState<LogoCfg>(() => load('remix-logo', { file: '', corner: 'TR' as Corner, sizePct: 12, opacity: 100, margin: 40 })); const [shown, setShown_] = useState(false); const [m, setM] = useState(''); const ref = useRef<HTMLInputElement>(null);
  const up = (p: Partial<LogoCfg>) => { const n = { ...c, ...p }; setC(n); localStorage.setItem('remix-logo', JSON.stringify(n)); return n; };
  const ap = async (n: LogoCfg) => setM(await applyLogo(n));
  const LT: [string, Partial<LogoCfg>][] = [['Corner bug', { corner: 'TR', sizePct: 10, opacity: 100, margin: 40 }], ['Faded watermark', { corner: 'BR', sizePct: 14, opacity: 40, margin: 30 }], ['Bottom left', { corner: 'BL', sizePct: 12, opacity: 90, margin: 50 }], ['Big centre', { corner: 'C', sizePct: 40, opacity: 30, margin: 0 }]];
  const src = fileUrl(c.file);
  return <div className="h-full flex gap-2 min-h-0"><Mini>{() => src ? <img src={src} style={{ position: 'absolute', width: c.sizePct + '%', opacity: c.opacity / 100, ...(c.corner.includes('L') ? { left: c.margin / 19.2 + '%' } : c.corner.includes('R') ? { right: c.margin / 19.2 + '%' } : { left: (50 - c.sizePct / 2) + '%' }), ...(c.corner.includes('T') ? { top: c.margin / 10.8 + '%' } : c.corner.includes('B') ? { bottom: c.margin / 10.8 + '%' } : { top: '50%', transform: 'translateY(-50%)' }) }} /> : <div className="absolute inset-0 flex items-center justify-center text-[10px] text-[#9fb0c4]">choose an image</div>}</Mini><div className="flex-1 min-w-0 flex flex-col gap-1 justify-center overflow-y-auto">
    <Tpl list={LT.map(x => [x[0], () => {}])} pick={i => { const n = up(LT[i][1]); if (n.file) ap(n); }} />
    <div className="flex items-center gap-2 flex-wrap"><button className={btn} onClick={() => ref.current?.click()}>Choose image</button><input ref={ref} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const p = (window as any).remixFiles?.path?.(f) || (f as any).path; if (!p) return setM('Could not read the file path.'); blobs[p] = URL.createObjectURL(f); ap(up({ file: p })); }} /><span className="text-[11px] text-[#cfd8e3] truncate max-w-[40%]" title={c.file}>{c.file ? c.file.split(/[\\/]/).pop() : 'no image'}</span>
      <Lab t="Corner"><Corners v={c.corner} set={k => ap(up({ corner: k }))} /></Lab></div>
    <div className="flex items-center gap-3 flex-wrap"><Lab t={'Size ' + c.sizePct + '%'}><input type="range" min={3} max={60} value={c.sizePct} onChange={e => up({ sizePct: +e.target.value })} onMouseUp={() => ap(c)} /></Lab><Lab t={'Opacity ' + c.opacity + '%'}><input type="range" min={10} max={100} value={c.opacity} onChange={e => up({ opacity: +e.target.value })} onMouseUp={() => ap(c)} /></Lab><Lab t="Margin"><input className={inp + ' w-12'} type="number" value={c.margin} onChange={e => up({ margin: +e.target.value })} onBlur={() => ap(c)} /></Lab></div>
    <div className="flex items-center gap-2"><button className={shown ? on : btn} onClick={async () => { const n = !shown; if (n) await ap(c); setM(await setShown(LOGO, n)); setShown_(n); }}>{shown ? 'ON AIR, click to hide' : 'SHOW LOGO'}</button><Msg m={m} /></div></div></div>;
}

export function TickerTab() {
  const { toggleOverlay, overlays } = useStore();
  const [c, setC] = useState<TickerCfg>(() => load('remix-ticker', { text: 'Welcome to the live show. Type your headline here.', size: 40, speed: 120, color: '#ffffff', bar: '#1b4f9c', top: false })); const [m, setM] = useState('');
  const up = (p: Partial<TickerCfg>) => { const n = { ...c, ...p }; setC(n); localStorage.setItem('remix-ticker', JSON.stringify(n)); return n; };
  const ap = async (n = c) => setM(await applyTicker(n));
  const live = !!overlays[TICKER];
  const TT: [string, Partial<TickerCfg>][] = [['News blue', { color: '#ffffff', bar: '#1b4f9c', size: 40, speed: 120, top: false }], ['Sport red', { color: '#ffffff', bar: '#b71c1c', size: 44, speed: 160, top: false }], ['Dark minimal', { color: '#e9edf2', bar: '#111111', size: 34, speed: 100, top: true }], ['Alert yellow', { color: '#111111', bar: '#f2c200', size: 42, speed: 140, top: false }]];
  return <div className="h-full flex gap-2 min-h-0"><Mini>{w => { const k = w / 1920, bh = c.size * 1.6 * k, dur = c.speed > 0 ? (1920 + c.text.length * c.size * 0.55) / c.speed : 0; return <div style={{ position: 'absolute', left: 0, right: 0, height: bh, background: c.bar, overflow: 'hidden', [c.top ? 'top' : 'bottom']: 0 }}><style>{'@keyframes remixtk{from{transform:translateX(100%)}to{transform:translateX(-100%)}}'}</style><div style={{ whiteSpace: 'nowrap', color: c.color, fontWeight: 700, fontFamily: 'Arial, sans-serif', fontSize: c.size * k, lineHeight: bh + 'px', paddingLeft: c.speed > 0 ? 0 : 8 * k, display: 'inline-block', animation: dur ? `remixtk ${dur}s linear infinite` : undefined }}>{c.text}</div></div>; }}</Mini><div className="flex-1 min-w-0 flex flex-col gap-1 justify-center overflow-y-auto">
    <Tpl list={TT.map(x => [x[0], () => {}])} pick={i => ap(up(TT[i][1]))} />
    <div className="flex gap-1"><input className={inp + ' flex-1'} value={c.text} onChange={e => up({ text: e.target.value })} onKeyDown={e => e.key === 'Enter' && ap()} /><button className={btn} onClick={() => ap()}>Update</button></div>
    <div className="flex items-center gap-3 flex-wrap"><Lab t={'Speed ' + c.speed + ' px/s'}><input type="range" min={0} max={400} step={10} value={c.speed} onChange={e => up({ speed: +e.target.value })} onMouseUp={() => ap()} /></Lab><Lab t="Size"><input className={inp + ' w-12'} type="number" min={14} max={120} value={c.size} onChange={e => up({ size: +e.target.value })} onBlur={() => ap()} /></Lab><Lab t="Text"><input type="color" value={c.color} onChange={e => ap(up({ color: e.target.value }))} /></Lab><Lab t="Bar"><input type="color" value={c.bar} onChange={e => ap(up({ bar: e.target.value }))} /></Lab><button className={btn} onClick={() => ap(up({ top: !c.top }))}>{c.top ? 'Top' : 'Bottom'}</button></div>
    <div className="flex items-center gap-2"><button className={live ? on : btn} onClick={async () => { if (!live) await ap(); toggleOverlay(TICKER); }}>{live ? 'ON AIR, click to hide' : 'SHOW TICKER'}</button><Msg m={m} /></div></div></div>;
}

const DEFPC: PC = { type: 'clock', offset: 0, h24: true, start: '20:00:00', end: '', inverted: false, prec: 'sec' };
function PCEdit({ c, up, name }: { c: PC; up: (p: Partial<PC>) => void; name: string }) {
  return <div className="flex-1 min-w-0 flex flex-col gap-1 text-[11px]"><b className="text-[11px] text-[#cfd8e3]">{name}</b>
    <select className={inp} value={c.type} onChange={e => up({ type: e.target.value as PC['type'] })}><option value="clock">Clock</option><option value="event">Event</option><option value="rec">Recording</option><option value="stream">Streaming</option></select>
    {c.type === 'clock' && <div className="flex gap-1 items-center flex-wrap"><Lab t="24h"><input type="checkbox" checked={c.h24} onChange={e => up({ h24: e.target.checked })} /></Lab><Lab t="Offset h"><input className={inp + ' w-11'} type="number" min={-12} max={14} step={0.5} value={c.offset} onChange={e => up({ offset: +e.target.value })} /></Lab></div>}
    {c.type === 'event' && <div className="flex gap-1 items-center flex-wrap"><Lab t="Start"><input className={inp + ' w-[88px]'} type="time" step={1} value={c.start} onChange={e => up({ start: e.target.value })} /></Lab><Lab t="End"><input className={inp + ' w-[88px]'} type="time" step={1} value={c.end} onChange={e => up({ end: e.target.value })} /></Lab></div>}
    <div className="flex gap-1 items-center flex-wrap"><Lab t="Inverted"><input type="checkbox" checked={c.inverted} onChange={e => up({ inverted: e.target.checked })} /></Lab><select className={inp} value={c.prec} onChange={e => up({ prec: e.target.value as PC['prec'] })}><option value="min">Minutes</option><option value="sec">Seconds</option><option value="frac">Fractions</option></select></div></div>;
}
export function ClockTab() {
  const [c, setC] = useState<PCfg>(() => { const d: PCfg = { a: { ...DEFPC }, b: { ...DEFPC, type: 'event', prec: 'sec' }, corner: 'TR', show: [true, true] }; try { const o = JSON.parse(localStorage.getItem('remix-pclocks') || '{}'); return { ...d, ...o, a: { ...d.a, ...o.a }, b: { ...d.b, ...o.b } }; } catch { return d; } });
  const [m, setM] = useState(''); const [, tick] = useState(0); const [live, setLive] = useState(clockRunning());
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 100); return () => clearInterval(t); }, []);
  const set = (n: PCfg) => { setC(n); localStorage.setItem('remix-pclocks', JSON.stringify(n)); updateClock(n); if (live) restartClock(n); };
  const L = [c.show[0] && c.a, c.show[1] && c.b].filter(Boolean) as PC[];
  return <div className="h-full flex gap-2 min-h-0"><Mini>{w => { const k = w / 1920, inv = !!L[0]?.inverted; return <div style={{ position: 'absolute', background: inv ? '#fff' : '#000', textAlign: 'center', fontFamily: 'Consolas, monospace', fontWeight: 700, padding: 6 * k, ...(c.corner.includes('L') ? { left: 30 * k } : c.corner.includes('R') ? { right: 30 * k } : { left: '50%', transform: 'translateX(-50%)' }), ...(c.corner.includes('T') ? { top: 30 * k } : c.corner.includes('B') ? { bottom: 30 * k } : { top: '35%' }) }}>{L.map((x, i) => { const r = pcRender(x); return <div key={i} style={{ fontSize: pcSize(x) * k, lineHeight: 1.1, color: r.color || (inv ? '#000' : '#fff') }}>{r.text}</div>; })}</div>; }}</Mini>
    <div className="flex-1 min-w-0 flex flex-col gap-1 justify-center"><div className="flex gap-2"><div className="flex-1 min-w-0"><Lab t="Top"><input type="checkbox" checked={c.show[0]} onChange={e => set({ ...c, show: [e.target.checked, c.show[1]] })} /></Lab><PCEdit name="Clock 1 (top)" c={c.a} up={p => set({ ...c, a: { ...c.a, ...p } })} /></div><div className="flex-1 min-w-0"><Lab t="Bottom"><input type="checkbox" checked={c.show[1]} onChange={e => set({ ...c, show: [c.show[0], e.target.checked] })} /></Lab><PCEdit name="Clock 2 (bottom)" c={c.b} up={p => set({ ...c, b: { ...c.b, ...p } })} /></div></div>
      <div className="flex items-center gap-2 flex-wrap"><Corners v={c.corner} set={k => set({ ...c, corner: k })} /><button className={live ? on : btn} onClick={async () => { if (live) { setM(await stopClock()); setLive(false); } else { setM(await startClock(c)); setLive(clockRunning()); } }}>{live ? 'ON AIR, hide' : 'SHOW ON PROGRAM'}</button><Msg m={m} /></div></div></div>;
}

const act = (i: string, a: string) => obsCall('TriggerMediaInputAction', { inputName: i, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_' + a });
export function MediaSlot({ input }: { input: string }) {
  const { preview, program } = useStore(); const ref = useRef<HTMLInputElement>(null);
  const [st, setSt] = useState<{ state: string; dur: number; pos: number }>({ state: '', dur: 0, pos: 0 }); const [loop, setLoop] = useState(true); const [vol, setVol] = useState(100); const [m, setM] = useState('');
  useEffect(() => { let a = true; const f = async () => { const r = await obsCall('GetMediaInputStatus', { inputName: input }); if (a && r.ok) setSt({ state: String(r.data.mediaState || '').replace('OBS_MEDIA_STATE_', ''), dur: r.data.mediaDuration || 0, pos: r.data.mediaCursor || 0 }); }; f(); const t = setInterval(f, 500); return () => { a = false; clearInterval(t); }; }, [input]);
  const t = (ms: number) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const [pic, setPic] = useState('');
  useEffect(() => { let a = true, busy = false; const f = async () => { if (busy) return; busy = true; const d = await grab(input); busy = false; if (a) setPic(d || ''); }; f(); const t = setInterval(f, 250); return () => { a = false; clearInterval(t); }; }, [input]);
  return <div className="h-full flex gap-2 min-h-0"><div className="h-full aspect-video shrink-0 bg-black border border-[#0d1014] flex items-center justify-center overflow-hidden">{pic ? <img src={pic} className="w-full h-full object-contain" /> : <span className="text-[10px] text-[#4d596a] text-center px-1">no picture yet. Open a file and press Play.</span>}</div><div className="flex-1 min-w-0 flex flex-col gap-1 justify-center overflow-y-auto">
    <div className="flex items-center gap-1 flex-wrap"><b className="text-[12px] mr-1">{input}</b><button className={btn} onClick={() => ref.current?.click()}>Open file</button><input ref={ref} type="file" accept="video/*,audio/*,.mkv,.mov,.mp4,.mp3,.wav" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const p = (window as any).remixFiles?.path?.(f) || (f as any).path; if (!p) return setM('Could not read the file path.'); const r = await obsCall('SetInputSettings', { inputName: input, inputSettings: { local_file: p, is_local_file: true, close_when_inactive: false, looping: loop }, overlay: true }); setM(r.ok ? 'Loaded ' + f.name : 'OBS refused: ' + r.err); }} />
      <button className={btn} onClick={() => act(input, 'PLAY')}>Play</button><button className={btn} onClick={() => act(input, 'PAUSE')}>Pause</button><button className={btn} onClick={() => act(input, 'RESTART')}>Restart</button><button className={btn} onClick={() => act(input, 'STOP')}>Stop</button>
      <Lab t="Loop"><input type="checkbox" checked={loop} onChange={async e => { setLoop(e.target.checked); await obsCall('SetInputSettings', { inputName: input, inputSettings: { looping: e.target.checked }, overlay: true }); }} /></Lab></div>
    <div className="flex items-center gap-2 text-[11px] text-[#9fb0c4]"><span className="w-12">{st.state.toLowerCase() || '...'}</span><input className="flex-1" type="range" min={0} max={Math.max(1, st.dur)} value={st.pos} onChange={e => obsCall('SetMediaInputCursor', { inputName: input, mediaCursor: +e.target.value })} /><span>{t(st.pos)} / {t(st.dur)}</span></div>
    <div className="flex items-center gap-2 flex-wrap"><Lab t={'Volume ' + vol + '%'}><input type="range" min={0} max={100} value={vol} onChange={e => { setVol(+e.target.value); obsCall('SetInputVolume', { inputName: input, inputVolumeMul: Math.pow(+e.target.value / 100, 3) }); }} /></Lab><button className={btn} onClick={() => toggleMute(input)}>Mute</button><button className={btn} onClick={() => preview(input)}>TO PREVIEW</button><button className={btn} onClick={() => program(input)}>TO PROGRAM</button><Msg m={m} /></div></div></div>;
}

export function SchedulerTab() {
  const [, tick] = useState(0); useEffect(() => subscribe(() => tick(x => x + 1)), []); useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  const [kind, setKind] = useState<Kind>('take'); const [scene, setScene] = useState<string>(SCENE_NAMES[0]); const [tgt, setTgt] = useState(TARGETS[1]); const [time, setTime] = useState(() => { const d = new Date(Date.now() + 120000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':00'; }); const [label, setLabel] = useState(''); const [nu, setNu] = useState(nextUpOn()); const [m, setM] = useState('');
  const arg = kind === 'take' ? scene : kind === 'show' || kind === 'hide' ? tgt : '';
  const add = (at: number) => addJob({ at, kind, arg, label });
  const atTime = () => { const [h, mi, se] = time.split(':').map(Number); const d = new Date(); d.setHours(h, mi, se || 0, 0); if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1); add(d.getTime()); };
  const jobs = getJobs();
  return <div className="h-full flex gap-2 min-h-0"><div className="w-[48%] flex flex-col gap-1.5 justify-center">
    <div className="flex gap-1 flex-wrap"><select className={inp} value={kind} onChange={e => setKind(e.target.value as Kind)}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {kind === 'take' && <select className={inp} value={scene} onChange={e => setScene(e.target.value)}>{SCENE_NAMES.map(n => <option key={n}>{n}</option>)}</select>}
      {(kind === 'show' || kind === 'hide') && <select className={inp} value={tgt} onChange={e => setTgt(e.target.value)}>{TARGETS.map(n => <option key={n}>{n}</option>)}</select>}
      <input className={inp + ' w-24'} placeholder="label" value={label} onChange={e => setLabel(e.target.value)} /></div>
    <div className="flex gap-1 flex-wrap items-center"><input className={inp} type="time" step={1} value={time} onChange={e => setTime(e.target.value)} /><button className={btn} onClick={atTime}>Add at time</button>{[10, 60, 300].map(s => <button key={s} className={btn} onClick={() => add(Date.now() + s * 1000)}>in {s >= 60 ? s / 60 + ' min' : s + ' s'}</button>)}</div>
    <div className="flex gap-2 items-center"><Lab t="Next-up overlay"><input type="checkbox" checked={nu} onChange={async e => { setNu(e.target.checked); setM(await setNextUp(e.target.checked)); }} /></Lab><button className={btn} onClick={clearDone}>Clear finished</button></div>
    <Msg m={m || 'Runs while this app is open. Needs OBS connected.'} /></div>
    <div className="flex-1 min-w-0 overflow-auto bg-[#12151a] border border-[#0d1014] p-1 text-[11px]">{jobs.length ? jobs.map(j => <div key={j.id} className={'flex items-center gap-1 ' + (j.done ? 'text-[#6b7686]' : 'text-[#e9edf2]')}><span className="font-mono">{fmt(j.at)}</span><span className="flex-1 truncate">{describe(j)}</span><span className="text-[10px]">{j.done ? j.result : 'in ' + Math.max(0, Math.round((j.at - Date.now()) / 1000)) + 's'}</span><button className="text-[#e57373]" onClick={() => removeJob(j.id)}>x</button></div>) : 'No jobs yet'}</div></div>;
}

function TextOverlay({ name, def }: { name: string; def: { l1: string; l2: string; fg: string; bg: string; corner: Corner } }) {
  const { toggleOverlay, overlays } = useStore(); const key = 'remix-ov-' + name;
  const [c, setC] = useState(() => load(key, def)); const [m, setM] = useState('');
  const up = (p: Partial<typeof c>) => { const n = { ...c, ...p }; setC(n); localStorage.setItem(key, JSON.stringify(n)); return n; };
  const ap = async (n = c) => setM(await applyText(name, n.l2 ? n.l1 + '\n' + n.l2 : n.l1, { corner: n.corner, size: 44, fg: n.fg, bg: n.bg }));
  const live = !!overlays[name];
  return <div className="flex-1 min-w-0 flex gap-2 min-h-0"><Mini>{w => { const k = w / 1920; return <div style={{ position: 'absolute', ...(c.corner.includes('L') ? { left: 60 * k } : { right: 60 * k }), ...(c.corner.includes('T') ? { top: 60 * k } : { bottom: 60 * k }), background: c.bg, color: c.fg, fontWeight: 700, fontFamily: 'Arial', fontSize: 44 * k, lineHeight: 1.2, padding: 4 * k, whiteSpace: 'pre' }}>{c.l2 ? c.l1 + '\n' + c.l2 : c.l1}</div>; }}</Mini>
    <div className="flex-1 min-w-0 flex flex-col gap-1 justify-center"><b className="text-[12px]">{name}</b>
      <input className={inp} value={c.l1} onChange={e => up({ l1: e.target.value })} onKeyDown={e => e.key === 'Enter' && ap()} /><input className={inp} value={c.l2} placeholder="second line (optional)" onChange={e => up({ l2: e.target.value })} onKeyDown={e => e.key === 'Enter' && ap()} />
      <div className="flex gap-1 items-center flex-wrap"><Lab t="Text"><input type="color" value={c.fg} onChange={e => ap(up({ fg: e.target.value }))} /></Lab><Lab t="Back"><input type="color" value={c.bg} onChange={e => ap(up({ bg: e.target.value }))} /></Lab><Corners v={c.corner} set={k => ap(up({ corner: k }))} /></div>
      <div className="flex gap-1 items-center"><button className={btn} onClick={() => ap()}>Update</button><button className={live ? on : btn} onClick={async () => { if (!live) await ap(); toggleOverlay(name); }}>{live ? 'ON AIR, hide' : 'SHOW'}</button></div><Msg m={m} /></div></div>;
}
export const OverlayTab = () => <div className="h-full flex gap-2 min-h-0"><TextOverlay name="Lower third" def={{ l1: 'Guest Name', l2: 'Title or company', fg: '#ffffff', bg: '#1b4f9c', corner: 'BL' }} /><TextOverlay name="Score" def={{ l1: 'HOME 0 - 0 AWAY', l2: '', fg: '#ffffff', bg: '#b71c1c', corner: 'TL' }} /></div>;

import { FILTERS, defaults, applyFilter, readState } from '../obs/filters';
const FIN = ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer'];
export function FiltersTab() {
  const [src, setSrc] = useState(FIN[0]); const [f, setF] = useState(FILTERS[0].id); const [m, setM] = useState('');
  const key = (s: string) => 'remix-flt-' + s;
  const [vals, setVals] = useState<Record<string, Record<string, number>>>({}); const [en, setEn] = useState<Record<string, boolean>>({});
  useEffect(() => { let a = true; try { setVals(JSON.parse(localStorage.getItem(key(src)) || '{}')); } catch { setVals({}); } readState(src).then(s => a && setEn(s)); return () => { a = false; }; }, [src]);
  const def = FILTERS.find(x => x.id === f)!; const v = { ...defaults(def), ...(vals[f] || {}) };
  const push = async (id: string, on: boolean, nv: Record<string, number>) => { const d = FILTERS.find(x => x.id === id)!; setM(await applyFilter(src, d, on, nv)); };
  const setV = (k: string, x: number) => { const nv = { ...v, [k]: x }; const all = { ...vals, [f]: nv }; setVals(all); localStorage.setItem(key(src), JSON.stringify(all)); if (en[f]) push(f, true, nv); };
  const toggle = async (on: boolean) => { setEn({ ...en, [f]: on }); await push(f, on, v); };
  const reset = async () => { const d = defaults(def); const all = { ...vals, [f]: d }; setVals(all); localStorage.setItem(key(src), JSON.stringify(all)); if (en[f]) push(f, true, d); };
  return <div className="h-full flex gap-2 min-h-0"><div className="w-[34%] flex flex-col gap-1 justify-center"><Lab t="Input"><select className={inp + ' flex-1'} value={src} onChange={e => setSrc(e.target.value)}>{FIN.map(n => <option key={n}>{n}</option>)}</select></Lab>
    <div className="flex flex-col gap-0.5 overflow-y-auto">{FILTERS.map(x => <button key={x.id} onClick={() => setF(x.id)} className={'text-left px-1.5 py-0.5 text-[11px] rounded-[2px] ' + (f === x.id ? 'bg-[#3aa7c9] text-white' : 'bg-[#2a313b] text-[#cfd8e3]')}>{en[x.id] ? '● ' : '○ '}{x.label}</button>)}</div></div>
    <div className="flex-1 min-w-0 flex flex-col gap-1 justify-center overflow-y-auto"><div className="flex items-center gap-2"><button className={en[f] ? on : btn} onClick={() => toggle(!en[f])}>{en[f] ? 'ON, click to switch off' : 'SWITCH ON'}</button><button className={btn} onClick={reset}>Reset values</button><Msg m={m} /></div>
      {def.ctl.map(c => <div key={c.key} className="flex items-center gap-2 text-[11px] text-[#9fb0c4]"><span className="w-20">{c.label}</span><input className="flex-1" type="range" min={c.min} max={c.max} step={c.step} value={v[c.key]} onChange={e => setV(c.key, +e.target.value)} /><span className="w-10 text-right text-[#e9edf2]">{v[c.key]}</span></div>)}</div></div>;
}

import * as PL from '../obs/playlist';
export function PlaylistTab() {
  const [, t] = useState(0); useEffect(() => PL.subscribe(() => t(x => x + 1)), []); const s = PL.state(); const ref = useRef<HTMLInputElement>(null); const [m, setM] = useState('');
  return <div className="h-full flex gap-2 min-h-0"><div className="flex-1 min-w-0 overflow-auto bg-[#12151a] border border-[#0d1014] p-1 text-[11px]">{s.items.length ? s.items.map((it, i) => <div key={i} className={'flex items-center gap-1 ' + (s.idx === i ? 'text-[#4fc3f7]' : 'text-[#e9edf2]')}><span className="w-4">{s.idx === i ? '▶' : i + 1}</span><span className="flex-1 truncate" title={it.path}>{it.name}</span><input className={inp + ' w-12'} type="number" min={0} value={it.secs} title="seconds to show (0 = until the file ends)" onChange={e => PL.setSecs(i, +e.target.value)} /><button onClick={() => PL.move(i, -1)}>↑</button><button onClick={() => PL.move(i, 1)}>↓</button><button className="text-[#e57373]" onClick={() => PL.remove(i)}>x</button></div>) : 'No files yet. Press Add files.'}</div>
    <div className="w-[34%] flex flex-col gap-1 justify-center"><input ref={ref} type="file" multiple accept="video/*,audio/*,.mkv,.mov,.mp4,.mp3,.wav" className="hidden" onChange={e => { for (const f of Array.from(e.target.files || [])) { const p = (window as any).remixFiles?.path?.(f) || (f as any).path; if (p) PL.add({ path: p, name: f.name, secs: 0 }); else setM('Could not read a file path.'); } e.target.value = ''; }} />
      <div className="flex gap-1 flex-wrap"><button className={btn} onClick={() => ref.current?.click()}>Add files</button><button className={s.running ? on : btn} onClick={async () => setM(s.running ? (PL.stop(), 'Stopped.') : await PL.play())}>{s.running ? 'STOP' : 'PLAY'}</button><button className={btn} onClick={PL.next}>Next</button></div>
      <Lab t="Loop"><input type="checkbox" checked={s.loop} onChange={e => PL.setLoop(e.target.checked)} /></Lab><Msg m={m || 'Plays through the Media Sequencer input. Seconds 0 = until the file ends.'} /></div></div>;
}

// Round trip: take the preview to program with transition 1, hold, then go back to the old program with transition 2.
const TR2 = ['Cut', 'Fade', 'Slide', 'Swipe', 'Stinger', 'Luma Wipe'];
export function DualTake() {
  const [a, setA] = useState('Slide'); const [b, setB] = useState('Fade'); const [hold, setHold] = useState(5); const [m, setM] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => { const st = useStore.getState() as any; if (!st.prev || !st.prog) return setM('Need a preview and a program.'); setBusy(true); const back = st.prog; setM('Taking ' + st.prev + ' with ' + a + '...');
    st.setTrans(a); await new Promise(r => setTimeout(r, 200)); st.mix(); await new Promise(r => setTimeout(r, hold * 1000 + (st.rate || 500)));
    setM('Going back to ' + back + ' with ' + b + '...'); st.preview(back); st.setTrans(b); await new Promise(r => setTimeout(r, 300)); st.mix(); setBusy(false); setM('Done.'); };
  return <div className="flex flex-col gap-2 p-2 text-[12px] text-[#cfd8e3]"><b>Dual take (round trip)</b>
    <div className="flex gap-2 items-center flex-wrap"><Lab t="Go with"><select className={inp} value={a} onChange={e => setA(e.target.value)}>{TR2.map(x => <option key={x}>{x}</option>)}</select></Lab><Lab t="Hold seconds"><input className={inp + ' w-12'} type="number" min={1} value={hold} onChange={e => setHold(+e.target.value)} /></Lab><Lab t="Come back with"><select className={inp} value={b} onChange={e => setB(e.target.value)}>{TR2.map(x => <option key={x}>{x}</option>)}</select></Lab></div>
    <div className="flex gap-2 items-center"><button className={busy ? on : btn} disabled={busy} onClick={go}>TAKE ROUND TRIP</button><Msg m={m || 'Takes Preview to Program, waits, then returns to the old Program.'} /></div></div>;
}
