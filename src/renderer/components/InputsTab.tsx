import { useEffect, useRef, useState, ReactNode } from 'react';
import { INPUTS, thumb, refreshInput, readStream, setStream, removeStream, StreamInfo, readWeb, setWeb, removeWeb, interactWeb } from '../obs/inputs';

// INPUT PREVIEWS tab (same menu as AUDIO MIXER, LOGO, TICKER). Live picture per source from OBS (small frames, one tile at a time),
// with the old stock clip as fallback when OBS has no video. Refresh circle per tile. Stream address (RTMP etc.) for Input 1 to 4 in the bar below.
export function InputsTab({ names, prog, prev, preview, program, Fallback }: { program?: (n: string) => void; names: string[]; prog: string; prev: string; preview: (n: string) => void; Fallback: (p: { name: string }) => ReactNode }) {
  const [img, setImg] = useState<Record<string, string | undefined>>({}); const [msg, setMsg] = useState(''); const alive = useRef(false);
  const [sel, setSel] = useState<string>(INPUTS[3]); const [url, setUrl] = useState(''); const [mode, setMode] = useState<'stream' | 'web'>('stream'); const [wi, setWi] = useState({ exists: false, url: '' }); const [si, setSi] = useState<StreamInfo>({ exists: false, url: '', enabled: false });
  useEffect(() => { alive.current = true; (async () => { let i = 0; while (alive.current) { const s = names[i++ % names.length]; const d = await thumb(s); if (!alive.current) break; setImg(x => (x[s] === d ? x : { ...x, [s]: d })); await new Promise(r => setTimeout(r, 80)); } })(); return () => { alive.current = false; }; }, [names.join('|')]);
  useEffect(() => { let on = true; (mode === 'stream' ? readStream(sel).then(r => { if (on) { setSi(r); setUrl(r.url); } }) : readWeb(sel).then(r => { if (on) { setWi(r); setUrl(r.url); } })); return () => { on = false; }; }, [sel, mode]);
  const field = 'border border-[#0d1014] bg-[#12161b] text-[11px] text-[#e6ebf2] px-1.5 h-[22px]'; const b = 'border border-[#0d1014] bg-[#2b323c] hover:bg-[#363f4b] text-[11px] px-2 h-[22px] whitespace-nowrap';
  return (<div className="h-full flex flex-col gap-1" data-testid="inputs-tab">
    <div className="flex-1 min-h-0 grid grid-cols-4 gap-1">{names.map(n => <div key={n} className={'relative overflow-hidden border-2 cursor-pointer ' + (prog === n ? 'border-[#e53935]' : prev === n ? 'border-[#2f9e4f]' : 'border-[#0d1014]')} onClick={() => preview(n)} onDoubleClick={() => program?.(n)} title="Click = Preview, double-click = Program" data-testid="input-tile">
      {img[n] ? <img src={img[n]} className="w-full h-full object-cover" draggable={false} /> : <Fallback name={n} />}
      <span className="absolute left-0 bottom-0 bg-black/70 text-[11px] px-1">{n}</span>
      <span className="absolute left-1 top-1 inline-block h-[7px] w-[7px] rounded-full" style={{ background: img[n] ? '#3be34b' : '#6b7684' }} title={img[n] ? 'live picture from OBS' : 'no picture from OBS'} />
      <button className="absolute right-1 top-1 h-[20px] w-[20px] rounded-full bg-black/65 text-[12px] leading-none hover:bg-black/85" title="Refresh this source (reload web page, restart stream or file, switch camera off and on)" aria-label={'Refresh ' + n} data-testid="input-refresh" onClick={async e => { e.stopPropagation(); setMsg(n + ': refreshing...'); setMsg(n + ': ' + await refreshInput(n)); }}>&#8635;</button>
    </div>)}</div>
    <div className="shrink-0 flex items-center gap-1" data-testid="stream-bar">
      <select className={field} value={sel} onChange={e => setSel(e.target.value)} aria-label="Input for the stream address">{INPUTS.map(i => <option key={i}>{i}</option>)}</select>
      <select className={field} value={mode} onChange={e => setMode(e.target.value as any)} aria-label="Kind" data-testid="input-mode"><option value="stream">Stream</option><option value="web">Web page</option></select>
      <input className={field + ' flex-1 min-w-0'} placeholder={mode === 'stream' ? 'Stream address: rtmp://host/app/name (also srt, rtsp, http, udp)' : 'Web page: https://...'} value={url} onChange={e => setUrl(e.target.value)} data-testid="input-url" aria-label="Stream address" />
      <button className={b + ' !bg-[#2f8f83]'} data-testid="input-use" onClick={async () => { if (mode === 'stream') { const r = await setStream(sel, url); setMsg(r.msg); setSi(await readStream(sel)); } else { const r = await setWeb(sel, url); setMsg(r.msg); setWi(await readWeb(sel)); } }}>{(mode === 'stream' ? si.exists : wi.exists) ? 'Update' : mode === 'stream' ? 'Use stream' : 'Use page'}</button>
      {mode === 'web' && wi.exists && <button className={b} data-testid="input-interact" onClick={async () => setMsg(await interactWeb(sel))}>Interact</button>}
      {(mode === 'stream' ? si.exists : wi.exists) && <button className={b} onClick={async () => { if (mode === 'stream') { const r = await removeStream(sel); setMsg(r.msg); setSi(await readStream(sel)); } else { const r = await removeWeb(sel); setMsg(r.msg); setWi(await readWeb(sel)); } }}>Remove</button>}
    </div>
    <div className="shrink-0 text-[10px] text-[#8c97a8] truncate" data-testid="input-msg" title="Pictures are small frames asked from OBS one at a time; cost on a real PC not measured. Remix runs no stream server yet. Refresh and streams not tested on real OBS or Windows.">{msg || 'Click a tile for Preview. Circle = refresh. Not tested on real OBS or Windows; no stream server is bundled.'}</div>
  </div>);
}
