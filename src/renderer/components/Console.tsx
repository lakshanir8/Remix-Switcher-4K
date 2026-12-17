import { useEffect, useState } from 'react';
import { useStore, TRANSITIONS, RES } from '../store';
import { Feed } from './Feed';
import { sceneToStock, stockVideoUrl } from '../stock';
import TopTools from './TopTools';
import logo from '../assets/logo-c.svg';

// Two console layouts, built from the v0.3-v2 renders in docs/screens:
//   Striker  = layout-v3 (LiveRT PRO): gallery rail, single switcher row, stacked media players.
//   Simba    = layout-v2 (Simba console): tabbed gallery, bus rows, 8-up preview strip, 2x2 media players.
// Every control is wired to something that exists in OBS or in this app. Nothing is drawn as a
// button unless it acts; where the render has a control this build cannot honestly drive, it is
// left out and listed in the notes.

const SCENES = ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer'] as const;
type Scene = typeof SCENES[number];

const FAMILIES: Record<string, string[]> = {
  MEDIA: [],
  FADE: ['Fade', 'Fade to Color'],
  SLIDE: ['Slide', 'Swipe'],
  WIPE: ['Luma Wipe'],
  STINGER: ['Stinger'],
  CUT: ['Cut'],
};

const fmt = (t: number) => [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60].map((n) => String(n).padStart(2, '0')).join(':');

function useSeconds(t0: number, on: boolean) {
  const [, tick] = useState(0);
  useEffect(() => { if (!on) return; const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i); }, [on]);
  return on && t0 ? Math.max(0, Math.floor((Date.now() - t0) / 1000)) : 0;
}

function Panel({ title, right, children, className = '' }: { title: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={'flex flex-col min-h-0 min-w-0 bg-[#232830] border border-[#12151a] rounded-[2px] ' + className}>
      <div className="h-5 shrink-0 flex items-center justify-between gap-2 px-1.5 bg-[#2b313b] border-b border-[#12151a] text-[9px] font-bold uppercase tracking-wider text-[#9aa5b4]">
        <span className="truncate">{title}</span>
        {right}
      </div>
      <div className="flex-1 min-h-0">{children}</div>
    </section>
  );
}

function Thumb({ scene, className = '' }: { scene: Scene; className?: string }) {
  const stock = sceneToStock[scene];
  return stock
    ? <video src={stockVideoUrl(stock)} autoPlay loop muted playsInline className={'w-full h-full object-cover ' + className} />
    : <div className="w-full h-full bg-black" />;
}

function TopBar({ label }: { label: string }) {
  const s = useStore();
  const recSeconds = useSeconds(s.recT0, s.rec);
  const streamSeconds = useSeconds(s.streamT0, s.stream);
  const project = {
    get: () => ({ app: 'remux-ultrahd', version: 2, layout: s.layout, overlays: s.overlays, transition: s.trans, rate: s.rate, resolution: s.res }),
    set: (o: unknown) => {
      const p = o as { app?: string; overlays?: Record<string, boolean>; transition?: string; rate?: number };
      if (!p || (p.app !== 'remux-ultrahd' && p.app !== 'remix-switcher')) return 'Not a Remux UltraHD project file.';
      if (p.transition) s.setTrans(p.transition);
      if (typeof p.rate === 'number') s.setRate(p.rate);
      if (p.overlays) Object.keys(p.overlays).forEach((k) => { if (!!s.overlays[k] !== !!p.overlays![k]) s.toggleOverlay(k); });
      return '';
    },
  };
  const next = s.layout === 'striker' ? 'simba' : s.layout === 'simba' ? 'studio' : 'striker';
  return (
    <header className="h-7 shrink-0 flex items-center justify-between gap-2 px-2 bg-[#2a2f37] border-b border-[#191d24] relative z-40">
      <div className="flex items-center gap-2 min-w-0">
        <img src={logo} alt="" className="w-5 h-5" />
        <span className="text-[11px] font-bold text-white whitespace-nowrap">REMUX</span>
        <span className="text-[9px] uppercase tracking-wider text-[#8c97a8] whitespace-nowrap">{label}</span>
        <button
          onClick={() => s.setLayout(next)}
          className="ml-1 h-5 px-2 rounded-[2px] text-[10px] font-semibold bg-[#3a414d] hover:bg-[#4a5260] text-[#e6e8ec] border border-[#12151a]"
          title="Switch layout: Studio, Striker (V3), Simba (V2)"
        >
          Layout: {s.layout === 'striker' ? 'Striker (V3)' : s.layout === 'simba' ? 'Simba (V2)' : 'Studio'}
        </button>
      </div>
      <TopTools project={project} recSeconds={recSeconds} streamSeconds={streamSeconds} isRecording={s.rec} isStreaming={s.stream} />
      <div className="flex items-center gap-2 text-[10px] text-[#aeb7c4] whitespace-nowrap">
        <span className="font-mono">{s.res} {RES[s.res][0]}x{RES[s.res][1]}</span>
        <span className={s.online ? 'text-[#3be34b]' : s.obsReconnects > 0 ? 'text-[#f2ba36]' : 'text-[#e53935]'}>
          {s.online ? 'OBS connected' : s.obsReconnects > 0 ? 'OBS reconnecting' : 'OBS offline'}
        </span>
      </div>
    </header>
  );
}

