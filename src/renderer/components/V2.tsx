import { LogoTab, TickerTab, ClockTab, MediaSlot, SchedulerTab, OverlayTab, FiltersTab, PlaylistTab, DualTake, CaptureTab } from './GfxTabs';
import { useVCrop, setVCrop, nudgeVCrop, useVZoom, nudgeVZoom, setVZoom, useVLocked, unlockVCrop, lockVCrop } from '../vcrop';
import { useEffect, useRef, useState } from 'react';
import { useStore, useLevels, INPUTS, MEDIA, TRANSITIONS, grab, obsCall, toggleMasterMute, toggleMute } from '../store';
import { OVERLAYS } from '../obs/setup';
import { sceneToStock, stockVideoUrl, STOCK_IMAGES } from '../stock';
import { Feed } from './Feed';
import TopTools from './TopTools';
import { InputsTab } from './InputsTab';
import { ReplayTab } from './ReplayTab';
import { FxSequencer } from './FxSequencer';
import { applyLayout, LAYOUTS } from '../obs/layouts';
import { logoUrl as logo } from '../brand';

// V2 (classic 4-bus layout) and V3 (gallery + other-controls layout). UI test variants.
// Wired = talks to OBS. Items marked "unwired" are drawn as in the reference but do nothing yet.
const SRC = [...INPUTS, ...MEDIA] as string[];
const pnl = 'bg-gradient-to-b from-[#29303a] to-[#1c2128] border border-[#0d1014] rounded-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,.07),0_3px_8px_rgba(0,0,0,.55)] text-[#e6ebf2]';
const bar = 'text-center text-[12px] tracking-wider text-[#9fb0c4] bg-[#161a20] border-b border-[#0d1014] py-0.5 shrink-0';
const key = 'h-full w-full rounded-[3px] border border-[#0d1014] text-[13px] font-bold bg-gradient-to-b from-[#dde3ea] to-[#a3adbb] text-[#1b2028] shadow-[inset_0_1px_0_rgba(255,255,255,.6),0_2px_3px_rgba(0,0,0,.5)] hover:from-white';
const dim = 'h-full w-full rounded-[3px] border border-[#0d1014] text-[12px] font-bold bg-gradient-to-b from-[#3a424d] to-[#2c333c] text-[#5d6978] shadow-[inset_0_1px_0_rgba(255,255,255,.08)]';
const hhmmss = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
const ff = (s: number) => hhmmss(Math.floor(s)) + ':' + String(Math.floor((s % 1) * 25)).padStart(2, '0');
function useNow(on = true) { const [n, set] = useState(Date.now()); useEffect(() => { if (!on) return; const t = setInterval(() => set(Date.now()), 500); return () => clearInterval(t); }, [on]); return n; }
// Open a media file into an OBS media source (Media Clip / Media Sequencer). Needs the file's real path (Electron).
function OpenMedia({ input, t = 'Open a video or audio file into this player', flat }: { input: string; t?: string; flat?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return <><Ico flat={flat} c="📂" t={t} f={() => ref.current?.click()} /><input ref={ref} type="file" accept="video/*,audio/*,.mkv,.mov,.mp4,.mp3,.wav" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const path = (window as any).remixFiles?.path?.(f) || (f as any).path; if (!path) { alert('Could not read the file path.'); return; } const r = await obsCall('SetInputSettings', { inputName: input, inputSettings: { local_file: path, is_local_file: true, close_when_inactive: false }, overlay: true }); alert(r.ok ? input + ' now plays ' + f.name : 'OBS refused: ' + r.err); }} /></>;
}
const Thumb = ({ name, contain }: { name: string; contain?: boolean }) => { const s = sceneToStock[name]; return s ? <video src={stockVideoUrl(s)} autoPlay loop muted className={'w-full h-full ' + (contain ? 'object-contain' : 'object-cover')} /> : <div className="w-full h-full bg-[#12151a]" />; };
const Ph = ({ label = 'RESERVED' }: { label?: string }) => <div className="w-full h-full min-h-0 border border-dashed border-[#3a4351] rounded-[3px] bg-[#171b21]/60 flex items-center justify-center text-[11px] tracking-[0.2em] text-[#4d596a]">{label}</div>;
const Chk = ({ on, set, label }: { on: boolean; set?: (v: boolean) => void; label: string }) => <label className="flex items-center gap-1 text-[11px] text-[#cfd8e3] cursor-pointer"><span onClick={() => set?.(!on)} className={'w-[11px] h-[11px] border border-[#0d1014] ' + (on ? 'bg-[#3aa7c9]' : 'bg-[#2a313b]')} />{label}</label>;
// Tab bar that can be moved sideways: arrow buttons on both sides, mouse wheel, drag (mouse or touch), and hover on the edges (can be locked off in Settings).
const hoverOn = () => localStorage.getItem('remix-tabhover') !== 'locked';
const Tabs = ({ list, cur, set, cls = '' }: { list: string[]; cur: string; set: (t: string) => void; cls?: string }) => {
  const el = useRef<HTMLDivElement>(null); const [more, setMore] = useState({ l: false, r: false }); const drag = useRef<{ x: number; s: number; moved: boolean } | null>(null); const raf = useRef(0);
  const upd = () => { const e = el.current; if (e) setMore({ l: e.scrollLeft > 2, r: e.scrollLeft + e.clientWidth < e.scrollWidth - 2 }); };
  useEffect(() => { upd(); const e = el.current; const o = new ResizeObserver(upd); e && o.observe(e); return () => { o.disconnect(); cancelAnimationFrame(raf.current); }; }, [list.length]);
  const by = (d: number) => el.current?.scrollBy({ left: d, behavior: 'smooth' });
  const edge = (dir: number) => { cancelAnimationFrame(raf.current); if (!hoverOn()) return; const step = () => { el.current && (el.current.scrollLeft += dir * 4); upd(); raf.current = requestAnimationFrame(step); }; raf.current = requestAnimationFrame(step); };
  const stop = () => cancelAnimationFrame(raf.current);
  const arrow = 'shrink-0 w-5 bg-[#2c3440] text-white text-[12px] hover:bg-[#3aa7c9] select-none';
  return <div className={'flex shrink-0 border-b border-[#0d1014] bg-[#1a1f26] ' + cls}>
    {more.l && <button className={arrow} onClick={() => by(-160)} onMouseEnter={() => edge(-1)} onMouseLeave={stop} title="Scroll left (hover or click)">◀</button>}
    <div ref={el} onScroll={upd} onWheel={e => { if (el.current) { el.current.scrollLeft += e.deltaY + e.deltaX; upd(); } }}
      onPointerDown={e => { drag.current = { x: e.clientX, s: el.current?.scrollLeft || 0, moved: false }; }} onPointerMove={e => { const d = drag.current; if (d && el.current && e.buttons) { const dx = e.clientX - d.x; if (Math.abs(dx) > 4) d.moved = true; if (d.moved) { el.current.scrollLeft = d.s - dx; upd(); } } }} onPointerUp={() => setTimeout(() => { drag.current = null; }, 0)} onPointerLeave={() => { drag.current = null; }}
      className="flex-1 min-w-0 flex text-[11px] text-[#aeb9c7] overflow-x-hidden touch-pan-x">{list.map(t => <button key={t} onClick={() => { if (!drag.current?.moved) set(t); }} className={'px-1.5 py-1 whitespace-nowrap ' + (cur === t ? 'bg-[#2c3440] text-white border-b-2 border-[#3aa7c9]' : 'hover:bg-[#252c35]')}>{t}</button>)}</div>
    {more.r && <button className={arrow} onClick={() => by(160)} onMouseEnter={() => edge(1)} onMouseLeave={stop} title="Scroll right (hover or click)">▶</button>}</div>;
};
const Ico = ({ c, t, on, f, flat }: { c: string; t?: string; on?: boolean; f?: () => void; flat?: boolean }) => <button title={t} onClick={f} className={flat ? 'w-[24px] h-[22px] flex items-center justify-center text-[15px] ' + (on ? 'text-[#3aa7c9]' : 'text-[#aeb4bb] hover:text-white') : 'w-[26px] h-[24px] flex items-center justify-center text-[13px] rounded-[2px] border border-[#0d1014] ' + (on ? 'bg-[#3aa7c9] text-white' : 'bg-[#2b323c] text-[#cfd8e3] hover:bg-[#363f4b]')}>{c}</button>;
const act = (input: string, a: string) => obsCall('TriggerMediaInputAction', { inputName: input, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_' + a });
const dbOf = (f: number) => (f <= 0.02 ? -90 : Math.round(f * 60 - 60));

// ---------- Gallery ----------
const TCODES = ['113000', '113003', '13002', '13005', '13006', '113001', '13000', '13003', '15005', '13009', '113002', '13001', '13004', '13007', '13010'];
const GRP: Record<string, number[]> = { WIPE: [2, 3, 5], TRANSITION: [0, 1, 4, 6], '3D': [], GRAPHICS: [], SOURCES: [], TITLES: [], OTHER: [] };
function TransTile({ i, code, on, label, pick }: { i: number; code: string; on: boolean; label: string; pick: () => void }) {
  const g = ['from-[#8a5a1a] to-[#3a2a12]', 'from-[#c8c8c0] to-[#6a6a66]', 'from-[#9a4a2a] to-[#3a2218]', 'from-[#d8d8dc] to-[#6a6e78]', 'from-[#c9a21e] to-[#4a3a14]'][i % 5];
  return (
    <button onClick={pick} className={'text-left flex flex-col w-full h-full rounded-[2px] overflow-hidden border-2 min-h-0 ' + (on ? 'border-[#3aa7c9]' : 'border-[#0d1014]')}>
      <span className="text-[11px] text-[#cfd8e3] bg-[#2b323c] px-1 shrink-0">{code}</span>
      <span className={'flex-1 min-h-0 bg-gradient-to-br flex items-center justify-center gap-1 ' + g}><b className="w-[34%] aspect-square bg-black/40 text-[#e9edf2] text-[13px] flex items-center justify-center">A</b><b className="w-[34%] aspect-square bg-black/40 text-[#f2ba36] text-[13px] flex items-center justify-center">B</b></span>
      <span className="text-[11px] text-[#9fb0c4] bg-[#20262e] px-1 truncate shrink-0">{label}</span>
    </button>
  );
}
function Gallery({ v3 }: { v3?: boolean }) {
  const { trans, setTrans, setRate, prev, prog, preview, toggleOverlay, overlays, cut } = useStore();
  const [tab, setTab] = useState('Transition'); const [chip, setChip] = useState(v3 ? 'Portrait' : 'SOURCES'); const [list, setList] = useState(v3 ? 'Event 1' : '3 Live'); const [size, setSize] = useState(50); const [q, setQ] = useState('');
  const chips = v3 ? ['Graphic', 'Image', 'Video', 'Portrait'] : ['Library', 'WIPE', 'TRANSITION', '3D', 'GRAPHICS', 'SOURCES', 'TITLES', 'OTHER'];
  const lists = v3 ? ['Library', 'Event 1'] : ['★ Favourites', 'Stingers', '2 Live', '3 Live', '4 Live', '5 Sources', '6 Sources', '5-Src PiP', '6-Src PiP'];
  const FAVL = '★ Favourites', STL = 'Stingers';
  const [fav, setFav] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('remix-fav') || '[]'); } catch { return []; } });
  const [stp, setStp] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('remix-stingers') || '["","","",""]'); } catch { return ['', '', '', '']; } });
  const [gmsg, setGmsg] = useState('');
  const toggleFav = (code: string) => { const n = fav.includes(code) ? fav.filter(c => c !== code) : fav.length >= 4 ? fav : [...fav, code]; if (n === fav) setGmsg('4 favourites max. Right-click a favourite to remove it.'); else setGmsg(''); setFav(n); localStorage.setItem('remix-fav', JSON.stringify(n)); };
  const setStinger = (k: number, v: string) => { const n = stp.map((x, i) => i === k ? v : x); setStp(n); localStorage.setItem('remix-stingers', JSON.stringify(n)); };
  const playStinger = async (k: number) => { if (!stp[k].trim()) return setGmsg('Type the video file path for stinger ' + (k + 1) + ' first.'); setTrans('Stinger'); const r = await obsCall('SetCurrentSceneTransitionSettings', { transitionSettings: { path: stp[k].trim() }, overlay: true }); setGmsg(r.ok ? 'Stinger ' + (k + 1) + ' set. Press CUT/AUTO. (Uses the OBS Stinger transition; its cut point stays as set in OBS.)' : 'OBS refused: ' + r.err); };
  const cols = Math.max(2, Math.round(7 - size / 20));
  // Tiles: 7 real OBS transitions + 8 timed fades (all wired).
  const tiles = TCODES.map((code, i) => i < 7 ? { code, label: TRANSITIONS[i][1], go: () => setTrans(TRANSITIONS[i][0]), on: trans === TRANSITIONS[i][0] } : { code, label: `FADE ${[100, 200, 300, 400, 600, 800, 1200, 2000][i - 7]} ms`, go: () => { setTrans('Fade'); setRate([100, 200, 300, 400, 600, 800, 1200, 2000][i - 7]); }, on: false });
  const shown = tiles.filter(t => !q || (t.label + t.code).toLowerCase().includes(q.toLowerCase())).filter((t, i) => v3 || (list === '★ Favourites' ? fav.includes(t.code) : (chip === 'SOURCES' || chip === 'Library' || (GRP[chip] || []).includes(i))));
  const srcTiles = SRC.filter(n => !q || n.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className={pnl + ' flex flex-col min-h-0 min-w-0 w-full h-full'}>
      {v3 && <div className={bar}>TRANSITION/MEDIA GALLERY</div>}
      <Tabs list={['Media', 'Transition', 'Dual', 'Trans Setup']} cur={tab} set={setTab} />
      <div className="flex items-center gap-1.5 px-1.5 py-1 shrink-0 border-b border-[#0d1014]">
        <Ico c="📂" t="Stinger and favourite lists" f={() => { setList('Stingers'); setTab('Transition'); }} /><Ico c="⚙" t="Output settings" f={() => window.dispatchEvent(new Event('remix-open-output'))} /><span className="flex-1" />
        <Ico c="▣" t="Show Preview or Program on another screen" f={() => window.dispatchEvent(new Event('remix-open-screens'))} /><Ico c="⇄" t="Swap Preview and Program (cut)" f={cut} />
        <span className="text-[12px] text-[#9fb0c4]">-</span><input type="range" min={0} max={100} value={size} onChange={e => setSize(+e.target.value)} className="w-24 accent-[#9fb3c8]" title="Tile size (wired)" /><span className="text-[12px] text-[#9fb0c4]">+</span>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="search" className="w-28 bg-[#12161b] border border-[#0d1014] text-[12px] px-1 py-0.5 text-[#e6ebf2]" /><Ico c="🔍" t="Search (wired)" />
      </div>
      <div className="flex shrink-0 text-[12px] border-b border-[#0d1014] gap-1 px-1 py-1 pl-[96px] overflow-x-auto [scrollbar-width:none]">{chips.map(c => <button key={c} onClick={() => setChip(c)} className={'flex-1 py-0.5 whitespace-nowrap px-1.5 ' + (chip === c ? (v3 ? 'bg-[#e8821e] text-white' : 'bg-[#2f8f83] text-white') : 'text-[#cfd8e3] hover:bg-[#2b323c]')}>{c}</button>)}</div>
      <div className="flex-1 min-h-0 flex">
        <div className="w-[88px] shrink-0 border-r border-[#0d1014] flex flex-col gap-0.5 p-1 text-[12px]">
          <div className="flex gap-1 pb-1"><Ico c="📂" t="Stinger and favourite lists" f={() => { setList('Stingers'); setTab('Transition'); }} /><Ico c="⚙" t="Output settings" f={() => window.dispatchEvent(new Event('remix-open-output'))} /></div>
          {lists.map(l => <button key={l} onClick={() => { setList(l); if (LAYOUTS[l]) applyLayout(l).then(setGmsg); }} title={LAYOUTS[l] ? 'Builds this layout in scene PIP and puts it on Preview' : ''} className={'text-left px-1.5 py-0.5 ' + (list === l ? (v3 ? 'bg-[#e8821e] text-white' : 'bg-[#2f8f83] text-white') : 'text-[#cfd8e3] hover:bg-[#2b323c]')}>{l}</button>)}
        </div>
        <div className="flex-1 min-w-0 min-h-0 overflow-auto p-1.5 grid gap-1.5 content-start bg-[#181c22]" style={{ gridTemplateColumns: `repeat(${cols},minmax(0,1fr))` }}>
          {(tab === 'Transition' && !v3 && list !== 'Stingers') && shown.map((t) => <div key={t.code} className="aspect-[1.4] relative" onContextMenu={e => { e.preventDefault(); toggleFav(t.code); }}>{fav.includes(t.code) && <span className="absolute right-1 top-0.5 text-[13px] text-[#f2ba36] pointer-events-none z-10">★</span>}<TransTile i={tiles.findIndex(x => x.code === t.code)} code={t.code} on={t.on} label={t.label} pick={t.go} /></div>)}
          {(tab === 'Media' || v3) && srcTiles.map(n => <button key={n} onClick={() => preview(n)} className={'text-left flex flex-col aspect-[1.1] border-2 overflow-hidden ' + (prog === n ? 'border-[#e53935]' : prev === n ? 'border-[#f2ba36]' : 'border-[#0d1014]')}><span className="text-[11px] bg-[#2b323c] px-1 truncate">{n}</span><span className="flex-1 min-h-0"><Thumb name={n} /></span><span className="text-[11px] text-[#9fb0c4] bg-[#20262e] px-1">{prog === n ? 'PGM' : prev === n ? 'PVW' : 'source'}</span></button>)}
          {(tab === 'Transition' && !v3 && list === 'Stingers') && <div className="col-span-full flex flex-col gap-1" data-testid="stingers">{stp.map((v, k) => <div key={k} className="flex gap-1 items-center"><button className="w-[88px] bg-[#2f8f83] text-[12px] py-1" onClick={() => playStinger(k)} data-testid={'stinger-' + k}>STINGER {k + 1}</button><input className="flex-1 min-w-0 bg-[#12161b] border border-[#0d1014] text-[11px] px-1.5 py-1" placeholder="Video file path, e.g. C:\\Stingers\\wipe.webm" value={v} onChange={e => setStinger(k, e.target.value)} /></div>)}</div>}
          {gmsg && <div className="col-span-full text-[10px] text-[#8c97a8]" data-testid="gmsg">{gmsg}</div>}
          {tab === 'Dual' && <div className="col-span-full"><DualTake /></div>}
          {tab === 'Trans Setup' && <div className="col-span-full"><TransSetup v3={v3} /></div>}
        </div>
      </div>
    </div>
  );
}

