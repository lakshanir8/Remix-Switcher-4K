import { useState } from 'react';
import { scanDevices, addDevice, Scan, Dev } from '../obs/devices';
import { useStore } from '../store';

// Topbar button: asks OBS which capture devices it can see (Blackmagic, USB/UVC cards such as PiBOX, NDI).
export function DeviceCheck({ btn }: { btn: string }) {
  const [open, setOpen] = useState(false); const [s, setS] = useState<Scan | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const scene = useStore((x: any) => x.prog ?? '');
  const run = async (probe: boolean) => { setBusy(true); setMsg(''); try { setS(await scanDevices(probe)); } catch (e: any) { setS({ ok: false, err: String(e?.message || e), kinds: [], probed: probe }); } setBusy(false); };
  const add = async (d: Dev) => { if (!scene) { setMsg('No program scene known yet.'); return; } const r = await addDevice(scene, d, d.name.slice(0, 40) || 'Capture'); setMsg(r.ok ? 'Added "' + d.name + '" to scene ' + scene + '.' : 'OBS refused: ' + r.err); };
  return (<>
    <button className={btn} onClick={() => { setOpen(true); run(false); }} title="List capture devices OBS can see: Blackmagic, USB capture cards, NDI" data-testid="dev-detect">Devices</button>
    {open && <div className="fixed inset-0 z-[300] flex items-start justify-center bg-black/55 pt-14" onClick={() => setOpen(false)} role="dialog" aria-label="Capture devices">
      <div className="w-[700px] max-w-[94vw] max-h-[85vh] overflow-auto rounded-md border border-[#0d1014] bg-[#222831] p-4 text-[#e6ebf2] shadow-2xl" onClick={e => e.stopPropagation()} data-testid="dev-popup">
        <div className="mb-1 flex items-center"><div className="flex-1 text-[15px] font-bold">Capture devices (from OBS)</div><button className="px-2 text-[#9fb0c4]" onClick={() => setOpen(false)} aria-label="Close">x</button></div>
        <div className="mb-3 text-[12px] text-[#9fb0c4]">{busy ? 'Asking OBS...' : s?.ok ? 'OBS ' + s.obs + '. Lists are what OBS reports; a name tag like "PiBOX (by name)" is a hint from the name only.' : s?.err || ''}</div>
        {(s?.kinds || []).map(r => <div key={r.k.kind} className="mb-2 rounded border border-[#0d1014] bg-[#1b2027] p-2.5 text-[12px]" data-testid="dev-kind">
          <div className="flex items-center gap-2"><b className="text-[13px]">{r.k.label}</b><span className="flex-1" /><span className={r.present ? 'text-[#3be34b]' : 'text-[#7d8998]'}>{r.present ? 'available in OBS' : 'not in this OBS'}</span></div>
          <div className="text-[#7d8998]">Source type: {r.k.kind}. Typical: {r.k.how}.</div>
          {r.items.map(d => <div key={d.value} className="mt-1 flex items-center gap-2" data-testid="dev-row"><span className="flex-1 truncate">{d.name}{d.tag && <span className="ml-2 rounded bg-[#2f8f83] px-1.5 text-[10px]">{d.tag}</span>}{!d.enabled && <span className="ml-2 text-[#e6c53a]">not selectable now</span>}</span><button className="px-2 py-0.5 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" disabled={!d.enabled} onClick={() => add(d)}>Add as source</button></div>)}
          {r.present && <div className="mt-1 text-[#9fb0c4]">{r.note}</div>}
          {r.k.kind === 'ndi_source' && <div className="mt-1 text-[11px] text-[#9fb0c4]" data-testid="ndi-note">NDI&reg; is a registered trademark of Vizrt NDI AB. About NDI: ndi.video. NDI is not bundled with Remix. Runtime download: ndi.link/NDIRedistV5. NDI Tools: ndi.video/tools.</div>}
        </div>)}
        {msg && <div className="mt-1 text-[12px] text-[#9fb0c4]">{msg}</div>}
        <div className="mt-3 flex justify-end gap-2"><button className="px-3 py-1 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" onClick={() => run(false)} disabled={busy}>Detect again</button><button className="px-3 py-1 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" onClick={() => run(true)} disabled={busy} title="Adds a hidden temporary scene and source in OBS, reads its device list, then removes both">Scan with temporary source</button><button className="px-3 py-1 bg-[#2f8f83] text-white" onClick={() => setOpen(false)}>Close</button></div>
      </div></div>}
  </>);
}
