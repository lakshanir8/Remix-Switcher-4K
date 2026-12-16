import { useEffect, useState } from 'react';
import * as Slider from '@radix-ui/react-slider';
import { useStore, useLevels, INPUTS, MEDIA, TRANSITIONS, THEMES } from '../store';
import { thumb } from '../art';
import { Icon } from './Icon';
import logo from '../assets/logo-c.svg';

const hms = (ms: number) => new Date(Math.max(0, ms)).toISOString().substr(11, 8);
function useClock(t0: number, on: boolean) { const [, f] = useState(0); useEffect(() => { if (!on) return; const i = setInterval(() => f(x => x + 1), 500); return () => clearInterval(i); }, [on]); return on && t0 ? hms(Date.now() - t0) : '00:00:00'; }
const GlyphBtn = ({ n, onClick, label, className = '' }: { n: string; onClick?: () => void; label: string; className?: string }) => <button className={'glyph ' + className} aria-label={label} onClick={onClick}><Icon n={n} /></button>;

function MenuBar() {
  const { online, theme, setTheme } = useStore();
  return (<div className="menubar" role="menubar"><span>File</span><span>Application</span><span>Settings</span><span>Windows</span><span>Help</span>
    <button className="themebtn" onClick={() => setTheme((theme + 1) % THEMES.length)}>Theme: {THEMES[theme][1]}</button>
    <span className="fmt">1080-50i &nbsp; 16:9</span><span className={'conn ' + (online ? 'on' : 'off')}>{online ? 'OBS: connected' : 'OBS: not connected'}</span></div>);
}
function Bin({ title, tabs, side }: { title?: string; tabs: string[]; side: string[] }) {
  const [tab, setTab] = useState(0); const [sd, setSd] = useState(0);
  return (<section className="panel bin" aria-label={title || tabs[0]}>
    {title && <div className="gtop"><b className="gt">{title}</b><span className="sp" /><Icon n="film" /><span className="pm">&minus;</span><span className="pm">+</span><span className="srch">Search<Icon n="search" /></span></div>}
    <div className="gh"><Icon n="folder" /><Icon n="gear" /><Icon n="left" />{tabs.map((t, i) => <button key={t} className={'tab' + (i === tab ? ' sel' : '')} onClick={() => setTab(i)}>{t}</button>)}<Icon n="right" /></div>
    <div className="gb"><div className="side">{side.map((s, i) => <button key={s} className={i === sd ? 'sel' : ''} onClick={() => setSd(i)}>{s}</button>)}</div>
      <div className="thumbs">{['Ankit T...', 'Paani...', 'KK - M...', 'Jai Ho...', 'Beetel...', 'Mithoo...', 'Phir Se...', 'Ek Dil...'].map((n, i) => (
        <div key={n} className={'clip c' + i}><div className="tn">{n}</div><img src={thumb(i)} alt="" /><div className="tc">00:07:{47 - i * 3}:11</div></div>))}</div></div>
  </section>);
}
function RecColumn() {
  const { rec, paused, toggleRec, togglePause } = useStore(); const stop = () => rec && useStore.getState().toggleRec();
  return (<aside className="panel recp" aria-label="Recording"><div className="rt">REC</div>
    <button className={'recbtn' + (rec ? ' live' : '')} aria-label={rec ? 'Stop recording' : 'Start recording'} aria-pressed={rec} onClick={toggleRec} />
    <GlyphBtn n="pause" label="Pause recording" onClick={togglePause} className={paused ? 'on' : ''} /><GlyphBtn n="stop" label="Stop recording" onClick={stop} /><GlyphBtn n="play" label="Play" /><GlyphBtn n="gear" label="Recording settings" /></aside>);
}
function Preview() {
  const { prog, rec, recT0, overlays } = useStore(); const t = useClock(recT0, rec); const m = useLevels(s => s.lv['Input 1'] || 0);
  const idx = Math.max(0, ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer'].indexOf(prog));
  return (<div className="preview">
    <div className="pgmv"><div className="screen" aria-label={'Program: ' + (prog || 'no signal')}><img src={thumb(idx)} alt="" />
      {overlays['Logo'] && <div className="ov-logo"><img src={logo} alt="" /></div>}
      <div className="lt"><b>LIVE</b><span>BREAKING NEWS</span><em>NAME HERE<small>Tagline goes here</small></em></div>
      {overlays['Ticker'] && <div className="ov-tick">REMUX ULTRA HD  •  Live now  •  Ticker text runs here  •</div>}</div>
      <div className="vcol"><Icon n="vol" /><div className="meter big"><i style={{ height: Math.min(100, m * 260) + '%' }} /></div></div></div>
    <div className="seekbar"><u /></div>
    <div className="rfile"><Icon n="folder" /><span className="fn">Recording_file_name_001.MTS</span><div className="timer" role="timer">{t}</div></div>
    <OverlayToggles /></div>);
}
function OverlayToggles() {
  const { overlays, toggleOverlay } = useStore(); const [chk, setChk] = useState<Record<string, boolean>>({});
  return (<div className="tgs">{['Audio', 'Logo', 'Clock', 'Ticker', 'Roll Text'].map(n => (
    <span className="tg" key={n}><button className={'bev tgb' + (overlays[n] ? ' on' : '')} aria-pressed={!!overlays[n]} onClick={() => toggleOverlay(n)}>{n}<i className={'rd' + (overlays[n] && chk[n] ? ' blink' : '')} /></button>
      <input type="checkbox" className="xb" aria-label={n + ' tick'} checked={!!chk[n]} onChange={e => setChk({ ...chk, [n]: e.target.checked })} /></span>))}</div>);
}
function StreamPanel() {
  const { stream, streamT0, toggleStream } = useStore(); const t = useClock(streamT0, stream);
  return (<section className="panel sp1" aria-label="Streaming"><div className="ptabs"><span className="pt on">Youtube</span><span className="pt">Facebook</span></div>
    <div className="ps">{stream ? 'Streaming since: ' + t : 'Streaming not started'}</div>
    <div className="sb"><button className="start" onClick={() => !stream && toggleStream()}>START</button><button className="stop" onClick={() => stream && toggleStream()}>STOP</button><Icon n="gear" className="gr" /></div></section>);
}
function Overlay() {
  const [on, setOn] = useState(true);
  return (<section className="panel ovp" aria-label="GFX overlay"><div className="oh">GFX OVERLAY</div><div className="ob"><div className="oc"><Icon n="play" /><Icon n="stop" /><button className={'onb' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setOn(!on)}>ON</button><Icon n="gear" /></div><div className="chk">{on && <img src={thumb(1)} alt="" />}</div></div></section>);
}
function ToolRow() {
  const { dockOpen, set } = useStore();
  return (<div className="toolrow"><Icon n="refresh" /><Icon n="film" /><Icon n="crop" /><Icon n="gear" /><span className="cname">&#9656; Blue 1</span>
    <button className={'dockbtn' + (dockOpen ? ' on' : '')} aria-expanded={dockOpen} onClick={() => set({ dockOpen: !dockOpen })}>BUSES &amp; TRANSITIONS {dockOpen ? '▾' : '▴'}</button>
    <span className="sp" /><span className="cnt">&#9664; 104/130 &#9654;</span><span className="rem">Rem: <b>01:08:00</b></span></div>);
}
function Fader({ name }: { name: string }) {
  const v = useStore(s => s.faders[name] ?? 0.8); const set = useStore(s => s.setVolume);
  return (<Slider.Root className="fader" orientation="vertical" min={0} max={100} value={[v * 100]} onValueChange={([x]) => set(name, x / 100)} aria-label={name + ' volume'}>
    <Slider.Track className="ftrack"><Slider.Range className="frange" /></Slider.Track><Slider.Thumb className="fthumb" /></Slider.Root>);
}
function Tile({ name, i, media }: { name: string; i: number; media?: boolean }) {
  const { prog, prev, preview } = useStore(); const lv = useLevels(s => s.lv[name] || 0);
  const isProg = prog === name, isPrev = prev === name;
  return (<div className={'ch' + (media ? ' media' : '') + (isProg ? ' onair' : '') + (isPrev ? ' pvw' : '')}>
    <div className="chtop"><div className="th"><div className="tl">{name.toUpperCase()}</div><img src={thumb(i)} alt="" /></div>
      <div className="fdr"><div className="meter"><i style={{ height: Math.min(100, lv * 260) + '%' }} /></div><Fader name={name} /></div></div>
    {media ? <><div className="tcd">00:00:21</div><div className="seek"><u /></div><div className="tr"><Icon n="play" /><Icon n="pause" /><Icon n={name === 'Media Clip' ? 'loop' : 'film'} /><Icon n="gear" /></div></>
      : <div className="tr"><Icon n="gear" /><Icon n="crop" /></div>}
    <button className="bev sel" aria-pressed={isPrev} onClick={() => preview(name)}>{name.toUpperCase()}</button></div>);
}
function Commands() {
  const { trans, cut, mix, ftb } = useStore();
  return (<div className="cmd"><div className="top"><div className="bigA"><b>A</b><span>{trans.toUpperCase()}</span></div><button className="bev ftb" onClick={ftb}>FTB</button></div>
    <div className="smf"><button className="sq y">S</button><button className="sq on">M</button><button className="sq">F</button></div>
    <div className="arr"><button className="bev ico" aria-label="Back"><Icon n="left" /></button><button className="bev ico y" aria-label="Forward"><Icon n="right" /></button><button className="bev ico" aria-label="Bow-tie"><Icon n="bow" /></button></div>
    <div className="cma"><button className="bev big" onClick={cut}>CUT</button><button className="bev big red" onClick={mix}>MIX</button><button className="bev big" onClick={mix}>AUTO</button></div></div>);
}
const BUS: [string, string | null][] = [['1', 'Input 1'], ['2', 'Input 2'], ['3', 'Input 3'], ['4', 'Input 4'], ['5', null], ['MS', 'Media Sequencer'], ['G1', null], ['G2', null], ['M1', 'Media Clip'], ['M2', null], ['NET', null]];
function Dock() {
  const { prog, prev, rate, trans, program, preview, setTrans, setRate } = useStore();
  return (<div className="dock" role="region" aria-label="Buses and transitions">
    <div className="buses">{(['PGM', 'PRV'] as const).map(row => (<div className="brow" key={row}><span className="bl">{row}</span>{BUS.map(([k, s]) => (
      <button key={k} disabled={!s} className={'bev bb ' + (row === 'PGM' ? 'pgm' : 'prv') + (s && (row === 'PGM' ? prog : prev) === s ? ' act' : '')} onClick={() => s && (row === 'PGM' ? program(s) : preview(s))}>{k}</button>))}</div>))}</div>
    <div className="trg">{TRANSITIONS.map(([k, n]) => <button key={k} className={'trt' + (trans === k ? ' sel' : '')} onClick={() => setTrans(k)}><i />{n}</button>)}</div>
    <div className="rates">{[[300, '0.3s'], [500, '0.5s'], [1000, '1s'], [2000, '2s'], [3000, '3s']].map(([ms, l]) => <button key={ms} className={'bev rb' + (rate === ms ? ' sel' : '')} onClick={() => setRate(+ms)}>{l}</button>)}</div></div>);
}
export function Main() {
  const dockOpen = useStore(s => s.dockOpen);
  return (<div className="shell"><MenuBar />
    <div className="app">
      <div className="a-bins"><Bin title="GFX" tabs={['Wipe', 'Slide', 'Scale', 'Flying', 'Squeeze']} side={['Checks', 'Diagonal', 'Vertical', 'Horizontal']} /><Bin tabs={['Graphics', 'Video', 'Titles', 'Lower thirds']} side={['Sub 1']} /></div>
      <div className="a-rec"><RecColumn /></div><div className="a-prev"><Preview /></div>
      <div className="a-right"><StreamPanel /><div className="brand"><img src={logo} alt="" /><b>REMUX</b><small>ultra hd</small></div><Overlay /></div>
      <div className="a-tool"><ToolRow /></div>
      <div className="a-in">{INPUTS.map((n, i) => <Tile key={n} name={n} i={i} />)}{MEDIA.map((n, i) => <Tile key={n} name={n} i={4 + i} media />)}{dockOpen && <Dock />}</div>
      <div className="a-cmd"><Commands /></div>
    </div></div>);
}
