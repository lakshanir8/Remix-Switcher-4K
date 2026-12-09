import { useEffect, useState } from 'react';
import { obsCall } from '../store';
import { BR_MIN, BR_MAX } from '../obs/presets';
import { PLATFORMS, findPreset } from '../obs/platforms';

// Topbar "Stream" popup: Stream 1 (address, key, bitrate) is sent to OBS. Stream 2 is saved here only (OBS has one stream output).
// Keys are encrypted by the OS through the main process. The key never goes into localStorage, logs or the page text.
const sec: any = (window as any).remixSecrets;
const mem: Record<string, string> = {};
const kGet = async (n: string) => { if (sec) { const r = await sec.get(n); if (r?.ok) return String(r.value || ''); } return mem[n] ?? ''; };
const kSet = async (n: string, v: string): Promise<string> => { mem[n] = v; if (!sec) return 'Kept in memory for this session only (no OS encryption here).'; const r = await sec.set(n, v); return r?.ok ? 'Key saved encrypted on this PC.' : 'Not saved to disk (' + (r?.reason || 'unknown') + '). Kept in memory for this session only.'; };
type S = { url: string; key: string; kbps: number; preset: string };
const blank = (): S => ({ url: '', key: '', kbps: 5000, preset: '' });
const load = (n: 1 | 2): Omit<S, 'key'> => { try { return { ...blank(), ...JSON.parse(localStorage.getItem('remix-stream' + n) || '{}') }; } catch { return blank(); } };
const saveMeta = (n: 1 | 2, s: S) => localStorage.setItem('remix-stream' + n, JSON.stringify({ url: s.url, kbps: s.kbps, preset: s.preset }));
export function StreamSettings() {
  const [open, setOpen] = useState(false); const [s, setS] = useState<[S, S]>([blank(), blank()]); const [show, setShow] = useState<[boolean, boolean]>([false, false]);
  const [msg, setMsg] = useState<[string, string]>(['', '']); const [busy, setBusy] = useState(false);
  useEffect(() => { const f = () => setOpen(true); window.addEventListener('remix-open-stream', f); return () => window.removeEventListener('remix-open-stream', f); }, []);
  useEffect(() => { if (!open) return; (async () => { const a = { ...load(1), key: await kGet('stream1-key') }; const b = { ...load(2), key: await kGet('stream2-key') }; setS([a, b]); })(); }, [open]);
  const up = (i: 0 | 1, p: Partial<S>) => setS(x => { const n: [S, S] = [x[0], x[1]]; n[i] = { ...n[i], ...p }; return n; });
  const note = (i: 0 | 1, m: string) => setMsg(x => { const n: [string, string] = [x[0], x[1]]; n[i] = m; return n; });
  const bad = (v: S) => !(v.kbps >= BR_MIN && v.kbps <= BR_MAX) ? `Bitrate must be ${BR_MIN} to ${BR_MAX} kbps.` : !/^rtmps?:\/\/\S+/i.test(v.url.trim()) ? 'Address must start with rtmp:// or rtmps://.' : '';
  const save2 = async () => { const e = bad(s[1]); if (e) return note(1, e); saveMeta(2, s[1]); note(1, 'Saved. ' + await kSet('stream2-key', s[1].key)); };
  const apply1 = async () => {
    const v = s[0]; const e = bad(v); if (e) return note(0, e); setBusy(true); saveMeta(1, v); const k = await kSet('stream1-key', v.key);
    const st = await obsCall('GetStreamStatus'); if (st.ok && st.data.outputActive) { setBusy(false); return note(0, 'OBS is streaming now. Stop the stream, then apply again. (' + k + ')'); }
    const a = await obsCall('SetStreamServiceSettings', { streamServiceType: 'rtmp_custom', streamServiceSettings: { server: v.url.trim(), key: v.key, use_auth: false } });
    const b = await obsCall('SetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: 'VBitrate', parameterValue: String(Math.round(v.kbps)) });
        let vm = ''; const fp = findPreset(v.preset)?.p; if (fp) { const rs = await obsCall('GetRecordStatus'); if (rs.ok && rs.data.outputActive) vm = ' Recording is running, so size and fps were not changed.'; else { const r = await obsCall('SetVideoSettings', { outputWidth: fp.w, outputHeight: fp.h, fpsNumerator: fp.fps, fpsDenominator: 1 }); vm = r.ok ? ` Size ${fp.w}x${fp.h} at ${fp.fps} fps sent.` : ' OBS refused size/fps: ' + (r as any).err; } }
    note(0, (a.ok && b.ok ? 'Sent to OBS: address, key and ' + Math.round(v.kbps) + ' kbps.' + vm + ' ' : 'OBS refused: ' + (!a.ok ? a.err : !b.ok ? (b as any).err : '') + '. ') + k); setBusy(false);
  };
  const box = 'w-full border border-[#0d1014] bg-[#12161b] px-1.5 py-1 text-[12px] text-[#e6ebf2]';
  const sect = (i: 0 | 1) => { const v = s[i]; return (<div className="rounded border border-[#0d1014] bg-[#1b2027] p-3" data-testid={'stream-' + (i + 1)}>
    <div className="mb-1 text-[13px] font-bold">Stream {i + 1} {i === 1 && <span className="ml-1 text-[11px] font-normal text-[#e6c53a]">saved here only, not sent to OBS yet</span>}</div>
    <div className="text-[11px] text-[#9fb0c4]">Platform and preset (figures from the platform's own guide)</div>
    {(() => { const f = findPreset(v.preset); const plat = f?.plat.id ?? ''; const P = PLATFORMS.find(x => x.id === plat); return (<>
      <div className="flex gap-1.5"><select className={box + ' !w-[110px]'} value={plat} onChange={e => { const pl = PLATFORMS.find(x => x.id === e.target.value); const q = pl?.presets[0]; up(i, q ? { preset: q.id, kbps: q.kbps } : { preset: '' }); }} data-testid={'st-plat-' + (i + 1)}><option value="">Custom</option>{PLATFORMS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
      <select className={box} disabled={!P} value={v.preset} onChange={e => { const q = findPreset(e.target.value)?.p; up(i, { preset: e.target.value, ...(q ? { kbps: q.kbps } : {}) }); }} data-testid={'st-preset-' + (i + 1)}>{P ? P.presets.map(q => <option key={q.id} value={q.id}>{q.label}</option>) : <option>Type your own bitrate below</option>}</select></div>
      {P && <div className="mt-1 text-[10px] text-[#8c97a8]" data-testid={'st-src-' + (i + 1)}>Source: {P.src}. {P.note} {f && <>Picks {f.p.w}x{f.p.h} at {f.p.fps} fps{i === 0 ? ' (sent to OBS on Apply)' : ''}.</>}</div>}</>); })()}
    <div className="mt-1.5 text-[11px] text-[#9fb0c4]">Stream address</div>
    <input className={box} placeholder="rtmp://host/app" value={v.url} onChange={e => up(i, { url: e.target.value })} data-testid={'st-url-' + (i + 1)} />
    <div className="mt-1.5 text-[11px] text-[#9fb0c4]">Stream key (secret)</div>
    <div className="flex gap-1.5"><input className={box} type={show[i] ? 'text' : 'password'} autoComplete="off" value={v.key} onChange={e => up(i, { key: e.target.value })} data-testid={'st-key-' + (i + 1)} aria-label={'Stream ' + (i + 1) + ' key'} />
      <button className="border border-[#0d1014] bg-[#2b323c] px-2 text-[11px] hover:bg-[#363f4b]" onClick={() => setShow(x => { const n: [boolean, boolean] = [x[0], x[1]]; n[i] = !n[i]; return n; })}>{show[i] ? 'Hide' : 'Show'}</button></div>
    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#9fb0c4]"><span>Custom bitrate (kbps)</span><input type="number" min={BR_MIN} max={BR_MAX} step={100} className="w-24 border border-[#0d1014] bg-[#12161b] px-1.5 py-0.5 text-[12px] text-[#e6ebf2]" value={v.kbps} onChange={e => up(i, { kbps: Number(e.target.value) })} data-testid={'st-kbps-' + (i + 1)} /></div>
    <div className="mt-2 flex items-center gap-2">{i === 0 ? <button className="bg-[#2f8f83] px-3 py-1 text-[12px] hover:bg-[#37a193] disabled:opacity-50" disabled={busy} onClick={apply1} data-testid="st-apply-1">Apply to OBS</button> : <button className="bg-[#2b323c] px-3 py-1 text-[12px] hover:bg-[#363f4b]" onClick={save2} data-testid="st-save-2">Save</button>}</div>
    {msg[i] && <div className="mt-1 text-[11px] text-[#9fb0c4]" data-testid={'st-msg-' + (i + 1)}>{msg[i]}</div>}
  </div>); };
  return (<>
    {open && <div className="fixed inset-0 z-[300] flex items-start justify-center bg-black/55 pt-14" onClick={() => setOpen(false)} role="dialog" aria-label="Stream settings">
      <div className="w-[860px] max-w-[95vw] max-h-[88vh] overflow-auto rounded-md border border-[#0d1014] bg-[#222831] p-4 text-[#e6ebf2] shadow-2xl" onClick={e => e.stopPropagation()} data-testid="st-popup">
        <div className="mb-1 flex items-center"><div className="flex-1 text-[15px] font-bold">Stream settings</div><button className="px-2 text-[#9fb0c4]" onClick={() => setOpen(false)} aria-label="Close">x</button></div>
        <div className="mb-3 text-[12px] text-[#9fb0c4]">Stream 1 goes to OBS when you press Apply. Recording format and frame rate are in the Output popup.</div>
        <div className="grid grid-cols-2 gap-3">{sect(0)}{sect(1)}</div>
        <div className="mt-3 rounded border border-[#3a414d] bg-[#1b2027] p-2.5 text-[11px] text-[#9fb0c4]" data-testid="st-disclosure">
          Disclosure: OBS has one stream output. Stream 2 needs a free plugin such as Multi-RTMP (GPL v2, https://github.com/sorayuki/obs-multi-rtmp/releases). It is not bundled and Remix cannot send Stream 2 to it yet, so Stream 2 is only saved here. Keys are encrypted by your operating system and are never put in logs or the project. OBS itself keeps the active key in its own profile file, which Remix cannot protect. Not tested on real OBS or Windows. Do not share screenshots with the key shown.
        </div>
      </div></div>}
  </>);
}