// One big source button. Bus decides whether a click cues preview or takes to air, both real OBS calls.
function SourceKey({ scene, bus, big = false }: { scene: Scene; bus: 'preview' | 'program'; big?: boolean }) {
  const s = useStore();
  const air = s.prog === scene, prev = s.prev === scene;
  return (
    <button
      onClick={() => (bus === 'preview' ? s.preview(scene) : s.program(scene))}
      title={(bus === 'preview' ? 'Cue ' : 'Take straight to air: ') + scene}
      className={'rounded-[2px] border flex flex-col items-center justify-center gap-0.5 font-bold ' + (big ? 'text-[10px] ' : 'text-[9px] ') +
        (air ? 'bg-[#e53935] border-[#ff8a80] text-white' : prev ? 'bg-[#2fb83d] border-[#7ff08a] text-[#0c2610]' : 'bg-[#39414d] border-[#12151a] text-[#dce3ec] hover:bg-[#46505f]')}
    >
      <span className="truncate px-0.5 w-full text-center">{scene.replace('Media ', 'M-')}</span>
      <span className="text-[7px] font-normal opacity-80">{air ? 'ON AIR' : prev ? 'PREVIEW' : '\u00a0'}</span>
    </button>
  );
}

function TBar({ onFire }: { onFire: () => void }) {
  const [pos, setPos] = useState(0);
  const [dragging, setDragging] = useState(false);
  const move = (clientY: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (clientY - r.top) / r.height));
    setPos(p);
    if (p >= 0.96) { setPos(0); setDragging(false); onFire(); }
  };
  return (
    <div
      className="w-3 shrink-0 relative bg-[#15181e] border border-[#4a5362] rounded-full cursor-ns-resize touch-none"
      title="Drag to the end to run the transition"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); move(e.clientY, e.currentTarget); }}
      onPointerMove={(e) => { if (dragging) move(e.clientY, e.currentTarget); }}
      onPointerUp={() => { setDragging(false); setPos(0); }}
    >
      <div className="absolute left-0 w-full bg-[#f2ba36]/80 rounded-full" style={{ top: 0, height: `${pos * 100}%` }} />
      <div className="absolute left-1/2 -translate-x-1/2 w-5 h-3 rounded-[2px] bg-gradient-to-b from-[#eef2f7] via-[#b8c1ce] to-[#747e8c] border border-[#1a1e24]" style={{ top: `calc(${pos * 100}% - 6px)` }} />
    </div>
  );
}