// ---------- Monitors, master, rec ----------
function Transport({ player, setPlayer }: { player: number; setPlayer: (n: number) => void }) {
  const inp = player ? 'Media Sequencer' : 'Media Clip';
  const b = (c: string, f: () => void, t: string) => <button title={t} onClick={f} className="w-[28px] h-[22px] text-[12px] text-[#cfd8e3] hover:bg-[#2b323c] rounded-[2px]">{c}</button>;
  return (
    <div className="flex items-center gap-0.5 shrink-0 h-[26px] px-1 bg-[#161a20] rounded-[2px]">
      <OpenMedia input="Media Clip" />
      {b('|◀', () => act(inp, 'PREVIOUS'), 'Previous (wired)')}{b('◀◀', () => act(inp, 'RESTART'), 'Restart (wired)')}{b('▶▶', () => act(inp, 'NEXT'), 'Next (wired)')}{b('▶|', () => act(inp, 'NEXT'), 'Next (wired)')}
      <button className="w-3 h-3 rounded-full bg-[#c0392b] hover:bg-[#e74c3c] mx-1" title="Add a chapter marker to the recording (OBS 30.2+, MP4/Hybrid MP4)" onClick={async () => { const r = await obsCall('CreateRecordChapter', { chapterName: 'Marker ' + new Date().toLocaleTimeString() }); if (!r.ok) alert('OBS refused the marker: ' + r.err + ' (recording must be on, in Hybrid MP4/MP4)'); }} />
      {b('❚❚', () => act(inp, 'PAUSE'), 'Pause (wired)')}{b('■', () => act(inp, 'STOP'), 'Stop (wired)')}{b('▶', () => act(inp, 'PLAY'), 'Play (wired)')}
      <span className="flex-1" />
      <button onClick={() => setPlayer(0)} className={'px-2 text-[12px] ' + (player === 0 ? 'bg-[#3aa7c9] text-white' : 'bg-[#2b323c] text-[#cfd8e3]')}>DDR1</button>
      <button onClick={() => setPlayer(1)} className={'px-2 text-[12px] ' + (player === 1 ? 'bg-[#3aa7c9] text-white' : 'bg-[#2b323c] text-[#cfd8e3]')}>DDR2</button>
    </div>
  );
}
function ScreenBtn() {
  const [list, setList] = useState<{ id: number; label: string; primary: boolean }[]>([]); const [open, setOpen] = useState(false); const [msg, setMsg] = useState('');
  const api = (window as any).remixScreens;
  useEffect(() => { const f = () => toggle(); window.addEventListener('remix-open-screens', f); return () => window.removeEventListener('remix-open-screens', f); });
  const toggle = async () => { if (!open) setList(await api?.list?.().catch(() => []) ?? []); setOpen(!open); setMsg(''); };
  const go = async (id: number, view: string) => { const r = await api?.open?.(id, view); setMsg(r?.ok ? 'Opened. Press Esc on that screen to close.' : 'Could not open: ' + (r?.error || 'not available')); };
  if (!api) return null;
  return <div className="relative shrink-0"><button className="px-2 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b] text-[11px] text-[#9fb0c4] whitespace-nowrap" title="Show Preview or Program full screen on another monitor" data-testid="screen-btn" onClick={toggle}>2nd screen</button>
    {open && <div className="absolute right-0 top-full z-50 mt-0.5 w-[260px] bg-[#222831] border border-[#0d1014] shadow-xl p-2 text-[12px] text-[#cfd8e3]" data-testid="screen-menu">
      {list.length < 2 && <div className="mb-1 text-[#e6c53a]">Only one screen found. Plug in or extend a second display (Windows: Win+P, Extend).</div>}
      {list.map(d => <div key={d.id} className="mb-1 flex items-center gap-1"><span className="flex-1 truncate">{d.label}</span><button className="px-1.5 bg-[#2b323c] border border-[#0d1014]" onClick={() => go(d.id, 'preview')}>Preview</button><button className="px-1.5 bg-[#2b323c] border border-[#0d1014]" onClick={() => go(d.id, 'program')}>Program</button></div>)}
      {msg && <div className="text-[#9fb0c4]">{msg}</div>}</div>}</div>;
}
function VCropBar() {
  const c = useVCrop(); const z = useVZoom(); const lk = useVLocked();
  return <div className={"flex items-center gap-1.5 shrink-0 px-1 text-[11px] text-[#9fb0c4] " + (lk ? "[&_button:not([data-testid=vcrop-lock]):not([data-testid=screen-btn])]:opacity-50" : "")} data-testid="vcrop" title="Preview only. Drag a vertical monitor to move, wheel to zoom. Alt+, Alt+. Alt+/ Alt+= Alt+- Alt+0"><button className={'px-2 border border-[#0d1014] whitespace-nowrap ' + (lk ? 'bg-[#2b323c] text-[#9fb0c4]' : 'bg-[#e6c53a] text-[#1a1a1a] font-bold')} data-testid="vcrop-lock" aria-pressed={!lk} title={lk ? 'Locked. Click to unlock for one adjustment (Alt+U)' : 'Unlocked. Locks again after you finish (Alt+U)'} onClick={() => lk ? unlockVCrop() : lockVCrop()}>{lk ? '\u{1F512} 9:16' : '\u{1F513} 9:16'}</button><button className="px-2 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" title="Move the vertical crop left" onClick={() => nudgeVCrop(-10)}>{'\u25c0'}</button><input type="range" min={0} max={100} value={c} onChange={e => setVCrop(+e.target.value)} aria-label="Vertical crop position" disabled={lk} className="flex-1 min-w-[60px] accent-[#3aa7c9]" /><button className="px-2 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" title="Move the vertical crop right" onClick={() => nudgeVCrop(10)}>{'\u25b6'}</button><button className="px-2 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" onClick={() => { setVCrop(50); setVZoom(1); }}>Center</button><button className="px-2 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" title="Zoom out" onClick={() => nudgeVZoom(-0.1)}>-</button><span className="w-9 text-center">{Math.round(z * 100)}%</span><button className="px-2 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" title="Zoom in" onClick={() => nudgeVZoom(0.1)}>+</button><ScreenBtn /></div>;
}
function Monitors({ v3 }: { v3?: boolean }) {
  const s = useStore(); const [pl, setPl] = useState(0);
  return (
    <div className={pnl + ' w-full h-full flex flex-col gap-1 p-1 min-h-0'}>
      {v3 && <div className={bar + ' -m-1 mb-0'}>PROGRAM</div>}
      {s.format === '16:9' && <div className="flex gap-1 shrink-0"><Feed kind="preview" scene={s.prev} online={s.online} /><Feed kind="program" scene={s.prog} online={s.online} /></div>}
      {s.format !== '16:9' ? <VCropBar /> : <div className="flex justify-end shrink-0 px-1"><ScreenBtn /></div>}
      {s.format === '9:16' && <div className="flex justify-center gap-1 shrink-0 h-[300px]" data-testid="vertical-only"><div className="h-full" style={{ width: 300 * 9 / 16 + 8 }}><Feed kind="preview" scene={s.prev} online={s.online} vertical /></div><div className="h-full" style={{ width: 300 * 9 / 16 + 8 }}><Feed kind="program" scene={s.prog} online={s.online} vertical /></div></div>}
      {s.format === 'both' && <div className="grid gap-1 shrink-0" data-testid="both-layout" style={{ gridTemplateColumns: '270px 1fr' }}><div className="flex flex-col gap-1 min-w-0" data-testid="both-horizontal"><Feed kind="program" scene={s.prog} online={s.online} /><Feed kind="preview" scene={s.prev} online={s.online} /></div><div className="flex gap-1 min-w-0 items-stretch" data-testid="both-vertical"><div className="flex flex-col" style={{ width: 190 }}><Feed kind="program" scene={s.prog} online={s.online} vertical fill /></div><div className="flex flex-col" style={{ width: 190 }}><Feed kind="preview" scene={s.prev} online={s.online} vertical fill /></div></div></div>}
      <div className="flex-1 min-h-0"><Ph /></div>
      <Transport player={pl} setPlayer={setPl} />
    </div>
  );
}
function Master() {
  const { faders, setVolume } = useStore(); const lv = useLevels(s => s.lv['Input 1'] || 0); const f = faders['Master'] ?? 1;
  return (
    <div className={pnl + ' w-full h-full flex flex-col items-center py-1 gap-1'}>
      <span className="text-[10px] text-[#9fb0c4]">MASTER</span>
      <div className="flex-1 min-h-0 flex items-stretch gap-[3px] px-0.5 max-w-full" data-testid="master-strip">
        <div className="flex flex-col items-center min-h-0"><input type="range" min={0} max={1} step={0.01} value={f} onChange={e => setVolume('Master', +e.target.value)} aria-label="Master fader" className="flex-1 min-h-0 accent-[#9fb3c8]" style={{ writingMode: 'vertical-lr', direction: 'rtl', width: 12 }} /><span className="mt-0.5 text-[9px] text-[#7d8998]">FDR</span></div>
        {(['L', 'R'] as const).map(ch => <div key={ch} className="flex flex-col items-center min-h-0"><div className="flex-1 min-h-0 w-2 bg-[#0e1013] border border-[#0d1014] flex items-end"><div className="w-full bg-gradient-to-t from-[#3fae5a] via-[#e6c53a] to-[#e53935]" style={{ height: Math.min(100, lv * 140) + '%' }} /></div><span className="mt-0.5 text-[10px] font-bold text-[#9fb0c4]">{ch}</span></div>)}
      </div>
      <div className="flex gap-0.5"><Ico c="🔈" t="Mute or unmute the master (OBS Desktop Audio)" f={toggleMasterMute} /></div>
    </div>
  );
}
function RecPanel({ v3 }: { v3?: boolean }) {
  const s = useStore(); useNow(s.rec || s.stream); const [tab, setTab] = useState(v3 ? 'RECORDER' : 'REC');
  const [disk, setDisk] = useState('checking...'); const [recDir, setRecDir] = useState('');
  useEffect(() => { let on = true; const f = async () => { const d = await obsCall('GetRecordDirectory'); if (!d.ok) return on && setDisk('no answer from OBS'); setRecDir(String(d.data.recordDirectory)); const api = (window as any).remixDisk; const r = api ? await api.free(d.data.recordDirectory) : { ok: false }; if (!on) return; if (!r?.ok) return setDisk('unknown (OBS folder not on this PC)'); const vb = await obsCall('GetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: 'VBitrate' }); const kb = (vb.ok && +vb.data.parameterValue) || 2500; const mins = Math.floor((r.freeBytes * 8) / ((kb + 160) * 1000) / 60); setDisk((r.freeBytes / 1e9).toFixed(0) + ' GB free, about ' + Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm at ' + kb + ' kbps'); }; f(); const t = setInterval(f, 15000); return () => { on = false; clearInterval(t); }; }, []);
  const sec = s.rec ? Math.floor((Date.now() - s.recT0) / 1000) : 0, ssec = s.stream ? Math.floor((Date.now() - s.streamT0) / 1000) : 0;
  const b = 'h-6 rounded-[3px] border border-[#0d1014] text-[11px] font-bold min-w-0 overflow-hidden ';
  const live = tab !== 'REC' && tab !== 'RECORDER';
  return (
    <div className={pnl + ' flex flex-col min-h-0 w-full h-full'}>
      {v3 && <div className={bar}>RECORDER</div>}
      <div className="flex items-center shrink-0 bg-[#1a1f26] border-b border-[#0d1014]">
        <Tabs list={v3 ? ['RECORDER', 'LIVE STREAMER'] : ['REC', 'STREAM']} cur={tab} set={setTab} cls="flex-1 !border-b-0" /><Ico c="▶" t="Stream settings: address, key, platform presets" f={() => window.dispatchEvent(new Event('remix-open-stream'))} /><Ico c="⚙" t="Output settings" f={() => window.dispatchEvent(new Event('remix-open-output'))} />
      </div>
      <div className="flex-1 min-h-0 flex flex-col gap-1.5 p-2">
        <div className="text-center font-mono text-[#e53935] bg-[#0e1013] border border-[#0d1014] py-1 leading-none" style={{ fontSize: 34 }}>{hhmmss(live ? ssec : sec)}</div>
        <div className="text-[12px] text-[#cfd8e3] grid grid-cols-[auto_1fr] gap-x-2 gap-y-1.5">
          <span>Name:</span><span className="bg-[#12161b] border border-[#0d1014] px-1 truncate text-[#9fb0c4]">{live ? 'stream-' + (s.stream ? 'live' : 'off') : (recDir ? recDir.split(/[\\/]/).filter(Boolean).pop() + ' (folder)' : 'OBS names the file')}</span>
          <span>Remaining:</span><span className="text-[#9fb0c4]" data-testid="disk-left">{disk}</span>
          <span>Resolution:</span><span className="text-[#9fb0c4]">{s.res} {s.vertical ? '9:16' : '16:9'}</span>
        </div>
        <div className="flex-1 min-h-0 flex items-center justify-center gap-2"><img src={logo} className="h-[60%] max-h-16" /><div className="leading-tight"><b className="text-[16px] tracking-widest">REMIX</b><div className="text-[11px] text-[#9fb0c4]">switcher</div></div></div>
        <div className="grid grid-cols-3 gap-1 shrink-0">
          <button onClick={s.toggleRec} className={b + (s.rec ? 'bg-[#e53935] text-white' : 'bg-[#7a2323] text-white')}>{s.rec ? 'STOP' : 'REC'}</button>
          <button onClick={s.togglePause} className={b + 'bg-[#cfd6e0] text-[#1f242c]'}>{s.paused ? 'RESUME' : 'PAUSE'}</button>
          <button onClick={s.toggleStream} className={b + (s.stream ? 'bg-[#e53935] text-white' : 'bg-[#cfd6e0] text-[#1f242c]')}>{s.stream ? 'END' : 'LIVE'}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- Mixer / other controls ----------
const STR: { l: string; inp: string; red?: boolean; master?: boolean }[] = [{ l: 'IN 1 (L)', inp: 'Input 1', red: true }, { l: 'IN 1 (R)', inp: 'Input 1', red: true }, { l: 'IN 2 (L)', inp: 'Input 2', red: true }, { l: 'IN 2 (R)', inp: 'Input 2', red: true }, { l: 'DDR 1', inp: 'Media Clip', red: true }, { l: 'DDR 2', inp: 'Media Sequencer' }, { l: 'MS 1', inp: 'Input 3', red: true }, { l: 'MS 2', inp: 'Input 4', red: true }, { l: 'MASTER', inp: 'Master', master: true }];
function Strip({ x }: { x: typeof STR[0] }) {
  const { faders, setVolume, setAudio } = useStore(); const lv = useLevels(s => s.lv[x.inp] || 0);
  const f = faders[x.inp] ?? 1; const [on, setOn] = useState(true); const [fade, setFade] = useState(false);
  return (
    <div className="flex flex-col items-stretch gap-1 min-w-0 h-full flex-1">
      <div className={'text-[11px] text-center text-white py-0.5 ' + (x.red && on ? 'bg-[#b02a2a]' : 'bg-[#2c333d] text-[#9fb0c4]')}>{x.l}</div>
      <div className="flex-1 min-h-0 flex gap-1 justify-center overflow-hidden">
        <div className="flex flex-col justify-between text-[10px] leading-none text-[#7d8998] text-right py-1 min-h-0 overflow-hidden shrink-0">{['+1', '0', '-10', '-30', '-50', '-70', '-90'].map(t => <span key={t}>{t}</span>)}</div>
        <input type="range" min={0} max={1} step={0.01} value={f} onChange={e => setVolume(x.inp, +e.target.value)} className="accent-[#3aa7c9]" style={{ writingMode: 'vertical-lr', direction: 'rtl', width: 14 }} />
        <div className="w-1.5 bg-[#0e1013] border border-[#0d1014] flex items-end"><div className="w-full bg-gradient-to-t from-[#3fae5a] via-[#e6c53a] to-[#e53935]" style={{ height: Math.min(100, lv * 140) + '%' }} /></div>
      </div>
      <div className="shrink-0 text-center text-[12px] bg-[#0e1013] border border-[#0d1014] text-[#e6ebf2]">{dbOf(f)}</div>
      <Chk on={on} set={async v => { setOn(v); if (x.master) return; if (fade) { if (v) { await setAudio(x.inp, false, 0, 0); for (let i = 1; i <= 10; i++) { setVolume(x.inp, f * i / 10); await new Promise(r => setTimeout(r, 100)); } } else { for (let i = 9; i >= 0; i--) { setVolume(x.inp, f * i / 10); await new Promise(r => setTimeout(r, 100)); } setAudio(x.inp, true, f, 0); setVolume(x.inp, f); } } else setAudio(x.inp, !v, f, 0); }} label="ON" />
      {x.master ? <button className="text-[11px] bg-[#2b323c] border border-[#0d1014] py-0.5 hover:bg-[#363f4b]" title="Reset: every fader to 0 dB, every input unmuted" onClick={() => STR.forEach(z => { setVolume(z.inp, 1); if (!z.master) obsCall('SetInputMute', { inputName: z.inp, inputMuted: false }); })}>RESET ALL</button> : <Chk on={fade} set={setFade} label="FADE" />}
    </div>
  );
}
function Others({ v3 }: { v3?: boolean }) {
  const { overlays, toggleOverlay, prog, prev, preview, program, rec, recT0, trans, setTrans, mix, res } = useStore();
  const TABS = v3 ? ['AUDIO MIXER', 'MS 1', 'MS 2', 'LOGO', 'TICKER', 'MULTIVIEWER', 'FX SEQUENCER', 'REPLAY', 'FILTERS', 'PLAYLIST', 'CAPTURE', 'SCHEDULER', 'OVERLAY', 'CLOCK', '3D TEXT'] : ['AUDIO MIXER', 'MS 1', 'MS 2', 'LOGO', 'TICKER', 'INPUT PREVIEWS', 'FX SEQUENCER', 'REPLAY', 'FILTERS', 'PLAYLIST', 'CAPTURE', 'SCHEDULER', 'OVERLAY', 'CLOCK'];
  const [tab, setTab] = useState(v3 ? 'CAPTURE' : 'AUDIO MIXER'); const now = useNow(); const [page, setPage] = useState(2); const [fadedOut, setFadedOut] = useState(false); const faders = useStore(s => s.faders); const setVolume = useStore(s => s.setVolume);
  const [caps, setCaps] = useState<string[]>([]); const [sel, setSel] = useState(0); const [jobs, setJobs] = useState<string[]>([]); const [inSrc, setInSrc] = useState('PGM'); const [free, setFree] = useState('n/a');
  useEffect(() => { (navigator as any).storage?.estimate?.().then((e: any) => e && setFree(Math.round((e.quota - e.usage) / 1048576) + ' MB')).catch(() => {}); }, []);
  const capture = async () => { const d = await grab(inSrc === 'PGM' ? prog : SRC[+inSrc - 1] || prog); if (d) { setCaps(c => { const n = [d, ...c].slice(0, 15); return n; }); setSel(0); } };
  const kb = Math.round(caps.reduce((n, c) => n + c.length * 0.75, 0) / 1024);
  const dl = (d: string) => { const a = document.createElement('a'); a.href = d; a.download = `capture-${Date.now()}.jpg`; a.click(); };
  const ovl = (n: string) => <div className="h-full flex flex-col items-center justify-center gap-2 text-[13px] text-[#cfd8e3]"><div>{n} on the program output</div><button onClick={() => toggleOverlay(n)} className={'px-8 py-3 rounded-[3px] border border-[#0d1014] font-bold ' + (overlays[n] ? 'bg-[#e53935] text-white' : 'bg-[#cfd6e0] text-[#1f242c]')}>{overlays[n] ? 'ON AIR, click to hide' : 'SHOW ' + n.toUpperCase()}</button></div>;
  return (
    <div className={pnl + ' flex flex-col min-h-0 min-w-0 w-full h-full'}>
      {v3 && <div className={bar}>OTHER CONTROLS</div>}
      <Tabs list={TABS} cur={tab} set={t => t !== '3D TEXT' && setTab(t)} />
      <div className="flex-1 min-h-0 p-1.5 overflow-hidden">
        {tab === 'AUDIO MIXER' && <div className="h-full flex flex-col gap-1"><div className="flex-1 min-h-0 flex gap-1">{STR.map(x => <Strip key={x.l} x={x} />)}</div><div className="flex items-center gap-2 shrink-0 text-[12px]"><Ico c="◀" f={() => setPage(Math.max(1, page - 1))} /><span className="bg-[#0e1013] border border-[#0d1014] px-3">{page}</span><Ico c="▶" f={() => setPage(page + 1)} /><button className="px-5 py-0.5 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" title="Fade all inputs out, press again to fade back in" onClick={async () => { const ins = STR.filter(z => !z.master); const down = !fadedOut; setFadedOut(down); for (let i = 1; i <= 10; i++) { ins.forEach(z => setVolume(z.inp, down ? (faders[z.inp] ?? 1) * (10 - i) / 10 : (faders[z.inp] ?? 1) * i / 10)); await new Promise(r => setTimeout(r, 100)); } }}>FADE</button></div></div>}
        {tab === 'MS 1' && <MediaSlot input="Media Clip" />}{tab === 'MS 2' && <MediaSlot input="Media Sequencer" />}
        {tab === 'LOGO' && <LogoTab />}{tab === 'TICKER' && <TickerTab />}
        {(tab === 'INPUT PREVIEWS' || tab === 'MULTIVIEWER') && <InputsTab names={[...INPUTS]} prog={prog} prev={prev} preview={preview} program={program} Fallback={Thumb} />}
        {tab === 'FX SEQUENCER' && <FxSequencer scenes={[...SRC, 'Replay']} trans={trans} transList={TRANSITIONS} prog={prog} prev={prev} setTrans={setTrans} preview={preview} mix={mix} />}
        {tab === 'SCHEDULER' && <SchedulerTab />}
        {tab === 'OVERLAY' && <OverlayTab />}
        {tab === 'CLOCK' && <ClockTab />}{tab === 'FILTERS' && <FiltersTab />}{tab === 'PLAYLIST' && <PlaylistTab />}
        {tab === 'REPLAY' && <ReplayTab />}
        {tab === 'CAPTURE' && <CaptureTab prog={prog} sources={SRC} />}
      </div>
    </div>
  );
}

// ---------- Bus rows ----------
const COLS2 = ['1', '2', 'GFX1', 'GFX2', 'DDR1', 'DDR2', 'MS 1', 'MS 2'];
const COLS3 = ['1', '2', '3', '4', 'GFX1', 'GFX2', 'DDR1', 'DDR2', 'MS 1', 'MS 2'];
const MAP2: Record<string, string> = { '1': 'Input 1', '2': 'Input 2', DDR1: 'Media Clip', DDR2: 'Media Sequencer', 'MS 1': 'Input 3', 'MS 2': 'Input 4' };
const MAP3: Record<string, string> = { '1': 'Input 1', '2': 'Input 2', '3': 'Input 3', '4': 'Input 4', DDR1: 'Media Clip', DDR2: 'Media Sequencer' };
const glass = (tone: 'g' | 'r' | 'n' | 'd', v3?: boolean): React.CSSProperties => {
  const tint = tone === 'r' ? '255,64,48' : tone === 'n' ? '40,220,90' : tone === 'd' ? '120,135,155' : '170,200,235';
  const a = tone === 'd' ? .10 : tone === 'g' ? .22 : .55;
  return { aspectRatio: '1 / 1', height: '80%', maxWidth: '100%', margin: '0 auto', borderRadius: v3 ? 9 : 7,
    background: `linear-gradient(180deg, rgba(255,255,255,${tone === 'd' ? .10 : .40}) 0%, rgba(255,255,255,.06) 48%, rgba(255,255,255,0) 50%), radial-gradient(120% 90% at 50% 100%, rgba(${tint},${a + .2}) 0%, rgba(${tint},${a}) 55%, rgba(${tint},${a * .6}) 100%), rgba(18,26,36,.55)`,
    backdropFilter: 'blur(3px) saturate(1.4)',
    border: `1px solid rgba(${tone === 'd' ? '150,165,185' : '230,240,255'},${tone === 'd' ? .25 : .65})`,
    boxShadow: `inset 0 1px 0 rgba(255,255,255,${tone === 'd' ? .25 : .75}), inset 0 -6px 10px rgba(${tint},${tone === 'd' ? .08 : .30}), 0 4px 8px rgba(0,0,0,.55)` + (tone === 'r' || tone === 'n' ? `, 0 0 14px rgba(${tint},.75)` : ''),
    color: tone === 'd' ? '#6f7c8c' : '#f3f8ff', textShadow: '0 1px 2px rgba(0,0,0,.7)', fontWeight: 700, fontSize: 13 };
};
function Bus({ v3 }: { v3?: boolean }) {
  const { prog, prev, preview, program, overlays, toggleOverlay } = useStore();
  const cols = v3 ? COLS3 : COLS2, map = v3 ? MAP3 : MAP2; const [busSel, setBusSel] = useState('A'); const [sw, setSw] = useState(false);
  const gfx: Record<string, string> = { GFX1: 'Logo', GFX2: 'Lower third' };
  const grid = { gridTemplateColumns: `repeat(${cols.length},1fr)` };
  const busGo = (bus: string, sc: string) => { const st = useStore.getState() as any; if (bus === 'A') st.program(sc); else if (bus === 'B') st.preview(sc); else { st.preview(sc); setTimeout(() => (bus === 'C' ? st.cut() : st.mix()), 250); } };
  const Row = ({ label, kind }: { label: string; kind: 'A' | 'B' | 'C' | 'D' }) => (
    <div className="flex items-center gap-1 min-h-0 flex-1">
      <span className="w-[38px] text-[12px] text-[#9fb0c4] text-right pr-1 shrink-0">{label}</span>
      <div className="flex-1 grid gap-1.5 h-full" style={grid}>
        {cols.map(c => { const sc = map[c]; const g = gfx[c];
          const on = sc ? (kind === 'A' || kind === 'C' || kind === 'D' ? prog === sc : prev === sc) : false;
          const onG = g ? !!overlays[g] : false;
          return <div key={c} className="flex items-center justify-center h-full min-w-0"><button style={glass((on && kind !== 'B') || onG ? 'r' : on ? 'n' : 'g', v3)} title={sc ? (sw ? 'On Bus: goes to bus ' + busSel : { A: 'Program', B: 'Preview', C: 'Cut to program', D: 'Fade to program' }[kind]) : g ? 'Overlay on or off' : 'no input'} onClick={() => { if (sc) busGo(sw ? busSel : kind, sc); else if (g) toggleOverlay(g); }}>{c}</button></div>; })}
      </div>
    </div>
  );
  return (
    <div className={pnl + ' flex flex-col gap-1 min-h-0 w-full h-full'}>
      {v3 && <div className={bar}>SWITCHER</div>}
      <div className="flex items-center gap-1.5 px-2 shrink-0 text-[12px] text-[#cfd8e3]">
        <button onClick={() => setSw(!sw)} className={'w-7 h-3.5 rounded-full border border-[#0d1014] ' + (sw ? 'bg-[#3aa7c9]' : 'bg-[#2a313b]')} title="On Bus: every source button goes to the bus chosen by BUS A/B/C/D (A program, B preview, C cut, D fade)" /><span>On Bus</span><span className="ml-2">BUS</span>
        {['A', 'B', 'C', 'D'].map(b => <button key={b} onClick={() => setBusSel(b)} className={'w-6 h-5 text-[12px] border border-[#0d1014] ' + (busSel === b ? 'bg-[#e8821e] text-white' : 'bg-[#2b323c] text-[#9fb0c4]')}>{b}</button>)}
        {([['◍', 'Fade to black', () => useStore.getState().ftb()], ['▤', 'Use Slide transition', () => useStore.getState().setTrans('Slide')], ['◐', 'Use Fade transition', () => useStore.getState().setTrans('Fade')], ['☼', 'Use Swipe transition', () => useStore.getState().setTrans('Swipe')], ['⚙', 'Output settings', () => window.dispatchEvent(new Event('remix-open-output'))], ['▶', 'Take preview to program (mix)', () => useStore.getState().mix()]] as [string, string, () => void][]).map(([c, t, f]) => <Ico key={c} c={c} t={t} f={f} />)}
        <span className="text-[#9fb0c4] ml-1">Blue 1</span><span className="flex-1" /><Ico c="↻" t="Reconnect to OBS and reload scenes" f={() => (useStore.getState() as any).connect()} />
      </div>
      <div className="flex-1 min-h-0 flex flex-col gap-1 px-2 pb-2">
        <Row label={v3 ? 'S - C' : 'C'} kind="C" /><Row label={v3 ? 'S - D' : 'D'} kind="D" />
        {v3 && <div className="h-2 text-[11px] text-[#7d8998] flex pl-[54px]">{COLS3.slice(0, 4).map(c => <span key={c} className="flex-1 text-center">9</span>)}<span className="flex-[6]" /></div>}
        <Row label={v3 ? '1 - A' : 'A'} kind="A" /><Row label={v3 ? 'T - B' : 'B'} kind="B" />
      </div>
    </div>
  );
}

// ---------- Transition controls + lever ----------
function Lever({ v3 }: { v3?: boolean }) {
  const { mix } = useStore(); const trStart = useStore(s => s.trStart); const rate = useStore(s => s.rate);
  const [p, setP] = useState(0); const [dragging, setDragging] = useState(false); const box = useRef<HTMLDivElement>(null); const drag = useRef(false); const last = useRef(0);
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const H = 28; // handle height in px
  // Follow the real transition: while a transition runs (AUTO, MIX, timed), the handle moves with its progress.
  useEffect(() => { if (!trStart || drag.current) return; let id = 0; const tick = () => { if (drag.current) return; const v = Math.min(1, (Date.now() - trStart) / Math.max(50, rate)); setP(v); if (v < 1) id = requestAnimationFrame(tick); else setTimeout(() => { if (!drag.current) setP(0); }, 200); }; tick(); return () => cancelAnimationFrame(id); }, [trStart, rate]);
  const running = !!trStart && !dragging;
  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); const y = e.clientY - r.top - r.height * (0.043 + 0.0365); return Math.min(1, Math.max(0, y / (r.height * 0.844))); };
  const send = (v: number, release: boolean) => obsCall('SetTBarPosition', { position: v, release });
  const move = (e: React.PointerEvent) => { if (!drag.current) return; const v = at(e); setP(v); const n = performance.now(); if (n - last.current > 33) { last.current = n; send(v, false); } };
  const up = async (e: React.PointerEvent) => {
    if (!drag.current) return; drag.current = false; setDragging(false);
    let v = at(e); if (v > 0.9) v = 1; else if (v < 0.1) v = 0; // snap to the ends
    setP(v); const r = await send(v, true); if (!r.ok && v >= 1) mix();
    setTimeout(() => setP(0), v >= 1 ? 500 : 80); };
  const pct = Math.round(p * 100); const smooth = reduced ? 'none' : (dragging || running ? 'none' : 'top .35s cubic-bezier(.2,.9,.3,1.2)');
  const st = p >= 0.98 && !running ? 2 : (p > 0.02 || running || dragging) ? 1 : 0;
  return (
    <div className="absolute inset-0" data-testid="tlever">
      <div className="absolute inset-0 pointer-events-none" data-testid="tlights">
        <span data-el="lred" title="Red: live, no transition running (handle at start)" className="absolute -translate-x-1/2 -translate-y-1/2 w-[5px] h-[5px] rotate-45" style={{ left: '10%', top: '9.7%', background: st === 0 ? '#ff4a3a' : '#7a3a34', boxShadow: st === 0 ? '0 0 8px #ff3b2a' : 'none' }} />
        <span data-el="larrow" title="Arrow: transition in progress or held between" className="absolute -translate-x-1/2 -translate-y-1/2 text-[10px] leading-none" style={{ left: '10%', top: '50.6%', color: st === 1 ? '#f4f6f8' : '#7d838b', textShadow: st === 1 ? '0 0 7px #fff' : 'none' }}>▶</span>
        <span data-el="lgreen" title="Green: transition finished (handle at end)" className="absolute -translate-x-1/2 -translate-y-1/2 w-[5px] h-[5px] rounded-full" style={{ left: '10%', top: '92%', background: st === 2 ? '#4cd964' : '#2f6a3a', boxShadow: st === 2 ? '0 0 8px #3be05a' : 'none' }} />
      </div>
      <div ref={box} className="absolute inset-0 touch-none select-none" data-testid="tbar" onPointerDown={e => { drag.current = true; setDragging(true); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); const v = at(e); setP(v); send(v, false); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div data-el="slot" className="absolute -translate-x-1/2" style={{ left: '50%', top: '11.6%', bottom: '4%', width: '10.8%' }}><div className="absolute inset-y-0 rounded-full" style={{ left: '12%', right: '12%', background: 'linear-gradient(90deg,#000 0%,#34373b 20%,#060606 50%,#000 100%)', boxShadow: '0 0 0 1px #15181c, 0 1px 0 #3a3f46' }} /></div>
        <div data-el="handle" className="absolute -translate-x-1/2 cursor-grab active:cursor-grabbing flex" title={pct + '%'} style={{ left: '50%', width: '59.5%', height: '8.0%', top: `${3.9 + 84.4 * p}%`, transition: smooth, filter: (dragging || running) && !reduced ? 'drop-shadow(0 0 8px #5fd0ee)' : 'drop-shadow(0 4px 4px rgba(0,0,0,.7))' }}>
          <div className="flex-1 rounded-l-[16px] rounded-r-[2px] border border-[#3a3f46]" style={{ clipPath: 'polygon(0 0,100% 12%,100% 88%,0 100%)', background: 'linear-gradient(180deg,#f5f6f7 0%,#c9ced3 35%,#8b9299 55%,#c3c8cd 80%,#757c84 100%)' }} />
          <div className="w-[4px] bg-[#0a0b0d]" />
          <div className="flex-1 rounded-r-[16px] rounded-l-[2px] border border-[#3a3f46]" style={{ clipPath: 'polygon(0 12%,100% 0,100% 100%,0 88%)', background: 'linear-gradient(180deg,#f5f6f7 0%,#c9ced3 35%,#8b9299 55%,#c3c8cd 80%,#757c84 100%)' }} />
          <span data-el="badge" title="Logo badge (one logo file: src/renderer/brand/logo.svg)" className="absolute pointer-events-none rounded-full flex items-center justify-center" style={{ left: '50%', top: '50%', width: '34%', aspectRatio: '1 / 1', transform: 'translate(-50%,-50%)', background: 'radial-gradient(circle at 35% 30%,#2a2e34,#0b0c0e)', boxShadow: '0 0 0 1.5px #4a5058, inset 0 1px 2px rgba(255,255,255,.25)' }}><img src={logo} alt="" draggable={false} style={{ width: '72%', height: '72%' }} /></span></div>
      </div>
    </div>
  );
}
const GlossBtn = ({ c, f, on, t }: { c: string; f: () => void; on?: boolean; t?: string }) => <div className="rounded-[7px] p-[1.8px] h-full w-full" style={{ background: on ? 'linear-gradient(#2a8fb0,#1b5f78)' : 'linear-gradient(rgba(150,152,154,.55),rgba(95,97,99,.55))', boxShadow: on ? '0 0 16px 3px #1fc6f2, 0 0 4px #7fe6ff' : '0 2px 4px rgba(0,0,0,.45)' }}><button title={t} onClick={f} className="w-full h-full rounded-[5px] text-[7.5px] font-extrabold active:brightness-90 leading-none" style={on ? { color: '#052733', background: 'linear-gradient(#bff3ff 0%,#4fd3f5 50%,#19a9d4 100%)', boxShadow: 'inset 0 1px 0 #e9fbff', border: '1px solid #e9fbff' } : { color: '#0c0d0e', background: 'linear-gradient(115deg,#d4d4d4 0%,#b2b2b2 30%,#9c9c9c 52%,#a8a8a8 53%,#8f8f8f 78%,#b4b4b4 100%)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.75), inset 0 -2px 3px rgba(0,0,0,.18)' }}>{c}</button></div>;
function TransCtl({ v3 }: { v3?: boolean }) {
  const { setTrans, rate, cut, mix, ftb } = useStore(); const [dve, setDve] = useState(true);
  // Every box below is the reference image's pixel box (1120 x 905 panel, origin x 0 / y 45) converted to percent.
  const R = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ position: 'absolute', left: (x / 1120 * 100) + '%', top: ((y - 45) / 905 * 100) + '%', width: (w / 1120 * 100) + '%', height: (h / 905 * 100) + '%' });
  const lab = (id: string, t: string, x: number, y: number, w: number) => <div data-el={id} className="text-[9px] tracking-wide text-[#c5cbd2] text-center leading-none flex items-center justify-center" style={R(x, y, w, 26)}>{t}</div>;
  const rb = (id: string, x: number, y: number, w: number) => <div data-el={id} className="bg-[#0b0c0e] text-[#2fa8dc] text-[9px] text-center border border-[#050607] shadow-[inset_0_1px_3px_#000] flex items-center justify-center" style={R(x, y, w, 55)}>{Math.max(1, Math.round(rate / 250))}</div>;
  const bt = (id: string, x: number, y: number, node: React.ReactNode) => <div data-el={id} style={R(x, y, 102, 103)}>{node}</div>;
  return (
    <div data-el="panel" className="relative w-full h-full min-h-0 bg-[#2b2c2e] border border-[#0d1014] rounded-[3px] text-[#e6ebf2] shadow-[0_3px_8px_rgba(0,0,0,.55)] overflow-hidden">
      <div data-el="hdr" className="absolute text-[9px] tracking-wider text-[#aeb4bb] bg-[#1c1e20] border-b border-[#08090a] flex items-center pl-[8.6%]" style={R(0, 45, 1120, 40)}>TRANSITION CONTROLS</div>
      <div className="absolute bg-[#2a2b2d] border-l border-r border-[#0f1113]" style={R(540, 85, 370, 860)}><Lever v3={v3} /></div>
      {bt('mix', 98, 152, <GlossBtn c="MIX" on={!dve} f={() => { setDve(false); setTrans('Fade'); mix(); }} t="Mix: take with a Fade" />)}
      {bt('dve', 273, 152, <GlossBtn c="DVE" on={dve} f={() => { setDve(true); setTrans('Slide'); mix(); }} t="DVE: take with a Slide transition" />)}
      {lab('ratel1', 'RATE', 105, 306, 92)}{lab('ratel2', 'RATE', 285, 306, 92)}{rb('rate1', 105, 350, 92)}{rb('rate2', 285, 350, 92)}
      {bt('cut', 98, 785, <GlossBtn c="CUT" f={cut} t="Cut" />)}
      {bt('auto', 273, 785, <GlossBtn c="AUTO" f={mix} t="Auto take with the set rate" />)}
      <button data-el="film" title="Use Stinger transition" onClick={() => setTrans('Stinger')} className="rounded-[3px] bg-[#3a3d41] text-[#6b7078] text-[16px] leading-none hover:text-[#aab] flex items-center justify-center" style={R(948, 320, 100, 90)}><span className="relative text-[#6b7078]">🎞<span className="absolute inset-0 flex items-center justify-center text-[12px] text-[#c9ced3]">↻</span></span></button>
      {lab('ratel3', 'RATE', 962, 650, 92)}{rb('rate3', 962, 692, 92)}
      {bt('ftb', 962, 785, <GlossBtn c="FTB" f={ftb} t="Fade to black" />)}
    </div>
  );
}

