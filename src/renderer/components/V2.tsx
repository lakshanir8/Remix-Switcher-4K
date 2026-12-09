import { useEffect, useState } from 'react';
import { useStore, useLevels, INPUTS, MEDIA, TRANSITIONS, grab } from '../store';
import { OVERLAYS } from '../obs/setup';
import { sceneToStock, stockVideoUrl } from '../stock';
import { Feed } from './Feed';
import TopTools from './TopTools';

// V2 (UI test variant): layout after a classic 4-bus switcher. Every block is wired to OBS through the same store as V1.
const SRC = [...INPUTS, ...MEDIA] as string[];
const SHORT: Record<string, string> = { 'Input 1': '1', 'Input 2': '2', 'Input 3': '3', 'Input 4': '4', 'Media Clip': 'CLIP', 'Media Sequencer': 'SEQ' };
const pnl = 'bg-[#20262e] border border-[#11151a] rounded-[2px]';
const key = 'h-full w-full rounded-[2px] border border-[#11151a] text-[11px] font-bold bg-gradient-to-b from-[#d5dbe3] to-[#a9b2bf] text-[#1f242c] hover:from-white';
const hhmmss = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
function useNow(on = true) { const [n, set] = useState(Date.now()); useEffect(() => { if (!on) return; const t = setInterval(() => set(Date.now()), 500); return () => clearInterval(t); }, [on]); return n; }
const Thumb = ({ name, cls = '' }: { name: string; cls?: string }) => { const s = sceneToStock[name]; return s ? <video src={stockVideoUrl(s)} autoPlay loop muted className={'w-full h-full object-cover ' + cls} /> : <div className="w-full h-full bg-[#12151a]" />; };

function Browser() {
  const { trans, setTrans, prev, prog, preview, overlays, toggleOverlay } = useStore();
  const [tab, setTab] = useState<'ALL' | 'TRANSITIONS' | 'SOURCES' | 'GRAPHICS'>('ALL');
  const show = (t: string) => tab === 'ALL' || tab === t;
  const hd = (t: string) => <div className="col-span-full text-[9px] font-bold tracking-wider text-[#8c97a8] border-b border-[#11151a] pt-0.5">{t}</div>;
  return (
    <div className={pnl + ' flex flex-col min-h-0 min-w-0 w-full h-full'}>
      <div className="flex text-[10px] font-bold tracking-wider text-[#aeb7c4] border-b border-[#11151a] shrink-0">
        {(['ALL', 'SOURCES', 'TRANSITIONS', 'GRAPHICS'] as const).map(t => <button key={t} onClick={() => setTab(t)} className={'px-3 py-1 ' + (tab === t ? 'bg-[#2f8f83] text-white' : 'hover:bg-[#2b313b]')}>{t}</button>)}
        <span className="flex-1" /><span className="px-2 py-1 text-[#8c97a8] whitespace-nowrap">click = to preview</span>
      </div>
      <div className="flex-1 min-h-0 overflow-auto p-1.5 grid gap-1.5 content-start" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(100px,1fr))' }}>
        {show('SOURCES') && hd('SOURCES')}
        {show('SOURCES') && SRC.map(n => <button key={n} onClick={() => preview(n)} className={'text-left rounded-[2px] overflow-hidden border-2 ' + (prog === n ? 'border-[#e53935]' : prev === n ? 'border-[#f2ba36]' : 'border-[#11151a]')}><div className="aspect-video"><Thumb name={n} /></div><div className="px-1 py-0.5 text-[10px] bg-[#2b313b] text-[#cfd6e0] truncate">{n}</div></button>)}
        {show('TRANSITIONS') && hd('TRANSITIONS')}
        {show('TRANSITIONS') && TRANSITIONS.map(([n, l]) => <button key={n} onClick={() => setTrans(n)} className={'rounded-[2px] border-2 aspect-video flex items-center justify-center text-[12px] font-bold ' + (trans === n ? 'border-[#f2ba36] text-[#f2ba36] bg-[#2b313b]' : 'border-[#11151a] text-[#cfd6e0] bg-[#1b1f26]')}>{l}</button>)}
        {show('GRAPHICS') && hd('GRAPHICS AND TITLES')}
        {show('GRAPHICS') && OVERLAYS.map(n => <button key={n} onClick={() => toggleOverlay(n)} className={'rounded-[2px] border-2 aspect-video flex flex-col items-center justify-center text-[12px] font-bold ' + (overlays[n] ? 'border-[#e53935] text-white bg-[#5a2323]' : 'border-[#11151a] text-[#cfd6e0] bg-[#1b1f26]')}>{n}<span className="text-[9px] font-normal">{overlays[n] ? 'ON AIR' : 'off'}</span></button>)}
      </div>
    </div>
  );
}

