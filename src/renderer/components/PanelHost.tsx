import { useState } from 'react';
import { useStore, INPUTS, TRANSITIONS, obsCall } from '../store';
import { applyLayout, LAYOUTS } from '../obs/layouts';
import { InputsTab } from './InputsTab';
import { ReplayTab } from './ReplayTab';
import { FxSequencer } from './FxSequencer';
// Hosts the same panels the V2/V3 tab menu uses, for the V1 Studio layout (which uses windows instead of a tab menu).
export type PanelKind = 'inputs' | 'replay' | 'fxseq' | 'layouts' | 'stingers';
export const PANEL_TITLE: Record<PanelKind, string> = { inputs: 'Input Previews and Streams', replay: 'Instant Replay', fxseq: 'FX Sequencer', layouts: 'Multi-source layouts (PIP)', stingers: 'Stinger slots' };
function Layouts() {
  const [m, setM] = useState('Pick a layout. It is built in OBS scene "PIP" and put on Preview.');
  return <div className="flex flex-col gap-2"><div className="grid grid-cols-4 gap-1.5">{Object.keys(LAYOUTS).map(k => <button key={k} className="bg-[#2b323c] hover:bg-[#363f4b] border border-[#0d1014] py-2 text-[12px]" onClick={async () => setM(await applyLayout(k))} data-testid={'lay-' + k}>{k}</button>)}</div><div className="text-[11px] text-[#9fb0c4]" data-testid="lay-msg">{m}</div></div>;
}
function Stingers() {
  const { setTrans } = useStore(); const [p, setP] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('remix-stingers') || '["","","",""]'); } catch { return ['', '', '', '']; } }); const [m, setM] = useState('');
  const save = (k: number, v: string) => { const n = p.map((x, i) => i === k ? v : x); setP(n); localStorage.setItem('remix-stingers', JSON.stringify(n)); };
  return <div className="flex flex-col gap-1">{p.map((v, k) => <div key={k} className="flex gap-1 items-center"><button className="w-[100px] bg-[#2f8f83] text-[12px] py-1" onClick={async () => { if (!v.trim()) return setM('Type the video file path first.'); setTrans('Stinger'); const r = await obsCall('SetCurrentSceneTransitionSettings', { transitionSettings: { path: v.trim() }, overlay: true }); setM(r.ok ? 'Stinger ' + (k + 1) + ' set. Press CUT/AUTO.' : 'OBS refused: ' + r.err); }}>STINGER {k + 1}</button><input className="flex-1 bg-[#12161b] border border-[#0d1014] text-[11px] px-1.5 py-1" placeholder="Video file path, e.g. C:\\Stingers\\wipe.webm" value={v} onChange={e => save(k, e.target.value)} /></div>)}<div className="text-[11px] text-[#9fb0c4]">{m}</div></div>;
}
export function PanelHost({ kind }: { kind: PanelKind }) {
  const { prog, prev, preview, trans, setTrans, mix } = useStore();
  const scenes = [...INPUTS as readonly string[], 'Media Clip', 'Media Sequencer', 'Replay'];
  return <div className="h-[300px]">
    {kind === 'inputs' && <InputsTab names={[...INPUTS as readonly string[]]} prog={prog} prev={prev} preview={preview} Fallback={({ name }) => <div className="w-full h-full bg-[#12151a] flex items-center justify-center text-[11px] text-[#6b7684]">{name}</div>} />}
    {kind === 'layouts' && <Layouts />}
    {kind === 'stingers' && <Stingers />}
    {kind === 'replay' && <ReplayTab />}
    {kind === 'fxseq' && <FxSequencer scenes={scenes} trans={trans} transList={TRANSITIONS} prog={prog} prev={prev} setTrans={setTrans} preview={preview} mix={mix} />}
  </div>;
}