// Extras moved out of the transition controls panel (Transition tab strip, "Trans Setup").
function TransSetup({ v3 }: { v3?: boolean }) {
  const { setRate, rate } = useStore(); const [spd, setSpd] = useState(2); const [dir, setDir] = useState(1);
  const lab = 'text-[10px] text-[#cfd8e3] leading-none';
  return (
    <div className="flex flex-col gap-1 h-full" data-testid="transsetup">
      <div className="flex gap-1.5 items-start"><div className="w-[52px] h-[38px] bg-gradient-to-b from-[#9aa3ad] to-[#59626d] flex items-center justify-center text-[22px] text-[#e9edf2] font-bold">A</div>
        <div className="flex-1 min-w-0"><div className="bg-[#0e1013] text-center text-[12px] text-[#3a8fd6] font-mono">{v3 ? '000000' : '100000'}</div>
          <button className="mt-1 w-full text-[10px] bg-[#2b323c] border border-[#0d1014] text-[#cfd8e3]" title="Set the transition time in milliseconds" onClick={() => { const v = prompt('Transition time in milliseconds', String(rate)); const n = v ? parseInt(v, 10) : NaN; if (n > 0) setRate(n); }}>⚙ {rate} ms</button></div></div>
      <div><div className={lab}>{v3 ? 'DVE SPEED' : 'OVE SPEED'}</div><div className="grid grid-cols-5 gap-[2px] mt-[2px]">{Array.from({ length: 10 }, (_, i) => <button key={i} onClick={() => { setSpd(i + 1); setRate((i + 1) * 250); }} className={(v3 ? 'rounded-[2px] ' : 'rounded-full ') + 'h-[17px] text-[10px] border border-[#0d1014] ' + (spd === i + 1 ? (v3 ? 'bg-[#e8821e]' : 'bg-[#2f8f83]') + ' text-white' : 'bg-[#2b323c] text-[#9fb0c4]')}>{i + 1}</button>)}</div></div>
      <div><div className={lab}>DIRECTION</div><div className="flex gap-[2px] mt-[2px]">{['◀', '▶', '▶◀'].map((c, i) => <button key={c} onClick={() => { setDir(i); localStorage.setItem('remix-dir-alt', i === 2 ? '1' : '0'); if (i < 2) obsCall('SetCurrentSceneTransitionSettings', { transitionSettings: { direction: i === 0 ? 'left' : 'right' }, overlay: true }); }} title={i < 2 ? 'Direction for Swipe/Slide (OBS setting)' : 'Alternate: flips left and right on every take'} className={'px-1.5 text-[10px] border border-[#0d1014] ' + (dir === i ? 'bg-[#e8821e] text-white' : 'bg-[#2b323c] text-[#9fb0c4]')}>{c}</button>)}
        <button className="text-[#9fb0c4] text-[12px] ml-1 hover:text-white" title="Up/down direction for Swipe/Slide (click to toggle)" onClick={() => { const u = localStorage.getItem('remix-vdir') !== 'up'; localStorage.setItem('remix-vdir', u ? 'up' : 'down'); obsCall('SetCurrentSceneTransitionSettings', { transitionSettings: { direction_vertical: u ? 'up' : 'down' }, overlay: true }); }}>↑↓</button></div></div>
    </div>
  );
}