function Master() {
  const { faders, setVolume } = useStore(); const lv = useLevels(s => s.lv['Input 1'] || 0); const f = faders['Master'] ?? 1;
  return (
    <div className={pnl + ' w-full h-full flex flex-col items-center py-1 gap-1'}>
      <span className="text-[8px] font-bold text-[#aeb7c4]">MASTER</span>
      <div className="flex-1 min-h-0 flex gap-1">
        <input type="range" min={0} max={1} step={0.01} value={f} onChange={e => setVolume('Master', +e.target.value)} className="accent-[#9fb3c8]" style={{ writingMode: 'vertical-lr', direction: 'rtl', width: 12 }} />
        <div className="w-2 bg-[#0e1013] border border-[#11151a] flex items-end"><div className="w-full bg-gradient-to-t from-[#3fae5a] via-[#e6c53a] to-[#e53935]" style={{ height: Math.min(100, lv * 140) + '%' }} /></div>
      </div>
      <span className="text-[8px] text-[#8c97a8]">L R</span>
    </div>
  );
}

function Monitors() {
  const s = useStore();
  return (
    <div className="w-full h-full flex flex-col gap-1 bg-[#11151a] p-1 rounded-[2px] min-h-0">
      <div className="flex gap-1 shrink-0"><Feed kind="preview" scene={s.prev} online={s.online} /><Feed kind="program" scene={s.prog} online={s.online} /></div>
      <div className="flex-1 min-h-0 grid grid-cols-6 gap-1">{SRC.map(n => <button key={n} onClick={() => s.preview(n)} className={'relative overflow-hidden border-2 min-h-0 ' + (s.prog === n ? 'border-[#e53935]' : s.prev === n ? 'border-[#f2ba36]' : 'border-[#11151a]')}><Thumb name={n} /><span className="absolute left-0 bottom-0 bg-black/70 text-[8px] px-0.5">{SHORT[n]}</span></button>)}</div>
      <div className="shrink-0 grid grid-cols-5 gap-1 h-5"><button className={key} onClick={s.cut}>CUT</button><button className={key} onClick={s.mix}>AUTO</button><button className={key} onClick={s.ftb}>FTB</button><button className={key} onClick={() => s.program(s.prev)}>PVW &gt; PGM</button><button className={key} onClick={() => s.preview(s.prog)}>PGM &gt; PVW</button></div>
    </div>
  );
}