function OverlayRow() {
  const s = useStore();
  return (
    <>
      {(['Logo', 'Ticker', 'Audio', 'Clock'] as const).map((o) => (
        <button
          key={o}
          onClick={() => s.toggleOverlay(o)}
          title={'Toggle the ' + o + ' overlay in OBS'}
          className={'h-6 rounded-[2px] border text-[9px] font-bold ' + (s.overlays[o] ? 'bg-[#f2ba36] text-[#1a1e24] border-[#c4911f]' : 'bg-[#2b313b] text-[#b8c1ce] border-[#12151a] hover:bg-[#363e4b]')}
        >
          {o.toUpperCase()}
        </button>
      ))}
      <button onClick={() => s.mix()} className="h-6 rounded-[2px] bg-[#d9413b] hover:bg-[#e53935] text-white text-[9px] font-bold" title="Run the selected transition">AUTO</button>
      <button onClick={() => s.cut()} className="h-6 rounded-[2px] bg-[#d5dbe3] hover:bg-white text-[#1f242c] text-[9px] font-bold" title="Cut to preview">CUT</button>
      <FtbKey />
      <StreamKey />
    </>
  );
}

function FtbKey() {
  const s = useStore();
  const [last, setLast] = useState('Input 1');
  useEffect(() => { if (s.prog && s.prog !== 'Black') setLast(s.prog); }, [s.prog]);
  const black = s.prog === 'Black';
  return (
    <button
      onClick={() => (black ? s.program(last) : s.ftb())}
      title={black ? 'Back to ' + last : 'Fade to black: program goes to the Black scene'}
      className={'h-6 rounded-[2px] text-[9px] font-bold ' + (black ? 'bg-[#e53935] text-white' : 'bg-[#3a414d] hover:bg-[#4a5260] text-[#dce3ec]')}
    >FTB</button>
  );
}

function StreamKey() {
  const s = useStore();
  return (
    <button
      onClick={() => s.toggleStream()}
      title={s.stream ? 'Stop the OBS stream' : 'Start the OBS stream'}
      className={'h-6 rounded-[2px] text-[9px] font-bold ' + (s.stream ? 'bg-[#e53935] text-white' : 'bg-[#3a414d] hover:bg-[#4a5260] text-[#dce3ec]')}
    >{s.stream ? 'STOP' : 'STREAM'}</button>
  );
}

function Recorder({ compact = false }: { compact?: boolean }) {
  const s = useStore();
  const recSeconds = useSeconds(s.recT0, s.rec);
  return (
    <div className="h-full flex flex-col items-center justify-between p-1.5">
      <div className="text-center">
        <div className={'font-mono font-bold leading-none ' + (compact ? 'text-[22px] ' : 'text-[26px] ') + (s.rec ? (s.paused ? 'text-[#f2ba36]' : 'text-[#ff6b6b]') : 'text-[#8c97a8]')}>{fmt(recSeconds)}</div>
        <div className="text-[9px] uppercase tracking-wider text-[#8c97a8] mt-0.5">{s.rec ? (s.paused ? 'paused' : 'recording') : 'idle'}</div>
      </div>
      <div className="w-full text-[9px] text-[#aeb7c4] space-y-0.5">
        <div className="flex justify-between gap-1"><span>Name</span><span className="truncate text-right">{s.lastRecFile ? s.lastRecFile.split(/[\\/]/).pop() : 'not reported yet'}</span></div>
        <div className="flex justify-between"><span>Resolution</span><span>{RES[s.res][0]}x{RES[s.res][1]}</span></div>
        <div className="flex justify-between"><span>Format</span><span>set in OBS</span></div>
        <div className="flex justify-between"><span>On air</span><span className={s.stream ? 'text-[#ff6b6b]' : ''}>{s.stream ? fmt(useSeconds(s.streamT0, s.stream)) : 'offline'}</span></div>
      </div>
      <div className="w-full flex gap-1">
        <button onClick={() => { if (!s.rec) s.toggleRec(); }} disabled={s.rec} className="flex-1 h-6 rounded-[2px] bg-[#d9413b] hover:bg-[#e53935] disabled:opacity-40 text-white text-[10px] font-bold">REC</button>
        <button onClick={() => { if (s.rec) s.togglePause(); }} disabled={!s.rec} className="flex-1 h-6 rounded-[2px] bg-[#3a414d] hover:bg-[#4a5260] disabled:opacity-40 text-[10px] font-bold">{s.paused ? 'RESUME' : 'PAUSE'}</button>
        <button onClick={() => { if (s.rec) s.toggleRec(); }} disabled={!s.rec} className="flex-1 h-6 rounded-[2px] bg-[#3a414d] hover:bg-[#4a5260] disabled:opacity-40 text-[10px] font-bold">STOP</button>
      </div>
    </div>
  );
}