// ---------- Players ----------
function Player({ n, input, v3 }: { n: number; input: string; v3?: boolean }) {
  const { prog, prev } = useStore(); const [pos, setPos] = useState(0); const [dur, setDur] = useState(0); const [state, setState] = useState(''); const [lock, setLock] = useState(false); const [loop, setLoop] = useState(true);
  const [vol, setVol] = useState(100); const [muted, setMuted] = useState(false); const [gear, setGear] = useState(false); const [spd, setSpd] = useState(100); const [ndi, setNdi] = useState('');
  useEffect(() => { let on = true; const poll = async () => { const r = await obsCall('GetMediaInputStatus', { inputName: input }); if (on && r.ok) { if (typeof r.data.mediaCursor === 'number') setPos(r.data.mediaCursor / 1000); if (typeof r.data.mediaDuration === 'number') setDur(r.data.mediaDuration / 1000); setState(String(r.data.mediaState || '').replace('OBS_MEDIA_STATE_', '').toLowerCase()); } }; poll(); const id = setInterval(poll, 500); return () => { on = false; clearInterval(id); }; }, [input]);
  useEffect(() => { (async () => { const v = await obsCall('GetInputVolume', { inputName: input }); if (v.ok && typeof v.data.inputVolumeMul === 'number') setVol(Math.round(Math.cbrt(v.data.inputVolumeMul) * 100)); const m = await obsCall('GetInputMute', { inputName: input }); if (m.ok) setMuted(!!m.data.inputMuted); const st = await obsCall('GetInputSettings', { inputName: input }); if (st.ok) { const o = st.data.inputSettings || {}; if (typeof o.looping === 'boolean') setLoop(o.looping); if (typeof o.speed_percent === 'number') setSpd(o.speed_percent); } })(); }, [input]);
  const setSettings = (o: Record<string, unknown>) => obsCall('SetInputSettings', { inputName: input, inputSettings: o, overlay: true });
  const b = (c: string, f: () => void, tt: string, on?: boolean) => <button title={tt} onClick={f} className={'flex-1 text-[12px] hover:bg-[#2b323c] rounded-[2px] py-0 ' + (on ? 'text-[#3aa7c9]' : 'text-[#cfd8e3]')}>{c}</button>;
  const ib = (c: string, tt: string, f: () => void, on?: boolean) => <Ico flat c={c} t={tt} f={f} on={on} />;
  const seek = (e: React.PointerEvent<HTMLDivElement>) => { if (lock || dur <= 0) return; const r = e.currentTarget.getBoundingClientRect(); const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); setPos(f * dur); obsCall('SetMediaInputCursor', { inputName: input, mediaCursor: Math.round(f * dur * 1000) }); };
  const checkNdi = async () => { const r = await obsCall('GetInputKindList', { unversioned: false }); const k: string[] = r.ok ? r.data.inputKinds : []; setNdi(k.some(x => /ndi/i.test(x)) ? 'NDI plugin found in OBS' : 'NDI plugin not found in OBS'); setTimeout(() => setNdi(''), 3500); };
  return (
    <div className="flex flex-col min-h-0 min-w-0 flex-1 relative">
      <div className={bar + ' ml-[54px]'}>{'DIGITAL PLAYER ' + n}</div>
      <div className="flex-1 min-h-0 flex gap-1">
        <div className="grid grid-cols-2 content-start gap-[2px] pt-1 w-[54px] shrink-0">{<OpenMedia flat input={input} />}{ib(lock ? '🔒' : '🔓', lock ? 'Locked: transport, seek and loop are blocked. Click to unlock' : 'Lock this player (blocks transport, seek and loop)', () => setLock(!lock), lock)}{ib(muted ? '🔇' : '🔊', 'Mute or unmute this player', async () => { await toggleMute(input); const m = await obsCall('GetInputMute', { inputName: input }); if (m.ok) setMuted(!!m.data.inputMuted); })}{ib('⚙', 'Player settings: speed', () => setGear(!gear), gear)}</div>
        <div className={'flex-1 min-w-0 overflow-hidden border-2 bg-[#0c0d0f] ' + (prog === input ? 'border-[#e53935]' : prev === input ? 'border-[#2f9e4f]' : 'border-[#0d1014]')}><Thumb name={input} contain /></div>
        <input type="range" min={0} max={100} value={vol} title={'Volume ' + vol + '%'} disabled={lock} onChange={e => { const v = +e.target.value; setVol(v); obsCall('SetInputVolume', { inputName: input, inputVolumeMul: Math.pow(v / 100, 3) }); }} className="w-[12px] shrink-0 accent-[#3aa7c9]" style={{ writingMode: 'vertical-lr', direction: 'rtl' } as React.CSSProperties} />
      </div>
      {gear && <div className="absolute z-20 left-[44px] top-[18px] bg-[#1b2027] border border-[#3a4450] p-1 text-[11px] text-[#cfd8e3] flex items-center gap-1 shadow-lg">Speed{[50, 100, 150, 200].map(v => <button key={v} onClick={() => { setSpd(v); setSettings({ speed_percent: v }); }} className={'px-1 border border-[#0d1014] ' + (spd === v ? 'bg-[#e8821e] text-white' : 'bg-[#2b323c]')}>{v}%</button>)}<button onClick={() => setGear(false)} className="px-1">x</button></div>}
      <div className={'h-[7px] shrink-0 mx-[56px] my-[2px] bg-[#0e1013] border border-[#0d1014] rounded-full relative ' + (lock ? 'opacity-40' : 'cursor-pointer')} onPointerDown={seek} title="Click to seek"><div className="absolute left-0 top-0 bottom-0 rounded-full bg-gradient-to-r from-[#1f6fa8] to-[#3aa7c9]" style={{ width: (dur > 0 ? Math.min(100, pos / dur * 100) : 0) + '%' }} /></div>
      <div className={'flex shrink-0 pl-[54px]' + (lock ? ' pointer-events-none opacity-40' : '')}>{b('|◀', () => act(input, 'PREVIOUS'), 'Previous')}{b('◀◀', () => act(input, 'RESTART'), 'Restart')}{b('▶', () => act(input, 'PLAY'), 'Play', state === 'playing')}{b('❚❚', () => act(input, 'PAUSE'), 'Pause', state === 'paused')}{b('▶▶', () => act(input, 'NEXT'), 'Next')}{b('▶|', () => act(input, 'STOP'), 'Stop', state === 'stopped')}<button onClick={() => { const v = !loop; setLoop(v); setSettings({ looping: v }); }} className={'flex-1 text-[12px] ' + (loop ? 'text-[#e8821e]' : 'text-[#5d6978]')} title={'Loop ' + (loop ? 'on' : 'off') + ' (OBS looping setting)'}>⟳</button></div>
      <div className="flex shrink-0 items-center bg-[#0e1013]"><button onClick={checkNdi} title="Check whether OBS has the NDI plugin (NDI itself is not driven from here)" className="text-[9px] font-bold px-1 ml-1 text-[#8fb3ff] bg-[#1c2a4a] border border-[#0d1014]">NDI</button><span className="flex-1 text-center font-mono text-[#3aa7c9] text-[14px]">{ndi ? <span className="text-[10px] text-[#cfd8e3]">{ndi}</span> : ff(pos)}</span></div>
    </div>
  );
}
function Gfx({ n, o, img }: { n: number; o: string; img: string }) {
  const { overlays, toggleOverlay } = useStore(); const [lock, setLock] = useState(false);
  return (
    <div className="flex flex-col min-h-0 min-w-0 flex-1">
      <div className={bar + ' ml-[30px]'}>{'GRAPHIC ' + n}</div>
      <div className="flex-1 min-h-0 flex gap-1"><div className="flex flex-col gap-1 pt-1"><OpenMedia flat input="Media Sequencer" /><Ico flat c={lock ? "🔒" : "🔓"} t="Lock this slot (blocks clicks that toggle the overlay)" on={lock} f={() => setLock(!lock)} /></div>
        <button onClick={() => { if (!lock) toggleOverlay(o); }} className={'flex-1 min-w-0 relative overflow-hidden border-2 ' + (overlays[o] ? 'border-[#e53935]' : 'border-[#0d1014]')} title={o + ' overlay (wired)'}><img src={img} className="w-full h-full object-cover" /><span className="absolute left-0 bottom-0 bg-black/70 text-[11px] px-1">{o}{overlays[o] ? ' ON' : ''}</span></button></div>
    </div>
  );
}
// Media players placed from the reference image's pixel boxes (panel origin x 15 / y 0, size 1243 x 828).
const MR = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ position: 'absolute', left: ((x - 15) / 1243 * 100) + '%', top: (y / 828 * 100) + '%', width: (w / 1243 * 100) + '%', height: (h / 828 * 100) + '%' });
function PlayerAbs({ n, input, ox }: { n: number; input: string; ox: number }) {
  const { prog, prev } = useStore(); const [pos, setPos] = useState(0); const [dur, setDur] = useState(0); const [state, setState] = useState(''); const [lock, setLock] = useState(false); const [loop, setLoop] = useState(true);
  const [vol, setVol] = useState(100); const [muted, setMuted] = useState(false); const [gear, setGear] = useState(false); const [spd, setSpd] = useState(100); const [ndi, setNdi] = useState('');
  const id = 'dp' + n; const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { let on = true; const poll = async () => { const r = await obsCall('GetMediaInputStatus', { inputName: input }); if (on && r.ok) { if (typeof r.data.mediaCursor === 'number') setPos(r.data.mediaCursor / 1000); if (typeof r.data.mediaDuration === 'number') setDur(r.data.mediaDuration / 1000); setState(String(r.data.mediaState || '').replace('OBS_MEDIA_STATE_', '').toLowerCase()); } }; poll(); const t = setInterval(poll, 500); return () => { on = false; clearInterval(t); }; }, [input]);
  useEffect(() => { (async () => { const v = await obsCall('GetInputVolume', { inputName: input }); if (v.ok && typeof v.data.inputVolumeMul === 'number') setVol(Math.round(Math.cbrt(v.data.inputVolumeMul) * 100)); const m = await obsCall('GetInputMute', { inputName: input }); if (m.ok) setMuted(!!m.data.inputMuted); const st = await obsCall('GetInputSettings', { inputName: input }); if (st.ok) { const o = st.data.inputSettings || {}; if (typeof o.looping === 'boolean') setLoop(o.looping); if (typeof o.speed_percent === 'number') setSpd(o.speed_percent); } })(); }, [input]);
  const setSettings = (o: Record<string, unknown>) => obsCall('SetInputSettings', { inputName: input, inputSettings: o, overlay: true });
  const X = (x: number, y: number, w: number, h: number) => MR(x + ox, y, w, h);
  const ic = (el: string, c: string, tt: string, f: () => void, box: number[], on?: boolean) => <button data-el={id + el} title={tt} onClick={f} className={'flex items-center justify-center text-[13px] ' + (on ? 'text-[#3aa7c9]' : 'text-[#aeb4bb] hover:text-white')} style={X(box[0], box[1], box[2], box[3])}>{c}</button>;
  const tbtn = (c: string, f: () => void, tt: string, on?: boolean) => <button title={tt} onClick={f} className={'flex-1 min-w-0 text-[11px] leading-none ' + (on ? 'text-[#3aa7c9]' : 'text-[#cfd8e3] hover:text-white')}>{c}</button>;
  const seek = (e: React.PointerEvent<HTMLDivElement>) => { if (lock || dur <= 0) return; const r = e.currentTarget.getBoundingClientRect(); const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); setPos(f * dur); obsCall('SetMediaInputCursor', { inputName: input, mediaCursor: Math.round(f * dur * 1000) }); };
  const checkNdi = async () => { const r = await obsCall('GetInputKindList', { unversioned: false }); const k: string[] = r.ok ? r.data.inputKinds : []; setNdi(k.some(x => /ndi/i.test(x)) ? 'NDI plugin found' : 'NDI plugin not found'); setTimeout(() => setNdi(''), 3000); };
  const openFile = async (f?: File) => { if (!f) return; const path = (window as any).remixFiles?.path?.(f) || (f as any).path; if (!path) { alert('Could not read the file path.'); return; } await obsCall('SetInputSettings', { inputName: input, inputSettings: { local_file: path, is_local_file: true }, overlay: true }); };
  const border = prog === input ? '#e53935' : prev === input ? '#2f9e4f' : '#0d1014';
  return <>
    <div data-el={id + 'title'} className="bg-[#161a20] text-center text-[12px] tracking-wider text-[#cfd8e3] flex items-center justify-center" style={X(108, 354, 475, 36)}>{'DIGITAL PLAYER ' + n}</div>
    <div data-el={id + 'frame'} className="bg-[#0c0d0f] border-2 overflow-hidden" style={{ ...X(108, 403, 475, 225), borderColor: border }}><div className="mx-auto h-full" style={{ width: '83.8%' }}><Thumb name={input} contain /></div></div>
    <input ref={fileRef} type="file" accept="video/*,audio/*,.mkv,.mov,.mp4,.mp3,.wav" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; openFile(f); }} />
    {ic('folder', '📂', 'Open a video or audio file into this player', () => fileRef.current?.click(), [33, 412, 40, 30])}
    {ic('lock', lock ? '🔒' : '🔓', lock ? 'Locked: transport, seek, loop and volume are blocked. Click to unlock' : 'Lock this player', () => setLock(!lock), [36, 465, 28, 42], lock)}
    {ic('spk', muted ? '🔇' : '🔊', 'Mute or unmute this player', async () => { await toggleMute(input); const m = await obsCall('GetInputMute', { inputName: input }); if (m.ok) setMuted(!!m.data.inputMuted); }, [33, 555, 40, 32])}
    {ic('gear', '⚙', 'Player settings: speed', () => setGear(!gear), [22, 618, 44, 44], gear)}
    {gear && <div className="absolute z-20 bg-[#1b2027] border border-[#3a4450] p-1 text-[10px] text-[#cfd8e3] flex items-center gap-1 shadow-lg" style={X(70, 560, 330, 40)}>Speed{[50, 100, 150, 200].map(v => <button key={v} onClick={() => { setSpd(v); setSettings({ speed_percent: v }); }} className={'px-1 border border-[#0d1014] ' + (spd === v ? 'bg-[#e8821e] text-white' : 'bg-[#2b323c]')}>{v}%</button>)}<button onClick={() => setGear(false)} className="px-1">x</button></div>}
    <input data-el={id + 'vol'} type="range" min={0} max={100} value={vol} title={'Volume ' + vol + '%'} disabled={lock} onChange={e => { const v = +e.target.value; setVol(v); obsCall('SetInputVolume', { inputName: input, inputVolumeMul: Math.pow(v / 100, 3) }); }} className="accent-[#aeb4bb]" style={{ ...X(596, 375, 12, 247), writingMode: 'vertical-lr', direction: 'rtl' } as React.CSSProperties} />
    <div data-el={id + 'prog'} className={'bg-[#0e1013] border border-[#0d1014] rounded-full ' + (lock ? 'opacity-40' : 'cursor-pointer')} onPointerDown={seek} title="Click to seek" style={X(117, 655, 428, 14)}><div className="h-full rounded-full bg-gradient-to-r from-[#1f6fa8] to-[#3aa7c9]" style={{ width: (dur > 0 ? Math.min(100, pos / dur * 100) : 0) + '%' }} /></div>
    <div data-el={id + 'trans'} className={'flex items-center ' + (lock ? 'pointer-events-none opacity-40' : '')} style={X(115, 696, 440, 38)}>{tbtn('|◀', () => act(input, 'PREVIOUS'), 'Previous')}{tbtn('◀◀', () => act(input, 'RESTART'), 'Restart')}{tbtn('▶', () => act(input, 'PLAY'), 'Play', state === 'playing')}{tbtn('❚❚', () => act(input, 'PAUSE'), 'Pause', state === 'paused')}{tbtn('▶▶', () => act(input, 'NEXT'), 'Next')}{tbtn('▶|', () => act(input, 'STOP'), 'Stop', state === 'stopped')}<button onClick={() => { const v = !loop; setLoop(v); setSettings({ looping: v }); }} className={'flex-1 text-[12px] ' + (loop ? 'text-[#e8821e]' : 'text-[#5d6978]')} title={'Loop ' + (loop ? 'on' : 'off') + ' (OBS looping setting)'}>⟳</button></div>
    <div data-el={id + 'tc'} className="bg-[#0e1013] flex items-center justify-center font-mono text-[#3aa7c9] text-[15px]" style={X(108, 752, 475, 60)}>{ndi ? <span className="text-[10px] text-[#cfd8e3]">{ndi}</span> : ff(pos)}</div>
    <button data-el={id + 'ndi'} onClick={checkNdi} title="Check whether OBS has the NDI plugin (NDI itself is not driven from here)" className="text-[9px] font-bold text-[#8fb3ff] bg-[#1c2a4a] border border-[#0d1014]" style={X(18, 765, 54, 30)}>NDI</button>
  </>;
}
function GfxAbs({ n, o, img, ox }: { n: number; o: string; img: string; ox: number }) {
  const { overlays, toggleOverlay } = useStore(); const [lock, setLock] = useState(false); const id = 'g' + n; const fileRef = useRef<HTMLInputElement>(null);
  const X = (x: number, y: number, w: number, h: number) => MR(x + ox, y, w, h);
  const input = n === 1 ? 'Media Sequencer' : 'Media Sequencer';
  return <>
    <div data-el={id + 'title'} className="bg-[#161a20] text-center text-[12px] tracking-wider text-[#cfd8e3] flex items-center justify-center" style={X(108, 52, 475, 35)}>{'GRAPHIC ' + n}</div>
    <button data-el={id + 'frame'} onClick={() => { if (!lock) toggleOverlay(o); }} title={o + ' overlay (wired)'} className="bg-[#0c0d0f] border-2 overflow-hidden relative" style={{ ...X(108, 92, 475, 235), borderColor: overlays[o] ? '#e53935' : '#0d1014' }}><img src={img} className="mx-auto h-full object-cover" style={{ width: '87.6%' }} /><span className="absolute left-1 bottom-0 bg-black/70 text-[10px] px-1">{o}{overlays[o] ? ' ON' : ''}</span></button>
    <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const path = (window as any).remixFiles?.path?.(f) || (f as any).path; if (path) await obsCall('SetInputSettings', { inputName: input, inputSettings: { local_file: path, is_local_file: true }, overlay: true }); }} />
    <button data-el={id + 'folder'} title="Open a file into this graphic slot" onClick={() => fileRef.current?.click()} className="text-[13px] text-[#aeb4bb] hover:text-white" style={X(33, 100, 40, 32)}>📂</button>
    <button data-el={id + 'lock'} title="Lock this slot (blocks clicks that toggle the overlay)" onClick={() => setLock(!lock)} className={'text-[13px] ' + (lock ? 'text-[#3aa7c9]' : 'text-[#aeb4bb] hover:text-white')} style={X(36, 168, 28, 40)}>{lock ? '🔒' : '🔓'}</button>
  </>;
}
function Players({ v3 }: { v3?: boolean }) {
  return (
    <div data-el="mpanel" className={pnl + ' relative w-full h-full min-h-0 overflow-hidden'}>
      <div data-el="mhdr" className="bg-[#161a20] text-center text-[12px] tracking-wider text-[#cfd8e3] flex items-center justify-center" style={MR(15, 0, 1243, 30)}>MEDIA PLAYERS</div>
      <GfxAbs n={1} o="Logo" img={STOCK_IMAGES[0]} ox={0} /><GfxAbs n={2} o="Lower third" img={STOCK_IMAGES[1]} ox={614} />
      <PlayerAbs n={1} input="Media Clip" ox={0} /><PlayerAbs n={2} input="Media Sequencer" ox={614} />
    </div>
  );
}