function RecPanel() {
  const s = useStore(); useNow(s.rec || s.stream);
  const sec = s.rec ? Math.floor((Date.now() - s.recT0) / 1000) : 0, ssec = s.stream ? Math.floor((Date.now() - s.streamT0) / 1000) : 0;
  const b = 'h-7 rounded-[2px] border border-[#11151a] text-[9px] font-bold min-w-0 overflow-hidden ';
  return (
    <div className={pnl + ' p-2 flex flex-col gap-1.5 min-h-0'}>
      <div className="flex items-center justify-between text-[10px] font-bold tracking-wider text-[#aeb7c4]"><span>REC</span><span className={s.rec ? 'text-[#e53935]' : ''}>{s.rec ? (s.paused ? 'PAUSED' : 'RECORDING') : 'READY'}</span></div>
      <div className="text-center font-mono text-[#e53935] bg-[#0e1013] border border-[#11151a] py-1 leading-none whitespace-nowrap overflow-hidden" style={{ fontSize: 'clamp(13px,1.9vw,34px)' }}>{hhmmss(sec)}</div>
      <div className="grid grid-cols-3 gap-1">
        <button onClick={s.toggleRec} className={b + (s.rec ? 'bg-[#e53935] text-white' : 'bg-[#7a2323] text-white')}>{s.rec ? 'STOP' : 'REC'}</button>
        <button onClick={s.togglePause} className={b + 'bg-[#cfd6e0] text-[#1f242c]'}>{s.paused ? 'RESUME' : 'PAUSE'}</button>
        <button onClick={s.toggleStream} className={b + (s.stream ? 'bg-[#e53935] text-white' : 'bg-[#cfd6e0] text-[#1f242c]')}>{s.stream ? 'END LIVE' : 'GO LIVE'}</button>
      </div>
      <div className="text-[10px] text-[#aeb7c4] grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 min-h-0">
        <span>Stream</span><span className="text-right text-[#e6e8ec]">{s.stream ? 'LIVE ' + hhmmss(ssec) : 'off'}</span>
        <span>Resolution</span><span className="text-right text-[#e6e8ec]">{s.res} {s.vertical ? '9:16' : '16:9'}</span>
        <span>OBS</span><span className="text-right text-[#e6e8ec]">{s.online ? 'connected' : 'offline'}</span>
      </div>
    </div>
  );
}

function Strip({ name, label }: { name: string; label: string }) {
  const { faders, setVolume, setAudio } = useStore(); const lv = useLevels(s => s.lv[name] || 0);
  const f = faders[name] ?? 1; const [mute, setMute] = useState(false);
  return (
    <div className="flex flex-col items-center gap-1 px-1 min-h-0 h-full w-[7.5vw] max-w-[84px] min-w-[44px]">
      <div className="text-[9px] font-bold text-[#e6e8ec] bg-[#2b6f7a] w-full text-center">{label}</div>
      <div className="flex-1 min-h-0 flex gap-1.5 items-stretch">
        <input type="range" min={0} max={1} step={0.01} value={f} onChange={e => setVolume(name, +e.target.value)} className="accent-[#9fb3c8]" style={{ writingMode: 'vertical-lr', direction: 'rtl', width: 14 }} />
        <div className="w-2 bg-[#0e1013] border border-[#11151a] flex items-end"><div className="w-full bg-gradient-to-t from-[#3fae5a] via-[#e6c53a] to-[#e53935]" style={{ height: Math.min(100, lv * 140) + '%' }} /></div>
      </div>
      <button onClick={() => { setMute(!mute); setAudio(name, !mute, f, 0); }} className={'text-[9px] w-full border border-[#11151a] ' + (mute ? 'bg-[#e53935] text-white' : 'bg-[#2b313b] text-[#cfd6e0]')}>{mute ? 'MUTED' : 'ON'}</button>
    </div>
  );
}