function Info({ rows = 8 }: { rows?: number }) {
  const s = useStore();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const recSeconds = useSeconds(s.recT0, s.rec);
  const streamSeconds = useSeconds(s.streamT0, s.stream);
  return (
    <div className="h-full bg-[#1b1f26] border border-[#12151a] rounded-[2px] p-1 text-[9px] leading-tight text-[#aeb7c4] overflow-hidden">
      <div className="font-bold text-[#dce3ec] mb-0.5">Info</div>
      <div className="flex justify-between gap-1"><span>OBS</span><span className={s.online ? 'text-[#3be34b]' : 'text-[#e53935]'}>{s.online ? 'online' : 'offline'}</span></div>
      <div className="flex justify-between gap-1"><span>Program</span><span className="truncate text-right text-[#e6e8ec]">{s.prog || '-'}</span></div>
      <div className="flex justify-between gap-1"><span>Preview</span><span className="truncate text-right text-[#e6e8ec]">{s.prev || '-'}</span></div>
      <div className="flex justify-between gap-1"><span>Transition</span><span className="truncate text-right">{s.trans}</span></div>
      <div className="flex justify-between gap-1"><span>Rate</span><span>{s.rate} ms</span></div>
      <div className="flex justify-between gap-1"><span>Record</span><span className={s.rec ? 'text-[#ff6b6b]' : ''}>{s.rec ? fmt(recSeconds) : 'off'}</span></div>
      {rows > 7 && <div className="flex justify-between gap-1"><span>Stream</span><span className={s.stream ? 'text-[#ff6b6b]' : ''}>{s.stream ? fmt(streamSeconds) : 'off'}</span></div>}
      <div className="flex justify-between gap-1"><span>Clock</span><span>{new Date(now).toLocaleTimeString()}</span></div>
    </div>
  );
}

function TransitionStrip() {
  const s = useStore();
  return (
    <div className="grid grid-cols-7 gap-1 shrink-0">
      {TRANSITIONS.map(([k, label]) => (
        <button key={k} onClick={() => s.setTrans(k)} className={'h-5 rounded-[2px] border text-[8px] font-bold ' + (s.trans === k ? 'bg-[#f2ba36] text-[#1a1e24] border-[#c4911f]' : 'bg-[#2b313b] text-[#b8c1ce] border-[#12151a] hover:bg-[#363e4b]')}>{label}</button>
      ))}
    </div>
  );
}

function RateRow() {
  const s = useStore();
  return (
    <div className="flex gap-1 shrink-0">
      {[300, 500, 1000, 2000].map((ms) => (
        <button key={ms} onClick={() => s.setRate(ms)} className={'flex-1 h-5 rounded-[2px] text-[9px] font-bold ' + (s.rate === ms ? 'bg-[#f2ba36] text-[#1a1e24]' : 'bg-[#2b313b] text-[#b8c1ce] hover:bg-[#363e4b]')}>{ms >= 1000 ? ms / 1000 + 's' : ms + 'ms'}</button>
      ))}
    </div>
  );
}

