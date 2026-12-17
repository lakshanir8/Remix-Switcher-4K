import * as Dialog from '@radix-ui/react-dialog';
import { useStore, RES, ResKey } from '../store';
import logo from '../assets/logo-c.svg';

export function Launcher() {
  const { res, vertical, error, set, start, boot, obsPlan, obsChosen, chooseObs } = useStore();
  // OBS at start-up: if an installed copy is new enough it is used as it is. If it is missing or too
  // old, this panel shows exactly what was found and waits for a choice. Nothing starts or updates by itself.
  const needs = !!obsPlan?.needDecision && !obsChosen;
  return (
    <div className="launcher">
      <div className="lbrand"><img src={logo} alt="" /><div className="lword"><b>REMUX</b><span>ultra hd</span><em>connect. mix. stream.</em></div></div>
      <div className="lpanel">
        <h1>Session</h1>
        <div className="text-[11px] text-[#8c97a8] leading-snug mb-1">One session. OBS carries the scenes, sources and profile; Remux UltraHD drives them.</div>
        <div className="tiles" role="radiogroup" aria-label="Resolution">
          {(Object.keys(RES) as ResKey[]).map(k => (
            <button key={k} role="radio" aria-checked={res === k} className={'tile' + (res === k ? ' on' : '')} onClick={() => set({ res: k })}>
              <div className="mon"><span>{k}</span></div>
              <div className="meta">Resolution: <b>{RES[k][0]}x{RES[k][1]}</b></div><div className="meta">Aspect Ratio: <b>16:9</b></div>
              <label onClick={e => e.stopPropagation()}><input type="checkbox" checked={res === k && vertical} onChange={e => set({ res: k, vertical: e.target.checked })} /> Vertical</label>
            </button>))}
        </div>

        {needs && (
          <div className="mt-2 bg-[#1b1f26] border border-[#3a414d] rounded-[3px] p-2 text-[11px] text-[#cfd6e0]" data-obs-decision>
            <div className="font-bold text-[#f2ba36] mb-1">OBS on this computer</div>
            <div className="text-[#aeb7c4] leading-snug">{obsPlan.note}</div>
            <div className="mt-1.5 space-y-0.5 font-mono text-[10px] text-[#9aa5b4]">
              <div>Installed: {obsPlan.system.found ? (obsPlan.system.version ? 'OBS ' + obsPlan.system.version : 'OBS, version unknown') + ' at ' + obsPlan.system.path : 'none found'}</div>
              <div>In this build: {obsPlan.bundled.found ? (obsPlan.bundled.version ? 'OBS ' + obsPlan.bundled.version : 'OBS, version unknown') + (obsPlan.bundled.verified ? ', files match the manifest' : ', unverified') : 'no copy'}</div>
              <div>Needed: OBS {obsPlan.min} or newer</div>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {obsPlan.system.found && obsPlan.systemOk && <button className="bev" onClick={() => chooseObs('system')}>Use the installed OBS</button>}
              {obsPlan.bundled.found && obsPlan.bundledOk && <button className="bev" onClick={() => chooseObs('bundled')}>Use the copy in this build</button>}
            </div>
            <div className="text-[10px] text-[#8c97a8] mt-1.5">Nothing is installed, updated or started until you pick one. OBS itself is free at obsproject.com/download.</div>
          </div>
        )}

        <div className="lbtns">
          <button className="bev" onClick={() => start()} disabled={boot.phase === 'running' || needs}>START</button>
          <button className="bev" onClick={() => window.close()}>CLOSE</button>
        </div>
      </div>
      <Dialog.Root open={!!error} onOpenChange={o => !o && set({ error: null })}>
        <Dialog.Portal><Dialog.Overlay className="ovl" /><Dialog.Content className="dlgc"><Dialog.Title>Cannot start</Dialog.Title>
          <Dialog.Description>{error}</Dialog.Description><Dialog.Close asChild><button className="bev">OK</button></Dialog.Close></Dialog.Content></Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