function Tabs({ v3 }: { v3?: boolean }) {
  const { prev, preview, program, trans, setTrans, mix, res } = useStore();
  const [caps, setCaps] = useState<string[]>([]); const [sel, setSel] = useState(-1); const [jobs, setJobs] = useState<string[]>([]);
  const { overlays, toggleOverlay, prog, rec, recT0 } = useStore(); const [tab, setTab] = useState(v3 ? 'CAPTURE' : 'AUDIO MIXER'); const now = useNow();
  const [shot, setShot] = useState<string>();
  const TABS = v3 ? ['AUDIO MIXER', 'MS 1', 'MS 2', 'LOGO', 'TICKER', 'MULTIVIEWER', 'FX SEQUENCER', 'CAPTURE', 'SCHEDULER', 'OVERLAY', 'CLOCK'] : ['AUDIO MIXER', 'LOGO', 'TICKER', 'OVERLAY', 'CAPTURE', 'CLOCK'];
  const capture = async () => { const d = await grab(prog); if (d) { setShot(d); setCaps(c => [d, ...c].slice(0, 15)); setSel(0); } else setShot(''); };
  const dl = (d: string) => { const a = document.createElement('a'); a.href = d; a.download = `capture-${Date.now()}.jpg`; a.click(); };
  const kb = Math.round(caps.reduce((n, c) => n + c.length * 0.75, 0) / 1024);
  return (
    <div className={pnl + ' flex flex-col min-h-0 min-w-0'}>
      <div className="flex text-[10px] font-bold tracking-wider text-[#aeb7c4] border-b border-[#11151a] shrink-0 overflow-hidden">
        {TABS.map(t => <button key={t} onClick={() => setTab(t)} className={'px-2.5 py-1 whitespace-nowrap ' + (tab === t ? 'bg-[#2f8f83] text-white' : 'hover:bg-[#2b313b]')}>{t}</button>)}
      </div>
      <div className="flex-1 min-h-0 p-1.5 overflow-hidden">
        {tab === 'AUDIO MIXER' && <div className="h-full flex gap-1 justify-between">{SRC.map(n => <Strip key={n} name={n} label={SHORT[n]} />)}</div>}
        {(tab === 'LOGO' || tab === 'TICKER') && (() => { const n = tab === 'LOGO' ? 'Logo' : 'Ticker'; return <div className="h-full flex flex-col items-center justify-center gap-2 text-[12px] text-[#cfd6e0]"><div>{n} on the program output</div><button onClick={() => toggleOverlay(n)} className={'px-8 py-3 rounded-[2px] border border-[#11151a] font-bold ' + (overlays[n] ? 'bg-[#e53935] text-white' : 'bg-[#cfd6e0] text-[#1f242c]')}>{overlays[n] ? 'ON AIR, click to hide' : 'SHOW ' + n.toUpperCase()}</button></div>; })()}
        {tab === 'OVERLAY' && <div className="h-full grid grid-cols-2 gap-2 content-center">{OVERLAYS.map(n => <button key={n} onClick={() => toggleOverlay(n)} className={'py-4 rounded-[2px] border border-[#11151a] font-bold text-[12px] ' + (overlays[n] ? 'bg-[#e53935] text-white' : 'bg-[#cfd6e0] text-[#1f242c]')}>{n}{overlays[n] ? ' (on)' : ''}</button>)}</div>}
        {tab === 'CAPTURE' && (v3 ? <div className="h-full flex gap-2 min-h-0">
          <div className="flex-1 min-w-0 grid grid-cols-5 gap-1 content-start">{Array.from({ length: 15 }, (_, k) => <button key={k} onClick={() => setSel(k)} className={'aspect-video bg-[#12151a] border text-[8px] text-[#8c97a8] overflow-hidden ' + (sel === k ? 'border-[#f2ba36]' : 'border-[#11151a]')}>{caps[k] ? <img src={caps[k]} className="w-full h-full object-cover" /> : String(k + 1).padStart(2, '0')}</button>)}</div>
          <div className="w-[26%] flex flex-col gap-1 min-h-0"><div className="flex-1 min-h-0 bg-black border border-[#11151a] flex items-center justify-center text-[9px] text-[#8c97a8]">{sel >= 0 && caps[sel] ? <img src={caps[sel]} className="w-full h-full object-contain" /> : shot === '' ? 'No video from OBS' : 'Preview'}</div>
            <button onClick={capture} className={key + ' !h-7'}>CAPTURE PROGRAM</button><button onClick={() => sel >= 0 && caps[sel] && dl(caps[sel])} className={key + ' !h-7'}>SAVE SELECTED</button></div>
          <div className="w-[24%] text-[10px] text-[#aeb7c4] grid grid-cols-[auto_1fr] gap-x-2 content-start"><b className="col-span-2 text-[#e6e8ec]">INFO</b><span>Captured</span><span className="text-right">{caps.length} / 15</span><span>Size</span><span className="text-right">{kb} KB</span><span>Source</span><span className="text-right truncate">{prog || '-'}</span><span>Output</span><span className="text-right">{res}</span></div>
        </div> : <div className="h-full flex items-center gap-3"><button onClick={capture} className="px-5 py-3 rounded-[2px] bg-[#cfd6e0] text-[#1f242c] font-bold text-[12px] border border-[#11151a]">SAVE STILL OF PROGRAM</button><div className="h-full aspect-video bg-black border border-[#11151a] flex items-center justify-center text-[10px] text-[#8c97a8]">{shot ? <img src={shot} className="w-full h-full object-contain" /> : shot === '' ? 'No video from OBS' : 'No capture yet'}</div></div>)}
        {(tab === 'MS 1' || tab === 'MS 2') && (() => { const n = tab === 'MS 1' ? 'Media Clip' : 'Media Sequencer'; return <div className="h-full flex gap-3 items-center"><div className="h-full aspect-video overflow-hidden border border-[#11151a]"><Thumb name={n} /></div><div className="flex flex-col gap-1.5 w-40"><b className="text-[11px]">{n}</b><button className={key + ' !h-7'} onClick={() => preview(n)}>TO PREVIEW</button><button className={key + ' !h-7'} onClick={() => program(n)}>TO PROGRAM</button></div></div>; })()}
        {tab === 'MULTIVIEWER' && <div className="h-full grid grid-cols-3 gap-1">{SRC.map(n => <button key={n} onClick={() => preview(n)} className={'relative overflow-hidden border-2 ' + (prog === n ? 'border-[#e53935]' : prev === n ? 'border-[#2f9e4f]' : 'border-[#11151a]')}><Thumb name={n} /><span className="absolute left-0 bottom-0 bg-black/70 text-[9px] px-1">{n}</span></button>)}</div>}
        {tab === 'FX SEQUENCER' && <div className="h-full flex flex-col gap-1.5"><div className="text-[10px] text-[#8c97a8]">Click a step: sets that transition, then takes preview to program.</div><div className="grid grid-cols-4 gap-1.5 flex-1 min-h-0">{TRANSITIONS.map(([n, l]) => <button key={n} onClick={() => { setTrans(n); setTimeout(mix, 150); }} className={key + (trans === n ? ' !from-[#f2ba36] !to-[#c8952a]' : '')}>{l}</button>)}</div></div>}
        {tab === 'SCHEDULER' && <div className="h-full flex flex-col gap-1.5 text-[11px]"><div className="text-[10px] text-[#8c97a8]">Take preview to program after a delay (runs while this window is open).</div><div className="flex gap-1.5">{[5, 10, 30, 60].map(sec => <button key={sec} className={key + ' !h-7'} onClick={() => { const label = `${new Date(Date.now() + sec * 1000).toLocaleTimeString()}  take ${prev || 'preview'}`; setJobs(j => [label, ...j]); setTimeout(() => mix(), sec * 1000); }}>in {sec}s</button>)}</div><div className="flex-1 min-h-0 overflow-auto bg-[#12151a] border border-[#11151a] p-1 text-[10px] text-[#cfd6e0]">{jobs.length ? jobs.map((j, k) => <div key={k}>{j}</div>) : 'No jobs yet'}</div></div>}
        {tab === 'CLOCK' && <div className="h-full flex flex-col items-center justify-center font-mono text-[#e6e8ec]"><div className="text-[40px]">{new Date(now).toLocaleTimeString([], { hour12: false })}</div><div className="text-[11px] text-[#8c97a8]">{new Date(now).toDateString()} | REC {hhmmss(rec ? Math.floor((now - recT0) / 1000) : 0)}</div></div>}
      </div>
    </div>
  );
}