// ---------- Menu ----------
function Menu() {
  const [open, setOpen] = useState('');
  const setUi = (v: string) => { localStorage.setItem('remix-ui', v); const u = new URL(location.href); u.searchParams.delete('ui'); location.href = u.toString(); };
  const items: Record<string, [string, (() => void) | null][]> = { File: [['New project (clears saved Remix lists)', () => { if (confirm('Clear saved sequences, favourites, stinger paths and presets? Stream keys are kept.')) { Object.keys(localStorage).filter(k => k.startsWith('remix-') && k !== 'remix-ui').forEach(k => localStorage.removeItem(k)); location.reload(); } }], ['Open (use Project button)', null]], Application: [['Quit', () => window.close()]], Settings: [[hoverOn() ? 'Tab bars: hover scrolling ON (click to lock)' : 'Tab bars: hover scrolling LOCKED (click to unlock)', () => { localStorage.setItem('remix-tabhover', hoverOn() ? 'locked' : 'on'); }], ['Output settings', () => window.dispatchEvent(new Event('remix-open-output'))], ['Stream settings', () => window.dispatchEvent(new Event('remix-open-stream'))],['Touch mode (big buttons, on/off)', () => { const on = !document.documentElement.classList.contains('touch'); document.documentElement.classList.toggle('touch', on); localStorage.setItem('remix-touch', on ? '1' : '0'); }]], Windows: [['Unlock / lock layout (drag the blue lines)', () => window.dispatchEvent(new Event('remix-layout-toggle'))], ['Reset layout sizes', () => window.dispatchEvent(new Event('remix-layout-reset'))], ['Classic layout (V1)', () => setUi('v1')], ['Layout V2', () => setUi('v2')], ['Layout V3', () => setUi('v3')]], Help: [['About', () => alert('Remix Switcher, test build. Drives OBS over obs-websocket. Not tested on real OBS or Windows yet.')]] };
  return (
    <div className="flex items-center text-[13px] relative">
      {Object.keys(items).map(m => <div key={m} className="relative"><button onClick={() => setOpen(open === m ? '' : m)} className={'px-2.5 py-0.5 ' + (open === m ? 'bg-[#3a4350]' : 'hover:bg-[#2f3742]')}>{m}</button>
        {open === m && <div className="absolute left-0 top-full z-50 min-w-[190px] bg-[#222831] border border-[#0d1014] shadow-xl">{items[m].map(([l, f]) => <button key={l} onClick={() => { setOpen(''); f?.(); }} className={'block w-full text-left px-3 py-1 text-[12px] ' + (f ? 'hover:bg-[#2f8f83]' : 'text-[#6d7988]')}>{l}</button>)}</div>}</div>)}
    </div>
  );
}

