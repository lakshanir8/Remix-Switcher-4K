import { useEffect, useRef, useState } from 'react';
import { obsCall } from '../store';
// FX SEQUENCER tab. A step = a source/scene + seconds + a transition. Remix runs the timeline itself (OBS has no sequence timer),
// so timing is approximate and the app must stay open. REC uses OBS record. Music = an audio input already in OBS, with volume fades.
type Step = { scene: string; secs: number; trans: string };
const FADE = 2000;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
export function FxSequencer({ scenes, trans, transList, prog, prev, setTrans, preview, mix }: { scenes: string[]; trans: string; transList: [string, string][]; prog: string; prev: string; setTrans: (t: string) => void; preview: (s: string) => void; mix: () => void }) {
  const [steps, setSteps] = useState<Step[]>(() => { try { return JSON.parse(localStorage.getItem('remix-fxseq') || '[]'); } catch { return []; } });
  const [sel, setSel] = useState(0); const [loop, setLoop] = useState(false); const [rec, setRec] = useState(false); const [audio, setAudio] = useState(''); const [inputs, setInputs] = useState<string[]>([]);
  const [run, setRun] = useState(-1); const [msg, setMsg] = useState(''); const stop = useRef(false); const running = useRef(false); const file = useRef<HTMLInputElement>(null);
  useEffect(() => { localStorage.setItem('remix-fxseq', JSON.stringify(steps)); }, [steps]);
  useEffect(() => { obsCall('GetInputList').then(r => r.ok && setInputs(r.data.inputs.map((i: any) => i.inputName))); }, []);
  const upd = (k: number, p: Partial<Step>) => setSteps(s => s.map((x, i) => i === k ? { ...x, ...p } : x));
  const vol = async (name: string, from: number, to: number, ms: number) => { const n = 10; for (let i = 1; i <= n; i++) { await obsCall('SetInputVolume', { inputName: name, inputVolumeMul: from + (to - from) * i / n }); await sleep(ms / n); } };
  const play = async () => {
    if (running.current || !steps.length) return; running.current = true; stop.current = false; setMsg('Playing...');
    let started = false;
    try {
      if (rec) { const r = await obsCall('StartRecord'); started = r.ok; if (!r.ok) setMsg('OBS would not start the recording: ' + r.err + '. Playing without it.'); }
      if (audio) { await obsCall('SetInputVolume', { inputName: audio, inputVolumeMul: 0 }); await obsCall('SetInputMute', { inputName: audio, inputMuted: false }); void vol(audio, 0, 1, FADE); }
      do {
        for (let i = 0; i < steps.length && !stop.current; i++) {
          const st = steps[i]; setRun(i); setTrans(st.trans); preview(st.scene); await sleep(250); if (stop.current) break; mix();
          const end = Date.now() + st.secs * 1000; while (Date.now() < end && !stop.current) await sleep(100);
        }
      } while (loop && !stop.current);
      if (audio) await vol(audio, 1, 0, FADE);
    } finally { if (started) await obsCall('StopRecord'); running.current = false; setRun(-1); setMsg(stop.current ? 'Stopped.' : 'Done.'); }
  };
  const b = 'border border-[#0d1014] bg-[#2b323c] hover:bg-[#363f4b] text-[11px] px-2 h-[24px] whitespace-nowrap'; const f = 'border border-[#0d1014] bg-[#12161b] text-[11px] h-[22px] px-1';
  return (<div className="h-full flex flex-col gap-1" data-testid="fxseq">
    <div className="flex items-center gap-1 flex-wrap">
      <button className={b} onClick={() => { if (!running.current) { setSteps([]); setSel(0); } }} data-testid="fx-new">New</button>
      <button className={b} onClick={() => file.current?.click()}>Open</button><input ref={file} type="file" accept=".json" className="hidden" onChange={async e => { const t = await e.target.files?.[0]?.text(); try { const j = JSON.parse(t || ''); if (Array.isArray(j.steps)) { setSteps(j.steps.filter((s: any) => typeof s.scene === 'string').map((s: any) => ({ scene: s.scene, secs: Math.max(1, +s.secs || 5), trans: String(s.trans || 'Fade') }))); setLoop(!!j.loop); setMsg('Opened.'); } else setMsg('Not a sequence file.'); } catch { setMsg('Could not read that file.'); } e.target.value = ''; }} />
      <button className={b} onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, loop, steps }, null, 1)], { type: 'application/json' })); a.download = 'remix-sequence.json'; a.click(); }}>Save</button>
      <button className={b} onClick={() => { setSteps(s => [...s, { scene: prev || scenes[0], secs: 5, trans }]); setSel(steps.length); }} data-testid="fx-add" title="Add a step with the current Preview source">Add</button>
      <button className={b} onClick={() => { if (!running.current && steps[sel]) { setSteps(s => s.filter((_, i) => i !== sel)); setSel(Math.max(0, sel - 1)); } }} data-testid="fx-remove">Remove</button>
      <button className={b + ' !bg-[#2f8f83]'} onClick={play} disabled={run >= 0} data-testid="fx-play">Play</button>
      <button className={b} onClick={() => { stop.current = true; }} data-testid="fx-stop">Stop</button>
      <button className={b + (loop ? ' !bg-[#3aa7c9]' : '')} onClick={() => setLoop(!loop)} data-testid="fx-loop">Loop</button>
      <button className={b + (rec ? ' !bg-[#c0392b]' : '')} onClick={() => setRec(!rec)} data-testid="fx-rec" title="Record the run with OBS">REC</button>
      <select className={f} value={audio} onChange={e => setAudio(e.target.value)} title="Audio input in OBS to fade in at start and out at end" data-testid="fx-audio"><option value="">Audio: none</option>{inputs.map(i => <option key={i}>{i}</option>)}</select>
    </div>
    <div className="flex-1 min-h-0 overflow-auto bg-[#12151a] border border-[#0d1014] text-[12px]" data-testid="fx-steps">
      {steps.length ? steps.map((s, i) => <div key={i} onClick={() => setSel(i)} className={'flex items-center gap-1 px-1 py-0.5 cursor-pointer ' + (run === i ? 'bg-[#2f6f3f]' : sel === i ? 'bg-[#26405a]' : '')} data-testid="fx-step">
        <span className="w-5 text-[#8c97a8]">{i + 1}</span>
        <select className={f} value={s.scene} onChange={e => upd(i, { scene: e.target.value })}>{scenes.map(n => <option key={n}>{n}</option>)}</select>
        <select className={f} value={s.trans} onChange={e => upd(i, { trans: e.target.value })}>{transList.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <input type="number" min={1} max={3600} className={f + ' w-14'} value={s.secs} onChange={e => upd(i, { secs: Math.max(1, +e.target.value || 1) })} /><span className="text-[#8c97a8]">s</span></div>) : <div className="p-2 text-[#8c97a8]">No steps. Put a source on Preview and press Add.</div>}
    </div>
    <div className="shrink-0 text-[10px] text-[#8c97a8] truncate" data-testid="fx-msg" title="Timing is approximate: Remix times the steps, OBS has no sequence timer. Keep this app open. If it closes mid-run, OBS keeps recording. Music: add the audio file in OBS first (it must be heard in the mix). Not tested on real OBS or Windows.">{msg || 'Timing is approximate and the app must stay open. Not tested on real OBS or Windows.'}</div>
  </div>);
}