function Bus({ label, on, pick, tone }: { label: string; on: string; pick: (s: string) => void; tone: string }) {
  return (
    <div className="grid items-center gap-1.5" style={{ gridTemplateColumns: '18px repeat(6,1fr)' }}>
      <span className="text-[11px] font-bold text-[#aeb7c4]">{label}</span>
      {SRC.map(n => <button key={n} onClick={() => pick(n)} className={'h-full min-h-[18px] rounded-[2px] border border-[#11151a] text-[11px] font-bold ' + (on === n ? tone + ' text-white' : 'bg-gradient-to-b from-[#d5dbe3] to-[#a9b2bf] text-[#1f242c] hover:from-white')}>{SHORT[n]}</button>)}
    </div>
  );
}

function BusPanel() {
  const { prog, prev, preview, program } = useStore();
  return (
    <div className={pnl + ' p-2 grid gap-1.5 min-h-0'} style={{ gridTemplateRows: '16px minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)' }}>
      <div className="text-[10px] font-bold tracking-wider text-[#aeb7c4] flex gap-4"><span>BUS ROWS</span><span className="text-[#8c97a8] font-normal">A = on air now, B = next (preview)</span></div>
      <Bus label="A" on={prog} pick={program} tone="bg-[#e53935]" />
      <Bus label="B" on={prev} pick={preview} tone="bg-[#2f9e4f]" />
      <div className="grid grid-cols-6 gap-1.5 pl-[24px] min-h-0">{SRC.map(n => <div key={n} className={'rounded-[2px] overflow-hidden border-2 ' + (prog === n ? 'border-[#e53935]' : prev === n ? 'border-[#2f9e4f]' : 'border-[#11151a]')}><Thumb name={n} /></div>)}</div>
    </div>
  );
}

