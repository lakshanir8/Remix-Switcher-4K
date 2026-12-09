import * as Dialog from '@radix-ui/react-dialog';
import { useStore, RES, ResKey } from '../store';
import logo from '../assets/logo-c.svg';
export function Launcher() {
  const { res, vertical, checking, error, set, start, boot } = useStore();
  return (
    <div className="launcher">
      <div className="lbrand"><img src={logo} alt="" /><div className="lword"><b>REMIX</b><span>switcher</span><em>connect. mix. stream.</em></div></div>
      <div className="lpanel">
        <h1>Session</h1>
        <select aria-label="Session"><option>My event</option><option>New session</option></select>
        <div className="tiles" role="radiogroup" aria-label="Resolution">
          {(Object.keys(RES) as ResKey[]).map(k => (
            <button key={k} role="radio" aria-checked={res === k} className={'tile' + (res === k ? ' on' : '')} onClick={() => set({ res: k })}>
              <div className="mon"><span>{k}</span></div>
              <div className="meta">Resolution: <b>{RES[k][0]}x{RES[k][1]}</b></div><div className="meta">Aspect Ratio: <b>16:9</b></div>
              <label onClick={e => e.stopPropagation()}><input type="checkbox" checked={res === k && vertical} onChange={e => set({ res: k, vertical: e.target.checked })} /> Vertical</label>
            </button>))}
        </div>
        <div className="lbtns"><button className="bev" onClick={() => start()} disabled={boot.phase === 'running'}>START</button><button className="bev" onClick={() => window.close()}>CLOSE</button></div>
        {false && checking && <div className="loading" role="status">Loading Devices... <i>{checking}</i></div>}
      </div>
      <Dialog.Root open={!!error} onOpenChange={o => !o && set({ error: null })}>
        <Dialog.Portal><Dialog.Overlay className="ovl" /><Dialog.Content className="dlgc"><Dialog.Title>Cannot start</Dialog.Title>
          <Dialog.Description>{error}</Dialog.Description><Dialog.Close asChild><button className="bev">OK</button></Dialog.Close></Dialog.Content></Dialog.Portal>
      </Dialog.Root>
    </div>);
}
