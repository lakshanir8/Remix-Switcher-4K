import { useEffect, useRef, useState } from 'react';
import { INPUTS, thumb, refreshInput, readStream, setStream, removeStream, StreamInfo } from '../obs/inputs';
import { obsCall } from '../store';

// Topbar "Inputs" popup: one live tile per input with a refresh button and an optional stream address (RTMP and others).
// Frames are polled from OBS (GetSourceScreenshot), small and slow, and only while the popup is open.
export function InputsPanel({ btn }: { btn: string }) {
  const [open, setOpen] = useState(false); const [img, setImg] = useState<Record<string, string | undefined>>({});
  const [st, setSt] = useState<Record<string, StreamInfo>>({}); const [url, setUrl] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Record<string, string>>({}); const [sel, setSel] = useState('');
  const alive = useRef(false);
  const loadStreams = async () => { const o: Record<string, StreamInfo> = {}; const u: Record<string, string> = {}; for (const s of INPUTS) { o[s] = await readStream(s); u[s] = o[s].url; } setSt(o); setUrl(x => ({ ...u, ...Object.fromEntries(Object.entries(x).filter(([k, v]) => v && !u[k])) })); };
  useEffect(() => {
    if (!open) return; alive.current = true; loadStreams();
    // One tile at a time, about 4 frames a second per tile at most, so OBS is never asked for 4 pictures at once.
    (async () => { let i = 0; while (alive.current) { const s = INPUTS[i++ % INPUTS.length]; const d = await thumb(s); if (!alive.current) break; setImg(x => ({ ...x, [s]: d })); await new Promise(r => setTimeout(r, 60)); } })();
    return () => { alive.current = false; };
  }, [open]);
  const note = (s: string, m: string) => setMsg(x => ({ ...x, [s]: m }));
  const toPrev = async (s: string) => { setSel(s); await obsCall('SetCurrentPreviewScene', { sceneName: s }); };
  const toProg = async (s: string) => { await obsCall('SetCurrentProgramScene', { sceneName: s }); };
  return (<>
    <button className={btn} onClick={() => setOpen(true)} title="Live tiles for Input 1 to 4, refresh a source, add a stream address" data-testid="inputs-btn">Inputs</button>
    {open && <div className="fixed inset-0 z-[300] flex items-start justify-center bg-black/55 pt-14" onClick={() => setOpen(false)} role="dialog" aria-label="Inputs">
      <div className="w-[1000px] max-w-[96vw] max-h-[88vh] overflow-auto rounded-md border border-[#0d1014] bg-[#222831] p-4 text-[#e6ebf2] shadow-2xl" onClick={e => e.stopPropagation()} data-testid="inputs-popup">
        <div className="mb-1 flex items-center"><div className="flex-1 text-[15px] font-bold">Inputs</div><button className="px-2 text-[#9fb0c4]" onClick={() => setOpen(false)} aria-label="Close">x</button></div>
        <div className="mb-3 text-[12px] text-[#9fb0c4]">Click a tile to send it to Preview. Double click to send it to Program. The circle button refreshes the source (reload a web page, restart a stream or file, switch a camera off and on).</div>
        <div className="grid grid-cols-4 gap-3">
          {INPUTS.map(s => { const d = img[s]; const si = st[s]; return (<div key={s} className="rounded border bg-[#1b2027] p-2" style={{ borderColor: sel === s ? '#f2ba36' : '#0d1014' }} data-testid="input-tile">
            <div className="mb-1 flex items-center gap-1.5 text-[12px] font-bold"><span className="inline-block h-[8px] w-[8px] rounded-full" style={{ background: d ? '#3be34b' : '#6b7684' }} />{s}<span className="flex-1" /><span className="font-normal text-[#7d8998]">{d ? 'live' : 'no signal'}</span></div>
            <div className="aspect-video w-full cursor-pointer overflow-hidden bg-black flex items-center justify-center" onClick={() => toPrev(s)} onDoubleClick={() => toProg(s)} data-testid="input-thumb">
              {d ? <img src={d} className="h-full w-full object-cover" draggable={false} /> : <span className="text-[11px] text-[#8c97a8]">No signal</span>}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <button className="h-[28px] w-[28px] rounded-full border border-[#0d1014] bg-[#2b323c] hover:bg-[#363f4b]" title="Refresh this input's source" aria-label={'Refresh ' + s} data-testid="input-refresh" onClick={async () => { note(s, 'Refreshing...'); note(s, await refreshInput(s)); }}>&#8635;</button>
              <button className="flex-1 border border-[#0d1014] bg-[#2b323c] px-2 py-1 text-[11px] hover:bg-[#363f4b]" onClick={() => toPrev(s)}>To Preview</button>
              <button className="flex-1 border border-[#0d1014] bg-[#2b323c] px-2 py-1 text-[11px] hover:bg-[#363f4b]" onClick={() => toProg(s)}>To Program</button>
            </div>
            <div className="mt-2 text-[11px] text-[#9fb0c4]">Stream address (RTMP and others){si?.exists ? <span className="ml-1 text-[#3be34b]">in use</span> : null}</div>
            <input className="mt-0.5 w-full border border-[#0d1014] bg-[#12151a] px-1.5 py-1 text-[11px] text-[#e6ebf2]" placeholder="rtmp://host/app/name" value={url[s] ?? ''} onChange={e => setUrl(x => ({ ...x, [s]: e.target.value }))} data-testid="input-url" aria-label={s + ' stream address'} />
            <div className="mt-1 flex gap-1.5"><button className="flex-1 border border-[#0d1014] bg-[#2f8f83] px-2 py-1 text-[11px] hover:bg-[#37a193]" data-testid="input-use" onClick={async () => { const r = await setStream(s, url[s] ?? ''); note(s, r.msg); loadStreams(); }}>{si?.exists ? 'Update' : 'Use stream'}</button>
              {si?.exists && <button className="border border-[#0d1014] bg-[#2b323c] px-2 py-1 text-[11px] hover:bg-[#363f4b]" onClick={async () => { const r = await removeStream(s); note(s, r.msg); loadStreams(); }}>Remove</button>}</div>
            {msg[s] && <div className="mt-1 text-[11px] text-[#9fb0c4]" data-testid="input-msg">{msg[s]}</div>}
          </div>); })}
        </div>
        <div className="mt-3 rounded border border-[#0d1014] bg-[#1b2027] p-2.5 text-[11px] text-[#9fb0c4]" data-testid="inputs-disclosure">
          Disclosure: tiles are small pictures asked from OBS one at a time. Their cost on a real PC is not measured. A stream address is read by OBS as a media source; Remix does not run a stream server yet, so a drone or phone needs a server that accepts its stream. Refresh actions are not tested on real OBS, cameras or Windows. Placeholder colour sources stay in the scene and the stream source is added on top.
        </div>
      </div></div>}
  </>);
}