function TransitionBlock() {
  const s = useStore();
  return (
    <div className="shrink-0 flex items-stretch gap-1 h-[68px]">
      <div className="flex-1 flex items-center justify-center bg-[#232830] border border-[#12151a] rounded-[2px] text-[10px] font-bold text-[#38bdf8]">{s.trans.toUpperCase()}</div>
      <TBar onFire={() => s.mix()} />
      <div className="flex flex-col gap-1 w-[64px]">
        <button onClick={() => s.cut()} className="flex-1 rounded-[2px] bg-[#d5dbe3] hover:bg-white text-[#1f242c] text-[10px] font-bold">CUT</button>
        <button onClick={() => s.mix()} className="flex-1 rounded-[2px] bg-[#d9413b] hover:bg-[#e53935] text-white text-[10px] font-bold">AUTO</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// STRIKER (V3)
// ---------------------------------------------------------------------------------------------
export function Striker() {
  const s = useStore();
  const [family, setFamily] = useState<string>('MEDIA');
  const [bus, setBus] = useState<'preview' | 'program'>('preview');
  return (
    <div className="h-full w-full flex flex-col bg-[#1b1f26] text-[#cfd6e0] select-none overflow-hidden">
      <TopBar label="Striker layout" />
      <div className="flex-1 min-h-0 grid gap-1 p-1" style={{ gridTemplateColumns: '37fr 38fr 25fr', gridTemplateRows: '54fr 46fr' }}>
        <Panel title="Transition / Media Gallery" className="row-start-1 col-start-1">
          <div className="h-full flex min-h-0">
            <div className="w-[74px] shrink-0 bg-[#20252d] border-r border-[#12151a] flex flex-col p-1 gap-0.5">
              {Object.keys(FAMILIES).map((f) => (
                <button key={f} onClick={() => setFamily(f)} className={'h-5 rounded-[2px] text-[9px] font-bold ' + (family === f ? 'bg-[#f2ba36] text-[#1a1e24]' : 'bg-[#2b313b] hover:bg-[#363e4b] text-[#b8c1ce]')}>{f}</button>
              ))}
            </div>
            <div className="flex-1 min-w-0 p-1 grid grid-cols-3 gap-1 content-start overflow-y-auto">
              {family === 'MEDIA'
                ? SCENES.map((sc) => (
                  <button key={sc} onClick={() => (bus === 'preview' ? s.preview(sc) : s.program(sc))} title={'Cue ' + sc + ' to ' + bus} className={'rounded-[2px] border text-left overflow-hidden ' + (s.prog === sc ? 'ring-1 ring-[#e53935] border-[#12151a]' : s.prev === sc ? 'ring-1 ring-[#3be34b] border-[#12151a]' : 'border-[#12151a] hover:border-[#788496]')}>
                    <div className="h-[104px] bg-black overflow-hidden"><Thumb scene={sc} /></div>
                    <div className="px-1 py-[1px] text-[8px] bg-[#2b313b] text-[#cfd6e0] truncate">{sc}</div>
                  </button>
                ))
                : FAMILIES[family].map((t) => (
                  <button key={t} onClick={() => s.setTrans(t)} className={'rounded-[2px] border text-left overflow-hidden ' + (s.trans === t ? 'ring-1 ring-[#f2ba36] border-[#12151a]' : 'border-[#12151a] hover:border-[#788496]')}>
                    <div className="h-[104px] bg-gradient-to-br from-[#3a414d] to-[#1b1f26] flex items-center justify-center text-[11px] font-bold text-[#f2ba36]">{t.split(' ')[0]}</div>
                    <div className="px-1 py-[1px] text-[8px] bg-[#2b313b] text-[#cfd6e0] truncate">{t}</div>
                  </button>
                ))}
            </div>
          </div>
        </Panel>

        <Panel title="Program" right={<span className="text-[9px] text-[#8c97a8] normal-case">{s.trans} · {s.rate} ms</span>} className="row-start-1 col-start-2">
          <div className="h-full flex gap-1 p-1 min-h-0">
            <Feed kind="preview" scene={s.prev} online={s.online} fill />
            <Feed kind="program" scene={s.prog} online={s.online} fill />
          </div>
        </Panel>

        <Panel title="Recorder" className="row-start-1 col-start-3"><Recorder /></Panel>

        <Panel title="Switcher" right={
          <div className="flex gap-1 normal-case">
            {(['preview', 'program'] as const).map((b) => (
              <button key={b} onClick={() => setBus(b)} className={'h-4 px-1.5 rounded-[2px] text-[8px] font-bold ' + (bus === b ? (b === 'preview' ? 'bg-[#2fb83d] text-[#0c2610]' : 'bg-[#e53935] text-white') : 'bg-[#2b313b] text-[#b8c1ce]')}>
                {b === 'preview' ? 'BUS: PREVIEW' : 'BUS: PROGRAM'}
              </button>
            ))}
          </div>
        } className="row-start-2 col-start-1">
          <div className="h-full flex flex-col gap-1 p-1">
            <div className="flex-1 min-h-0 grid grid-cols-6 gap-1">
              {SCENES.map((sc) => <SourceKey key={sc} scene={sc} bus={bus} big />)}
            </div>
            <div className="grid grid-cols-8 gap-1 shrink-0"><OverlayRow /></div>
            <div className="text-[9px] text-[#8c97a8] leading-snug shrink-0">
              {bus === 'preview' ? 'Bus on Preview: a click cues the source in OBS preview.' : 'Bus on Program: a click takes the source straight to air in OBS.'}
            </div>
          </div>
        </Panel>

        <Panel title="Other controls" className="row-start-2 col-start-2">
          <div className="h-full flex flex-col gap-1 p-1 min-h-0">
            <TransitionStrip />
            <RateRow />
            <div className="flex-1 min-h-0 flex gap-1">
              <div className="flex-1 min-w-0 grid grid-cols-3 grid-rows-2 gap-1">
                {SCENES.map((sc) => (
                  <button key={sc} onClick={() => (bus === 'preview' ? s.preview(sc) : s.program(sc))} className={'rounded-[2px] overflow-hidden border bg-black ' + (s.prog === sc ? 'border-[#e53935]' : s.prev === sc ? 'border-[#2fb83d]' : 'border-[#12151a] hover:border-[#788496]')} title={'Cue ' + sc + ' to ' + bus}>
                    <Thumb scene={sc} />
                  </button>
                ))}
              </div>
              <div className="w-[38%] shrink-0"><Info /></div>
            </div>
            <TransitionBlock />
          </div>
        </Panel>

        <Panel title="Media players" className="row-start-2 col-start-3">
          <div className="h-full grid grid-rows-2 gap-1 p-1">
            {(['Media Clip', 'Media Sequencer'] as const).map((sc) => (
              <button key={sc} onClick={() => s.preview(sc)} className="min-h-0 rounded-[2px] overflow-hidden border border-[#12151a] hover:border-[#788496] text-left" title={'Cue ' + sc + ' in preview'}>
                <div className="h-full flex flex-col">
                  <div className="h-3 shrink-0 bg-[#2b313b] px-1 text-[8px] font-bold text-[#cfd6e0] flex items-center justify-between"><span>{sc.toUpperCase()}</span>{s.prog === sc && <span className="text-[#ff6b6b]">ON AIR</span>}</div>
                  <div className="flex-1 min-h-0 bg-black overflow-hidden"><Thumb scene={sc} /></div>
                </div>
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// SIMBA (V2)
// ---------------------------------------------------------------------------------------------
export function Simba() {
  const s = useStore();
  const [tab, setTab] = useState<'Gallery' | 'Transitions' | 'FX' | 'Channels' | 'Library'>('Gallery');
  const [bus, setBus] = useState<'preview' | 'program'>('preview');
  const tabs = ['Gallery', 'Transitions', 'FX', 'Channels', 'Library'] as const;
  return (
    <div className="h-full w-full flex flex-col bg-[#1b1f26] text-[#cfd6e0] select-none overflow-hidden">
      <TopBar label="Simba layout" />
      <div className="flex-1 min-h-0 grid gap-1 p-1" style={{ gridTemplateColumns: '37fr 38fr 25fr', gridTemplateRows: '50fr 50fr' }}>
        <Panel title="Library" right={
          <div className="flex gap-0.5 normal-case">
            {tabs.map((t) => (
              <button key={t} onClick={() => setTab(t)} className={'h-4 px-1 rounded-[2px] text-[8px] font-bold ' + (tab === t ? 'bg-[#f2ba36] text-[#1a1e24]' : 'bg-[#2b313b] text-[#b8c1ce] hover:bg-[#363e4b]')}>{t}</button>
            ))}
          </div>
        } className="row-start-1 col-start-1">
          <div className="h-full p-1 overflow-y-auto">
            {tab === 'Gallery' && (
              <div className="grid grid-cols-3 gap-1">
                {SCENES.map((sc) => (
                  <button key={sc} onClick={() => (bus === 'preview' ? s.preview(sc) : s.program(sc))} className={'rounded-[2px] border text-left overflow-hidden ' + (s.prog === sc ? 'ring-1 ring-[#e53935] border-[#12151a]' : s.prev === sc ? 'ring-1 ring-[#3be34b] border-[#12151a]' : 'border-[#12151a] hover:border-[#788496]')} title={'Cue ' + sc + ' to ' + bus}>
                    <div className="h-[104px] bg-black overflow-hidden"><Thumb scene={sc} /></div>
                    <div className="px-1 py-[1px] text-[8px] bg-[#3a2b14] text-[#f2ba36] truncate">{sc}</div>
                  </button>
                ))}
              </div>
            )}
            {tab === 'Transitions' && (
              <div className="grid grid-cols-3 gap-1">
                {TRANSITIONS.map(([k, label]) => (
                  <button key={k} onClick={() => s.setTrans(k)} className={'rounded-[2px] border text-left overflow-hidden ' + (s.trans === k ? 'ring-1 ring-[#f2ba36] border-[#12151a]' : 'border-[#12151a] hover:border-[#788496]')}>
                    <div className="h-[104px] bg-gradient-to-br from-[#4a3520] to-[#1b1f26] flex items-center justify-center text-[11px] font-bold text-[#f2ba36]">{label}</div>
                    <div className="px-1 py-[1px] text-[8px] bg-[#2b313b] truncate">{k}</div>
                  </button>
                ))}
              </div>
            )}
            {tab !== 'Gallery' && tab !== 'Transitions' && (
              <div className="h-full flex flex-col items-center justify-center text-center gap-1 px-3">
                <div className="text-[11px] font-bold text-[#8c97a8]">{tab} has no source in this build</div>
                <div className="text-[9px] text-[#6f7b8b]">Remux UltraHD has no media library of its own. This tab stays empty until one exists; the scenes above are the real sources.</div>
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Program" right={<span className="text-[9px] text-[#8c97a8] normal-case">{s.trans} · {s.rate} ms</span>} className="row-start-1 col-start-2">
          <div className="h-full flex gap-1 p-1 min-h-0">
            <Feed kind="preview" scene={s.prev} online={s.online} fill />
            <Feed kind="program" scene={s.prog} online={s.online} fill />
          </div>
        </Panel>

        <Panel title="Recorder" className="row-start-1 col-start-3"><Recorder compact /></Panel>

        <Panel title="Buses" right={
          <div className="flex gap-1 normal-case">
            {(['preview', 'program'] as const).map((b) => (
              <button key={b} onClick={() => setBus(b)} className={'h-4 px-1.5 rounded-[2px] text-[8px] font-bold ' + (bus === b ? (b === 'preview' ? 'bg-[#2fb83d] text-[#0c2610]' : 'bg-[#e53935] text-white') : 'bg-[#2b313b] text-[#b8c1ce]')}>
                {b === 'preview' ? 'CUE' : 'TAKE'}
              </button>
            ))}
          </div>
        } className="row-start-2 col-start-1">
          <div className="h-full flex flex-col gap-1 p-1">
            <div className="flex-1 min-h-0 grid grid-rows-2 gap-1">
              <div className="grid grid-cols-[52px_repeat(6,1fr)] gap-1">
                <div className="flex items-center justify-center text-[9px] font-bold text-[#8c97a8]">PREVIEW</div>
                {SCENES.map((sc) => (
                  <button key={sc} onClick={() => s.preview(sc)} title={'Cue ' + sc + ' in preview'} className={'rounded-[2px] border text-[9px] font-bold flex flex-col items-center justify-center ' + (s.prev === sc ? 'bg-[#2fb83d] border-[#7ff08a] text-[#0c2610]' : 'bg-[#39414d] border-[#12151a] text-[#dce3ec] hover:bg-[#46505f]')}>
                    <span className="truncate px-0.5 w-full text-center">{sc.replace('Media ', 'M-')}</span>
                    <span className="text-[7px] font-normal opacity-80">{s.prev === sc ? 'PREVIEW' : '\u00a0'}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-[52px_repeat(6,1fr)] gap-1">
                <div className="flex items-center justify-center text-[9px] font-bold text-[#8c97a8]">TAKE</div>
                {SCENES.map((sc) => (
                  <button key={sc} onClick={() => s.program(sc)} title={'Take ' + sc + ' to air'} className={'rounded-[2px] border text-[9px] font-bold flex flex-col items-center justify-center ' + (s.prog === sc ? 'bg-[#e53935] border-[#ff8a80] text-white' : 'bg-[#39414d] border-[#12151a] text-[#dce3ec] hover:bg-[#46505f]')}>
                    <span className="truncate px-0.5 w-full text-center">{sc.replace('Media ', 'M-')}</span>
                    <span className="text-[7px] font-normal opacity-80">{s.prog === sc ? 'ON AIR' : '\u00a0'}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-8 gap-1 shrink-0"><OverlayRow /></div>
          </div>
        </Panel>

        <Panel title="Preview · Info · Transition" className="row-start-2 col-start-2">
          <div className="h-full flex flex-col gap-1 p-1 min-h-0">
            <div className="flex-1 min-h-0 flex gap-1">
              <div className="flex-1 min-w-0 grid grid-cols-4 grid-rows-2 gap-1">
                {SCENES.map((sc) => (
                  <button key={sc} onClick={() => (bus === 'preview' ? s.preview(sc) : s.program(sc))} className={'rounded-[2px] overflow-hidden border bg-black ' + (s.prog === sc ? 'border-[#e53935]' : s.prev === sc ? 'border-[#2fb83d]' : 'border-[#12151a] hover:border-[#788496]')} title={'Cue ' + sc + ' to ' + bus}>
                    <Thumb scene={sc} />
                  </button>
                ))}
              </div>
              <div className="w-[34%] shrink-0"><Info /></div>
            </div>
            <TransitionStrip />
            <RateRow />
            <TransitionBlock />
          </div>
        </Panel>

        <Panel title="Media players" className="row-start-2 col-start-3">
          <div className="h-full grid grid-cols-2 grid-rows-2 gap-1 p-1">
            {(['Media Clip', 'Media Sequencer'] as const).map((sc) => (
              <button key={sc} onClick={() => s.preview(sc)} className="min-h-0 rounded-[2px] overflow-hidden border border-[#12151a] hover:border-[#788496] text-left" title={'Cue ' + sc + ' in preview'}>
                <div className="h-full flex flex-col">
                  <div className="h-3 shrink-0 bg-[#2b313b] px-1 text-[7px] font-bold text-[#cfd6e0] flex items-center justify-between"><span>{sc.replace('Media ', 'M-')}</span>{s.prog === sc && <span className="text-[#ff6b6b]">AIR</span>}</div>
                  <div className="flex-1 min-h-0 bg-black overflow-hidden"><Thumb scene={sc} /></div>
                </div>
              </button>
            ))}
            {(['Logo', 'Ticker'] as const).map((o) => (
              <button key={o} onClick={() => s.toggleOverlay(o)} className={'min-h-0 rounded-[2px] border text-[9px] font-bold flex flex-col items-center justify-center gap-0.5 ' + (s.overlays[o] ? 'bg-[#f2ba36] text-[#1a1e24] border-[#c4911f]' : 'bg-[#2b313b] text-[#b8c1ce] border-[#12151a] hover:bg-[#363e4b]')} title={'Toggle the ' + o + ' overlay in OBS'}>
              <span>{o.toUpperCase()}</span>
              <span className="text-[7px] font-normal">{s.overlays[o] ? 'ON AIR' : 'OFF'}</span>
            </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