// Block boxes in % of the window: [x, y, w, h]. Built from four draggable split lines (saved per layout):
// bx = right edge of the left column, tb = Media/Transitions bottom (Bus panel starts below it), mb = Monitors bottom (tabs start below it), rb = top of the bottom row.
type Sp = { bx: number; tb: number; mb: number; rb: number };
const SPLIT0: Record<string, Sp> = { v2: { bx: 36, tb: 50, mb: 43, rb: 66 }, v3: { bx: 36.7, tb: 45, mb: 38.4, rb: 66 } };
const SPLIT_LIMITS = { bx: [20, 55], tb: [20, 85], mb: [25, 80], rb: [45, 90] } as const;
const loadSp = (k: string): Sp => { try { const o = JSON.parse(localStorage.getItem('remix-split-' + k) || '{}'); const d = SPLIT0[k]; const r: any = {}; for (const n of ['bx', 'tb', 'mb', 'rb'] as const) r[n] = typeof o[n] === 'number' ? Math.min(SPLIT_LIMITS[n][1], Math.max(SPLIT_LIMITS[n][0], o[n])) : d[n]; return r; } catch { return SPLIT0[k]; } };
function buildL(sp: Sp, v3: boolean): Record<string, number[]> {
  const x0 = sp.bx + 1.3; const top = v3 ? 3.2 : 3.2; const monEnd = v3 ? 76.4 : 84.3; const tabEnd = v3 ? 96.3 : 88.2;
  const rowH = 100 - sp.rb - 0.2; const mb = Math.max(sp.mb, top + 15); const rb = Math.max(sp.rb, mb + 12);
  const tw = Math.min((99.8 - x0) * 0.55, rowH * 0.6963); // transition panel keeps the reference aspect (matches the reference 1120 x 905 = 1.24 : 1)
  return {
    browser: [0.4, top, sp.bx - 0.4, Math.max(10, sp.tb - top)],
    bus: [0.3, sp.tb + 1.3, sp.bx - 0.3, Math.max(10, 99.8 - sp.tb - 1.3)],
    mon: [x0, top, monEnd - x0, mb - top],
    master: v3 ? [0, 0, 0, 0] : [84.6, top, 3.4, mb - top],
    rec: v3 ? [76.7, 3.8, 20, mb - 3.8] : [88.4, top, 11.4, mb - top],
    tabs: [x0, mb + 1.2, tabEnd - x0, rb - mb - 1.2],
    trans: [x0, rb, tw, rowH],
    players: [x0 + tw + 0.5, rb, Math.min(99.8 - x0 - tw - 0.5, rowH * 0.8438), rowH],
  };
}
const Box = ({ r, children }: { r: number[]; children: React.ReactNode }) => r[2] ? <div className="absolute min-w-0 min-h-0" style={{ left: r[0] + '%', top: r[1] + '%', width: r[2] + '%', height: r[3] + '%' }}>{children}</div> : null;
// Thin draggable line between panels. Drag to resize, double-click to reset. Positions are saved.
function Splitter({ show, axis, at, from, len, k, onMove, onReset, label }: { show: boolean; axis: 'x' | 'y'; at: number; from: number; len: number; k: number; onMove: (v: number) => void; onReset: () => void; label: string }) {
  const down = (e: React.PointerEvent) => { e.preventDefault(); const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); const stage = el.parentElement!.getBoundingClientRect(); const mv = (ev: PointerEvent) => onMove(axis === 'x' ? ((ev.clientX - stage.left) / (1920 * k)) * 100 : ((ev.clientY - stage.top) / (1080 * k)) * 100); const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); };
  const st: React.CSSProperties = axis === 'x' ? { left: `calc(${at}% - 4px)`, top: from + '%', width: 8, height: len + '%', cursor: 'col-resize' } : { top: `calc(${at}% - 4px)`, left: from + '%', height: 8, width: len + '%', cursor: 'row-resize' };
  return <div role="separator" aria-label={label} title={label + ' (drag; double-click resets)'} onPointerDown={down} onDoubleClick={onReset} className={'absolute z-20 ' + (show ? 'bg-[#3aa7c9]/45 hover:bg-[#3aa7c9]/80' : 'hidden')} style={st} data-testid={'split-' + label.split(' ')[0]} />;
}