function TransCtl() {
  const { trans, setTrans, rate, setRate, cut, mix, ftb } = useStore();
  const [t, setT] = useState(0);
  return (
    <div className={pnl + ' p-2 flex gap-2 min-h-0 min-w-0'}>
      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
        <div className="text-[10px] font-bold tracking-wider text-[#aeb7c4]">TRANSITION</div>
        <select value={trans} onChange={e => setTrans(e.target.value)} className="bg-[#2b313b] text-[#e6e8ec] text-[11px] border border-[#11151a] py-1">{TRANSITIONS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select>
        <div className="text-[9px] text-[#8c97a8]">SPEED (ms)</div>
        <div className="grid grid-cols-4 gap-1">{[250, 500, 1000, 2000].map(ms => <button key={ms} onClick={() => setRate(ms)} className={'text-[10px] border border-[#11151a] py-1 ' + (rate === ms ? 'bg-[#2f8f83] text-white' : 'bg-[#2b313b] text-[#cfd6e0]')}>{ms}</button>)}</div>
        <div className="grid grid-cols-2 gap-1 flex-1 min-h-[30px]"><button className={key} onClick={() => { setTrans('Fade'); mix(); }}>MIX</button><button className={key} onClick={cut}>CUT</button><button className={key} onClick={mix}>AUTO</button><button className={key} onClick={ftb}>FTB</button></div>
      </div>
      <div className="flex flex-col items-center gap-1 w-[28px]">
        <input type="range" min={0} max={100} value={t} onChange={e => { const v = +e.target.value; setT(v); if (v >= 98) { mix(); setTimeout(() => setT(0), 400); } }} onMouseUp={() => t < 98 && setT(0)} className="flex-1 accent-[#9fb3c8]" style={{ writingMode: 'vertical-lr', direction: 'rtl', width: 18 }} title="T-bar: drag to the end to take" />
        <span className="text-[8px] text-[#8c97a8]">T-BAR</span>
      </div>
    </div>
  );
}

function Players() {
  const { overlays, toggleOverlay, prev, prog } = useStore();
  return (
    <div className="grid grid-cols-2 grid-rows-2 gap-1.5 min-h-0 min-w-0">
      {[['GRAPHIC 1', 'Logo'], ['GRAPHIC 2', 'Lower third']].map(([l, o]) => <button key={l} onClick={() => toggleOverlay(o)} className={pnl + ' p-1 flex flex-col text-[9px] text-[#aeb7c4] min-h-0 ' + (overlays[o] ? 'ring-2 ring-[#e53935]' : '')}><span>{l}</span><span className="flex-1 min-h-0 flex items-center justify-center bg-[#12151a] text-[11px] font-bold text-[#e6e8ec]">{o}{overlays[o] ? ' ON' : ''}</span></button>)}
      {[['PLAYER 1', 'Media Clip'], ['PLAYER 2', 'Media Sequencer']].map(([l, n]) => <div key={l} className={pnl + ' p-1 flex flex-col text-[9px] text-[#aeb7c4] min-h-0 ' + (prog === n ? 'ring-2 ring-[#e53935]' : prev === n ? 'ring-2 ring-[#2f9e4f]' : '')}><span>{l}</span><div className="flex-1 min-h-0 overflow-hidden"><Thumb name={n} /></div></div>)}
    </div>
  );
}

function TransPanel() { return <div className="grid gap-1.5 min-h-0" style={{ gridTemplateColumns: '1.2fr 1.1fr' }}><TransCtl /><Players /></div>; }

// Block boxes in % of the window: [x, y, w, h]. Measured from the two reference screens (app area only, no taskbar).
const L2 = { browser: [0.6, 3.4, 45.7, 68.3], mon: [48.2, 3.4, 35.1, 36.5], master: [84.6, 3.4, 3.4, 36.5], rec: [88.4, 3.4, 11.4, 36.5], tabs: [47.1, 43.3, 41, 28.7], side: [88.4, 43.3, 11.4, 28.7], bus: [0.3, 73.4, 56.7, 26.4], trans: [57.2, 73.4, 22.8, 26.4], players: [80.8, 73.4, 19, 26.4] };
const L3 = { browser: [0.2, 3.4, 36.7, 60.6], mon: [37.7, 3.4, 38.2, 35.2], master: [0, 0, 0, 0], rec: [76.7, 3.4, 20, 35.2], tabs: [37.5, 39.6, 58.8, 24.9], side: [0, 0, 0, 0], bus: [0.1, 65, 39.1, 35], trans: [39.8, 65, 28.8, 35], players: [70.2, 65, 26.5, 35] };
const Box = ({ r, children }: { r: number[]; children: React.ReactNode }) => r[2] ? <div className="absolute min-w-0 min-h-0 flex" style={{ left: r[0] + '%', top: r[1] + '%', width: r[2] + '%', height: r[3] + '%' }}><div className="w-full h-full min-w-0 min-h-0 grid">{children}</div></div> : null;

function Side() {
  const { overlays, toggleOverlay } = useStore();
  return (
    <div className={pnl + ' p-1.5 flex flex-col gap-1 min-h-0'}>
      <div className="text-[9px] font-bold tracking-wider text-[#aeb7c4]">QUICK OVERLAYS</div>
      {OVERLAYS.map(n => <button key={n} onClick={() => toggleOverlay(n)} className={'flex-1 min-h-0 rounded-[2px] border border-[#11151a] text-[10px] font-bold ' + (overlays[n] ? 'bg-[#e53935] text-white' : 'bg-gradient-to-b from-[#d5dbe3] to-[#a9b2bf] text-[#1f242c]')}>{n}</button>)}
    </div>
  );
}

export default function V2({ v3 }: { v3?: boolean }) {
  const s = useStore(); const L = v3 ? L3 : L2;
  const project = { get: () => ({ trans: s.trans, rate: s.rate, faders: s.faders }), set: (p: any) => { if (!p || typeof p !== 'object') return 'Not a project file'; if (p.trans) s.setTrans(p.trans); if (p.rate) s.setRate(p.rate); if (p.faders) for (const k in p.faders) s.setVolume(k, p.faders[k]); return null; } };
  const n = useNow(s.rec || s.stream);
  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#1a1e24] text-[#e6e8ec] select-none">
      <header className="absolute left-0 top-0 right-0 h-[3.1%] min-h-[20px] bg-[#2a2f37] border-b border-[#11151a] flex items-center gap-2 px-2 text-[10px] overflow-hidden">
        <b className="tracking-wider">{v3 ? 'REMIX V3' : 'REMIX V2'}</b>
        <TopTools project={project as any} recSeconds={s.rec ? Math.floor((n - s.recT0) / 1000) : 0} streamSeconds={s.stream ? Math.floor((n - s.streamT0) / 1000) : 0} isRecording={s.rec} isStreaming={s.stream} />
        <span className="flex-1" /><span className="text-[#8c97a8] whitespace-nowrap">{s.res} {s.vertical ? '9:16' : '16:9'}</span>
      </header>
      <Box r={L.browser}><Browser /></Box>
      <Box r={L.mon}><Monitors /></Box>
      <Box r={L.master}><Master /></Box>
      <Box r={L.rec}><RecPanel /></Box>
      <Box r={L.tabs}><Tabs v3={v3} /></Box>
      <Box r={L.side}><Side /></Box>
      <Box r={L.bus}><BusPanel /></Box>
      <Box r={L.trans}><TransCtl /></Box>
      <Box r={L.players}><Players /></Box>
    </div>
  );
}
