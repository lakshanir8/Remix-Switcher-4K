import { useStore, INPUTS, TRANSITIONS } from '../store';
import { InputsTab } from './InputsTab';
import { ReplayTab } from './ReplayTab';
import { FxSequencer } from './FxSequencer';
// Hosts the same panels the V2/V3 tab menu uses, for the V1 Studio layout (which uses windows instead of a tab menu).
export type PanelKind = 'inputs' | 'replay' | 'fxseq';
export const PANEL_TITLE: Record<PanelKind, string> = { inputs: 'Input Previews and Streams', replay: 'Instant Replay', fxseq: 'FX Sequencer' };
export function PanelHost({ kind }: { kind: PanelKind }) {
  const { prog, prev, preview, trans, setTrans, mix } = useStore();
  const scenes = [...INPUTS as readonly string[], 'Media Clip', 'Media Sequencer', 'Replay'];
  return <div className="h-[300px]">
    {kind === 'inputs' && <InputsTab names={[...INPUTS as readonly string[]]} prog={prog} prev={prev} preview={preview} Fallback={({ name }) => <div className="w-full h-full bg-[#12151a] flex items-center justify-center text-[11px] text-[#6b7684]">{name}</div>} />}
    {kind === 'replay' && <ReplayTab />}
    {kind === 'fxseq' && <FxSequencer scenes={scenes} trans={trans} transList={TRANSITIONS} prog={prog} prev={prev} setTrans={setTrans} preview={preview} mix={mix} />}
  </div>;
}