export default function V2({ v3 }: { v3?: boolean }) {
  const s = useStore(); const key = v3 ? 'v3' : 'v2'; const [sp, setSp] = useState<Sp>(() => loadSp(key)); const L = buildL(sp, !!v3);
  const [unlocked, setUnlocked] = useState(localStorage.getItem('remix-layout-unlocked') === '1');
  useEffect(() => { const t = () => setUnlocked(u => { localStorage.setItem('remix-layout-unlocked', u ? '0' : '1'); return !u; }); const r = () => { localStorage.removeItem('remix-split-' + key); setSp(SPLIT0[key]); }; window.addEventListener('remix-layout-toggle', t); window.addEventListener('remix-layout-reset', r); return () => { window.removeEventListener('remix-layout-toggle', t); window.removeEventListener('remix-layout-reset', r); }; }, [key]);
  const setS = (p: Partial<Sp>) => setSp(o => { const n = { ...o, ...p }; for (const q of ['bx', 'tb', 'mb', 'rb'] as const) n[q] = Math.min(SPLIT_LIMITS[q][1], Math.max(SPLIT_LIMITS[q][0], n[q])); localStorage.setItem('remix-split-' + key, JSON.stringify(n)); return n; });
  const project = { get: () => ({ trans: s.trans, rate: s.rate, faders: s.faders }), set: (p: any) => { if (!p || typeof p !== 'object') return 'Not a project file'; if (p.trans) s.setTrans(p.trans); if (p.rate) s.setRate(p.rate); if (p.faders) for (const k in p.faders) s.setVolume(k, p.faders[k]); return null; } };
  const n = useNow(s.rec || s.stream);
  const [win, setWin] = useState({ w: innerWidth, h: innerHeight }); useEffect(() => { const f = () => setWin(o => o.w === innerWidth && o.h === innerHeight ? o : { w: innerWidth, h: innerHeight }); addEventListener('resize', f); const t = setInterval(f, 400); return () => { removeEventListener('resize', f); clearInterval(t); }; }, []);
  const k = Math.min(win.w / 1920, win.h / 1080);
  return (
    <div className="fixed inset-0 bg-black overflow-hidden select-none"><div className="absolute bg-[#171b21] text-[#e6ebf2] overflow-hidden" style={{ width: 1920, height: 1080, left: (win.w - 1920 * k) / 2, top: (win.h - 1080 * k) / 2, transform: `scale(${k})`, transformOrigin: 'top left' }}>
      <header className="absolute left-0 top-0 right-0 h-[3.1%] bg-gradient-to-b from-[#323945] to-[#262c35] shadow-[0_2px_6px_rgba(0,0,0,.5)] flex items-center gap-2 px-2 text-[12px]">
        <img src={logo} className="h-5" /><Menu />
        <TopTools project={project as any} recSeconds={s.rec ? Math.floor((n - s.recT0) / 1000) : 0} streamSeconds={s.stream ? Math.floor((n - s.streamT0) / 1000) : 0} isRecording={s.rec} isStreaming={s.stream} />
        <span className="flex-1" />{unlocked && <span className="text-[#3aa7c9] whitespace-nowrap" data-testid="unlocked-badge">LAYOUT UNLOCKED: drag the blue lines</span>}<span className="text-[#9fb0c4] whitespace-nowrap">{v3 ? 'V3' : 'V2'} | {s.res} {s.vertical ? '9:16' : '16:9'}</span>
      </header>
      <Box r={L.browser}><Gallery v3={v3} /></Box>
      <Box r={L.mon}><Monitors v3={v3} /></Box>
      <Box r={L.master}><Master /></Box>
      <Box r={L.rec}><RecPanel v3={v3} /></Box>
      <Box r={L.tabs}><Others v3={v3} /></Box>
      <Box r={L.bus}><Bus v3={v3} /></Box>
      <Box r={L.trans}><TransCtl v3={v3} /></Box>
      <Box r={L.players}><Players v3={v3} /></Box>
      <Splitter show={unlocked} axis="x" at={sp.bx + 0.65} from={3.2} len={96} k={k} onMove={v => setS({ bx: v - 0.65 })} onReset={() => setS({ bx: SPLIT0[key].bx })} label="Left column width" />
      <Splitter show={unlocked} axis="y" at={sp.tb + 0.65} from={0} len={sp.bx} k={k} onMove={v => setS({ tb: v - 0.65 })} onReset={() => setS({ tb: SPLIT0[key].tb })} label="Media panel height" />
      <Splitter show={unlocked} axis="y" at={Math.max(sp.mb, 18) + 0.6} from={sp.bx + 1.3} len={98.7 - sp.bx} k={k} onMove={v => setS({ mb: v - 0.6 })} onReset={() => setS({ mb: SPLIT0[key].mb })} label="Monitors height" />
      <Splitter show={unlocked} axis="y" at={Math.max(sp.rb, sp.mb + 12) - 0.1} from={sp.bx + 1.3} len={98.7 - sp.bx} k={k} onMove={v => setS({ rb: v + 0.1 })} onReset={() => setS({ rb: SPLIT0[key].rb })} label="Bottom row height" />
    </div></div>
  );
}
