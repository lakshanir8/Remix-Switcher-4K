import { useState } from 'react';
import { STREAM_PRESETS, REC_FORMATS, DEFAULTS, loadChoice, saveChoice, applyOutput } from '../obs/presets';

// Topbar button: pick the streaming preset and the recording format. Shows short info and the source for each.
export function OutputPresets({ btn }: { btn: string }) {
  const [open, setOpen] = useState(false); const [c, setC] = useState(loadChoice()); const [msgs, setMsgs] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  const sp = STREAM_PRESETS.find(p => p.id === c.stream)!; const rf = REC_FORMATS.find(f => f.id === c.rec)!;
  const apply = async () => { setBusy(true); saveChoice(c); setMsgs(await applyOutput(c)); setBusy(false); };
  const row = 'w-full text-left rounded border px-2 py-1.5 mb-1 text-[12px] ';
  return (<>
    <button className={btn} onClick={() => { setC(loadChoice()); setMsgs([]); setOpen(true); }} title="Choose the streaming preset and recording format" data-testid="out-btn">Output</button>
    {open && <div className="fixed inset-0 z-[300] flex items-start justify-center bg-black/55 pt-12" onClick={() => setOpen(false)} role="dialog" aria-label="Output settings">
      <div className="w-[760px] max-w-[95vw] max-h-[88vh] overflow-auto rounded-md border border-[#0d1014] bg-[#222831] p-4 text-[#e6ebf2] shadow-2xl" onClick={e => e.stopPropagation()} data-testid="out-popup">
        <div className="mb-1 flex items-center"><div className="flex-1 text-[15px] font-bold">Output: streaming and recording</div><button className="px-2 text-[#9fb0c4]" onClick={() => setOpen(false)} aria-label="Close">x</button></div>
        <div className="mb-3 text-[12px] text-[#9fb0c4]">Streaming is always H.264 video with AAC audio. Pick the bitrate preset for where you stream. Recording: pick the file type.</div>
        <div className="grid grid-cols-2 gap-4">
          <div><div className="mb-1 font-bold text-[13px]">Streaming preset</div>
            {STREAM_PRESETS.map(p => <button key={p.id} className={row + (c.stream === p.id ? 'border-[#2f8f83] bg-[#1d2a2b]' : 'border-[#0d1014] bg-[#1b2027]')} onClick={() => setC(x => ({ ...x, stream: p.id }))} data-testid={'sp-' + p.id}><b>{p.label}</b>{p.id === DEFAULTS.stream && <span className="ml-2 text-[#e6c53a]">default</span>}<div className="text-[#9fb0c4]">{p.vbitrate} kbps video, {p.abitrate} kbps audio</div></button>)}
            <div className="mt-2 rounded bg-[#1b2027] p-2 text-[11px] text-[#cfd8e3]" data-testid="sp-info">{sp.info}<div className="text-[#7d8998]">Source: {sp.src}</div></div></div>
          <div><div className="mb-1 font-bold text-[13px]">Recording format</div>
            {REC_FORMATS.map(f => <button key={f.id} className={row + (c.rec === f.id ? 'border-[#2f8f83] bg-[#1d2a2b]' : 'border-[#0d1014] bg-[#1b2027]')} onClick={() => setC(x => ({ ...x, rec: f.id }))} data-testid={'rf-' + f.id}><b>{f.label}</b>{f.id === DEFAULTS.rec && <span className="ml-2 text-[#e6c53a]">default</span>}<div className="text-[#9fb0c4]">{f.crash}. Editors: {f.edit}.</div></button>)}
            <div className="mt-2 rounded bg-[#1b2027] p-2 text-[11px] text-[#cfd8e3]" data-testid="rf-info">{rf.info}{rf.minObs && <div className="text-[#7d8998]">Needs OBS {rf.minObs} or newer.</div>}<div className="text-[#7d8998]">Source: https://obsproject.com/kb/audio-video-formats-guide/</div></div></div>
        </div>
        <div className="mt-3 rounded border border-[#3a414d] bg-[#1b2027] p-2 text-[11px] text-[#9fb0c4]" data-testid="out-disclosure">Disclosure: these are starting points from public guides, not a promise your upload or PC can carry them. Defaults are our own pick. Not tested with real streaming platforms or editors. Keyframe interval and rate control are left to OBS Simple mode. Run a test stream first.</div>
        {msgs.map((m, i) => <div key={i} className="mt-1 text-[12px] text-[#9fb0c4]">{m}</div>)}
        <div className="mt-3 flex justify-end gap-2"><button className="px-3 py-1 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" onClick={() => setC({ ...DEFAULTS })}>Reset to defaults</button><button className="px-3 py-1 bg-[#2f8f83] text-white" onClick={apply} disabled={busy}>Apply to OBS</button><button className="px-3 py-1 bg-[#2b323c] border border-[#0d1014] hover:bg-[#363f4b]" onClick={() => setOpen(false)}>Close</button></div>
      </div></div>}
  </>);
}
