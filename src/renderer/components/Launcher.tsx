import * as Dialog from '@radix-ui/react-dialog';
import { useState, useEffect } from 'react';
import { useStore, RES, ResKey, Format, Enc, ENC_LABEL, autoEnc } from '../store';
import { fitTest, recommend, Fit } from '../fit';
import { logoUrl as logo } from '../brand';
const MP = (k: ResKey) => RES[k][0] * RES[k][1] / 1e6;
function UpdateCheck() {
  const [on, setOn] = useState(localStorage.getItem('remix-aitum-update') !== '0'); const [msg, setMsg] = useState('');
  useEffect(() => { if (!on) { setMsg(''); return; } setMsg('Checking...'); (window as any).remixHw?.aitumUpdate('1.6.8').then((r: any) => setMsg(!r.ok ? 'Could not check: ' + r.error : r.newer ? 'Newer Aitum Vertical available: ' + r.latest + ' (bundled 1.6.8)' : 'Aitum Vertical is up to date (1.6.8)')); }, [on]);
  return <label className="fitnote" style={{ display: 'block', marginTop: 10 }}><input type="checkbox" checked={on} onChange={e => { localStorage.setItem('remix-aitum-update', e.target.checked ? '1' : '0'); setOn(e.target.checked); }} /> Check for Aitum Vertical updates (on by default, turn off any time). Contacts api.aitum.tv, sends the plugin version only. It only reports. Nothing is installed or changed by it, and never during a live session. {msg}</label>;
}
function EncPick() {
  const { enc, set } = useStore(); const [hw, setHw] = useState<any>(null);
  useEffect(() => { (window as any).remixHw?.info().then(setHw).catch(() => {}); }, []);
  const pick = enc === 'auto' ? autoEnc(hw?.gpus || [], hw?.platform || '') : enc;
  return <div className="fitcard" data-testid="encpick"><div className="fitrow"><b>Encoder</b>
    <select aria-label="Encoder" value={enc} onChange={e => { localStorage.setItem('remix-enc', e.target.value); set({ enc: e.target.value as Enc }); }}>{(Object.keys(ENC_LABEL) as Enc[]).map(k => <option key={k} value={k}>{ENC_LABEL[k]}</option>)}</select>
    <span>{enc === 'auto' ? 'Auto picks: ' + ENC_LABEL[pick] : 'Your choice'}</span></div>
    <div className="fitnote">No graphics card or only an Intel integrated GPU? Choose Intel QuickSync or CPU (x264). CPU always works. Everything runs on this computer, nothing remote. Preview/render GPU: OBS only sets this in OBS Settings &gt; Advanced &gt; Video (Windows), Remix cannot change it over the OBS link. Remix applies the encoder at START and does not claim a hardware encoder works until Test my computer records successfully.</div></div>;
}
function FitCard() {
  const { res, res2, format, online, set } = useStore();
  const [hw, setHw] = useState<any>(null); const [fits, setFits] = useState<Fit[]>([]); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { (window as any).remixHw?.info().then(setHw).catch(() => {}); }, []);
  const load = MP(res) + (format === 'both' ? MP(res2) : 0); const rec = fits.length ? recommend(fits) : null;
  const run = async () => { setBusy(true); setFits([]); try { const r = await fitTest(['1080P', '2K', '4K'], 6, setMsg); setFits(r); setMsg(''); } catch (e: any) { setMsg(String(e.message || e)); } setBusy(false); };
  return (
    <div className="fitcard" data-testid="fitcard">
      <div className="fitrow"><b>Your computer</b><span>{hw ? `${hw.cpu}, ${hw.cores} threads, ${hw.ramGB} GB RAM` : 'not readable here'}</span></div>
      <div className="fitrow"><b>Graphics</b><span>{hw?.gpus?.length ? hw.gpus.join(', ') : 'not detected'}</span></div>
      <div className="fitrow"><b>Pick uses</b><span>{load.toFixed(1)} megapixels per frame <em>(Estimated: pixel count only)</em></span></div>
      <div className="fitrow"><button className="bev" onClick={run} disabled={busy || !online} title={online ? 'Records about 6 seconds per size to a temporary file, then deletes it. Never streams.' : 'Needs OBS connected (press START first, then test from the top bar later)'}>{busy ? 'TESTING...' : 'TEST MY COMPUTER'}</button><span>{msg || (online ? 'About 25 seconds. Local only.' : 'Needs OBS running. Not available before START.')}</span></div>
      {fits.length > 0 && <table className="fittab"><thead><tr><th>16:9 size</th><th>CPU</th><th>Frames</th><th>Result (Measured)</th></tr></thead><tbody>{fits.map(f => <tr key={f.size}><td>{f.size}</td><td>{f.cpu ?? '-'}%</td><td>{f.fps ?? '-'} fps</td><td className={f.clean ? 'ok' : 'bad'}>{f.note}</td></tr>)}</tbody></table>}
      {rec && <div className="fitrec"><b>Suggested:</b> {rec.text} {rec.single && <button className="bev" onClick={() => set({ res: rec.single!, res2: rec.both ?? '1080P' })}>USE IT</button>}</div>}
      <div className="fitnote">{fits.length ? 'Measured = OBS stats during a short test. Estimated = worked out from the measured test. A short test is a start, not a promise for a long show.' : 'Without the test everything here is Estimated. 9:16 + 16:9 together doubles the pixels.'}</div>
    </div>);
}
export function Launcher() {
  const { res, res2, format, checking, error, set, start, boot } = useStore();
  const setFormat = (f: Format) => set({ format: f, vertical: f === '9:16' });
  return (
    <div className="launcher">
      <div className="lbrand"><img src={logo} alt="" /><div className="lword"><b>REMIX</b><span>switcher</span><em>connect. mix. stream.</em></div></div>
      <div className="lpanel">
        <h1>Session</h1>
        <select aria-label="Session"><option>My event</option><option>New session</option></select>
        <div className="seg" role="radiogroup" aria-label="Format">{(['16:9', '9:16', 'both'] as Format[]).map(f => <button key={f} role="radio" aria-checked={format === f} className={'segb' + (format === f ? ' on' : '')} onClick={() => setFormat(f)}>{f === 'both' ? 'Both 16:9 + 9:16' : f + (f === '16:9' ? ' Landscape' : ' Vertical')}</button>)}</div>
        <div className="tiles" role="radiogroup" aria-label="Resolution">
          {(Object.keys(RES) as ResKey[]).map(k => (
            <button key={k} role="radio" aria-checked={res === k} className={'tile' + (res === k ? ' on' : '')} onClick={() => set({ res: k })}>
              <div className="mon"><span>{k}</span></div>
              <div className="meta">Resolution: <b>{RES[k][0]}x{RES[k][1]}</b></div><div className="meta">Aspect Ratio: <b>{format === '9:16' ? '9:16' : '16:9'}</b></div>
            </button>))}
        </div>
        {format === 'both' && <div className="seg" role="radiogroup" aria-label="Vertical size"><span className="segl">9:16 size</span>{(Object.keys(RES) as ResKey[]).map(k => <button key={k} role="radio" aria-checked={res2 === k} className={'segb' + (res2 === k ? ' on' : '')} onClick={() => set({ res2: k })}>{k} ({RES[k][1]}x{RES[k][0]})</button>)}</div>}
        <EncPick />
        <FitCard />
        <UpdateCheck />
        <div className="lbtns"><button className="bev" onClick={() => start()} disabled={boot.phase === 'running'}>START</button><button className="bev" onClick={() => window.close()}>CLOSE</button></div>
        {false && checking && <div className="loading" role="status">Loading Devices... <i>{checking}</i></div>}
      </div>
      <Dialog.Root open={!!error} onOpenChange={o => !o && set({ error: null })}>
        <Dialog.Portal><Dialog.Overlay className="ovl" /><Dialog.Content className="dlgc"><Dialog.Title>Cannot start</Dialog.Title>
          <Dialog.Description>{error}</Dialog.Description><Dialog.Close asChild><button className="bev">OK</button></Dialog.Close></Dialog.Content></Dialog.Portal>
      </Dialog.Root>
    </div>);
}
