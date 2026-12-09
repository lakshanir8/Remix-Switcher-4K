import { useEffect, useState } from 'react';
import { startBlackbox, bbDump, bbCounts, bbRecent, bbEvent } from '../blackbox';
import { useStore, obsCall, INPUTS, MEDIA, runSetup, setObsPassword, obsNeedsPassword } from '../store';
import { audioName, OVERLAYS } from '../obs/setup';

// Topbar tools: OBS link status, REC and ON AIR timers, Fullscreen, Pre-Flight check, Scripts.
// Ideas (not code) from other open broadcast switchers: pre-flight list, scriptable sequences with Sleep.

type Level = 'ok' | 'warn' | 'block';
type Check = { level: Level; label: string; note?: string };
const COL: Record<Level, string> = { ok: '#3be34b', warn: '#f2ba36', block: '#e53935' };
const MARK: Record<Level, string> = { ok: 'OK', warn: 'CHECK', block: 'BLOCK' };
const SCENES = [...INPUTS, ...MEDIA] as string[];

async function preflight(): Promise<Check[]> {
  const out: Check[] = [];
  const ver = await obsCall('GetVersion');
  if (!ver.ok) return [{ level: 'block', label: 'OBS WebSocket reachable', note: obsNeedsPassword() ? 'OBS wants a password. Type it below.' : (useStore.getState().obsNote || 'Open OBS, Tools > WebSocket Server Settings > Enable, port 4455.') }];
  const major = parseInt(String(ver.data.obsVersion), 10);
  out.push({ level: major >= 28 ? 'ok' : 'block', label: 'OBS version (needs 28+)', note: 'OBS ' + ver.data.obsVersion + ', websocket ' + ver.data.obsWebSocketVersion });
  const sm = await obsCall('GetStudioModeEnabled');
  out.push(sm.ok && sm.data.studioModeEnabled ? { level: 'ok', label: 'Studio Mode on' } : { level: 'block', label: 'Studio Mode on', note: 'Needed for preview and program. Press "Fix OBS setup".' });
  const sl = await obsCall('GetSceneList'); const names: string[] = sl.ok ? sl.data.scenes.map((s: any) => s.sceneName) : [];
  const miss = [...SCENES, 'Black'].filter(n => !names.includes(n));
  out.push(miss.length ? { level: 'block', label: 'Scenes for all 6 sources + Black', note: 'Missing: ' + miss.join(', ') + '. Press "Fix OBS setup".' } : { level: 'ok', label: 'Scenes for all 6 sources + Black' });
  const il = await obsCall('GetInputList'); const ins: string[] = il.ok ? il.data.inputs.map((i: any) => i.inputName) : [];
  const missA = SCENES.map(audioName).filter(n => !ins.includes(n));
  out.push(missA.length ? { level: 'warn', label: 'Audio inputs (mute, gain, AUTO)', note: 'Missing: ' + missA.join(', ') + '. Press "Fix OBS setup".' } : { level: 'ok', label: 'Audio inputs (mute, gain, AUTO)' });
  const missO = OVERLAYS.filter(n => !ins.includes(n));
  out.push(missO.length ? { level: 'warn', label: 'Overlay sources', note: 'Missing: ' + missO.join(', ') } : { level: 'ok', label: 'Overlay sources (Logo, Score, Ticker, Lower third)' });
  const tr = await obsCall('GetSceneTransitionList'); const tn: string[] = tr.ok ? tr.data.transitions.map((t: any) => t.transitionName) : [];
  const needT = TRANSITIONS.filter(n => !tn.includes(n));
  out.push(needT.length ? { level: 'warn', label: 'All 7 transitions', note: 'Missing in OBS: ' + needT.join(', ') + '. The Remix scene collection has them; Swipe, Slide, Stinger, Luma Wipe and Fade to Color cannot be added over WebSocket.' } : { level: 'ok', label: 'All 7 transitions' });
  const kinds = await obsCall('GetInputKindList'); const kl: string[] = kinds.ok ? kinds.data.inputKinds : [];
  out.push(kl.some(k => /input_capture$/.test(k)) ? { level: 'ok', label: 'Audio capture available in OBS' } : { level: 'warn', label: 'Audio capture available in OBS', note: 'No microphone/line-in source kind found.' });
  out.push(kl.some(k => /v4l2|dshow|av_capture|decklink|ndi/i.test(k)) ? { level: 'ok', label: 'Camera / capture sources available', note: kl.filter(k => /v4l2|dshow|av_capture|decklink|ndi/i.test(k)).join(', ') } : { level: 'warn', label: 'Camera / capture sources available', note: 'No camera source kind in this OBS.' });
  const st = await obsCall('GetStats');
  if (st.ok) { const gb = st.data.availableDiskSpace / 1024; out.push({ level: gb < 2 ? 'block' : gb < 10 ? 'warn' : 'ok', label: 'Free disk space', note: gb.toFixed(1) + ' GB' }); out.push({ level: st.data.cpuUsage > 85 ? 'warn' : 'ok', label: 'CPU load', note: Math.round(st.data.cpuUsage) + '%, ' + Math.round(st.data.activeFps) + ' fps' }); }
  const rf = await obsCall('GetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: 'RecFormat2' });
  const rq = await obsCall('GetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: 'RecQuality' });
  out.push({ level: 'ok', label: 'Record format', note: (rf.ok ? rf.data.parameterValue || rf.data.defaultParameterValue : '?') + ' (H.264 + AAC)' });
  out.push(rq.ok && (rq.data.parameterValue || rq.data.defaultParameterValue) === 'Stream' ? { level: 'warn', label: 'Pause recording', note: 'Record quality is "Same as stream", so OBS cannot pause. Use another quality.' } : { level: 'ok', label: 'Pause recording supported' });
  const rd = await obsCall('GetRecordDirectory'); out.push({ level: rd.ok ? 'ok' : 'warn', label: 'Record folder', note: rd.ok ? rd.data.recordDirectory : 'unknown' });
  const sv = await obsCall('GetStreamServiceSettings'); const key = sv.ok ? sv.data.streamServiceSettings?.key : '';
  out.push(key ? { level: 'ok', label: 'Stream destination set', note: String((sv as any).data?.streamServiceSettings?.server || (sv as any).data?.streamServiceType) } : { level: 'warn', label: 'Stream destination set', note: 'No stream key in OBS yet. Add it in OBS > Settings > Stream before going live.' });
  const rs = await obsCall('GetRecordStatus'); out.push({ level: 'ok', label: 'Recording', note: rs.ok && rs.data.outputActive ? 'Already recording' : 'Idle, ready' });
  const ss = await obsCall('GetStreamStatus'); out.push({ level: ss.ok && ss.data.outputActive ? 'warn' : 'ok', label: 'Streaming', note: ss.ok && ss.data.outputActive ? 'Already live' : 'Idle, ready' });
  out.push({ level: 'warn', label: 'Not checked here', note: 'Camera signals and network speed.' });
  return out;
}
const TRANSITIONS = ['Cut', 'Fade', 'Swipe', 'Slide', 'Stinger', 'Luma Wipe', 'Fade to Color'];

const sceneOf = (a: string) => { const n = parseInt(a, 10); return n >= 1 && n <= 6 ? SCENES[n - 1] : SCENES.find(s => s.toLowerCase() === a.toLowerCase()); };
export const SCRIPT_HELP = 'Preview 2 | Program 3 | Cut | Auto | Transition Fade | Speed 800 | Overlay Logo | Record start | Record stop | Sleep 1500';
async function runScript(text: string, log: (l: string) => void, stop: () => boolean) {
  const s = useStore.getState();
  for (const [i, raw] of text.split('\n').entries()) {
    if (stop()) { log('Stopped.'); return; }
    const line = raw.trim(); if (!line || line.startsWith('#')) continue;
    const [cmd, ...rest] = line.split(/\s+/); const arg = rest.join(' '); const c = cmd.toLowerCase();
    const bad = (m: string) => log(`Line ${i + 1}: ${m}`);
    if (c === 'sleep') { const ms = Math.min(60000, Math.max(0, +arg || 0)); log(`Sleep ${ms} ms`); await new Promise(r => setTimeout(r, ms)); }
    else if (c === 'preview' || c === 'program') { const sc = sceneOf(arg); if (!sc) { bad('unknown source ' + arg); return; } (c === 'preview' ? s.preview : s.program)(sc); log(`${cmd} ${sc}`); }
    else if (c === 'cut') { s.cut(); log('Cut'); }
    else if (c === 'auto' || c === 'mix') { s.mix(); log('Auto'); }
    else if (c === 'transition') { s.setTrans(arg); log('Transition ' + arg); }
    else if (c === 'speed') { s.setRate(+arg || 500); log('Speed ' + (+arg || 500)); }
    else if (c === 'overlay') { s.toggleOverlay(arg); log('Overlay ' + arg); }
    else if (c === 'record' && /^(start|stop)$/i.test(arg)) { if (useStore.getState().rec !== (arg.toLowerCase() === 'start')) s.toggleRec(); log('Record ' + arg); }
    else { bad(`not supported: ${line}`); return; }
    await new Promise(r => setTimeout(r, 120));
  }
  log('Done.');
}

type Project = { get: () => object; set: (o: unknown) => string };
const download = (name: string, text: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const stamp = () => new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);

export function TopTools({ project, recSeconds, streamSeconds, isRecording, isStreaming }: { project: Project; recSeconds: number; streamSeconds: number; isRecording: boolean; isStreaming: boolean }) {
  const online = useStore(s => s.online);
  const [modal, setModal] = useState<null | 'pre' | 'script' | 'project' | 'box'>(null);
  const [msg, setMsg] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { startBlackbox(); const i = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(i); }, []);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [pw, setPw] = useState('');
  // Background checks: every 60 s while OBS is connected. Only changes in BLOCK / CHECK items are logged (to the Blackbox).
  useEffect(() => {
    if (!online) return; let last = ''; let dead = false;
    const go = async () => { const c = await preflight(); if (dead) return; const bad = c.filter(x => x.level !== 'ok').map(x => MARK[x.level] + ' ' + x.label).join('; '); if (bad !== last) { bbEvent('Background check: ' + (bad || 'all OK')); last = bad; } };
    const t0 = setTimeout(go, 5000); const i = setInterval(go, 60000); return () => { dead = true; clearTimeout(t0); clearInterval(i); };
  }, [online]);
  const [script, setScript] = useState(() => localStorage.getItem('remix-script') || '# one command per line\nPreview 2\nSleep 800\nAuto\nSleep 2000\nProgram 1\n');
  const [lines, setLines] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const stopRef = { current: false } as { current: boolean };
  const [stopper] = useState(stopRef);
  const fmt = (t: number) => [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60].map(n => String(n).padStart(2, '0')).join(':');
  const pill = 'px-2 h-5 rounded-[3px] text-[10px] font-semibold flex items-center gap-1.5 border border-[#12151a]';
  const btn = 'px-2 h-5 rounded-[3px] text-[10px] font-semibold bg-[#3a414d] hover:bg-[#4a5260] text-[#e6e8ec] border border-[#12151a]';
  const fs = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
  const runPre = async () => { setModal('pre'); setChecks(null); setChecks(await preflight()); };
  const run = async () => { localStorage.setItem('remix-script', script); stopper.current = false; setLines([]); setRunning(true); await runScript(script, l => setLines(p => [...p, l]), () => stopper.current); setRunning(false); };
  return (
    <>
      <div className="flex items-center gap-1.5" data-topbar-tools>
        <span className={pill + ' bg-[#20252d] text-[#cfd6e0]'} title="Link to OBS"><i className="inline-block w-2 h-2 rounded-full" style={{ background: online ? '#3be34b' : '#e53935' }} />{online ? 'OBS connected' : 'OBS offline'}</span>
        <span className={pill + ' bg-[#20252d]'} style={{ color: isRecording ? '#ff6b6b' : '#8c97a8' }}>REC {fmt(recSeconds)}</span>
        <span className={pill + ' bg-[#20252d]'} style={{ color: isStreaming ? '#ff6b6b' : '#8c97a8' }}>ON AIR {fmt(streamSeconds)}</span>
        <button className={btn} onClick={runPre} title="Check OBS is ready before going live">Pre-Flight</button>
        <button className={btn} onClick={() => setModal('script')} title="Run a short list of commands">Scripts</button>
        <button className={btn} onClick={() => { setMsg(''); setModal('project'); }} title="Save or open a project file">Project</button>
        <button className={btn} onClick={() => { setMsg(''); setModal('box'); }} title="Incident blackbox: last 60 s of status">Blackbox</button>
        <button className={btn} onClick={fs} title="Fullscreen">Fullscreen</button>
      </div>
      {modal && (
        <div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center" onClick={() => !running && setModal(null)}>
          <div className="w-[34rem] max-w-[92vw] bg-[#242932] border border-[#12151a] rounded-[4px] p-4 text-[#dce3ec] text-[12px] shadow-2xl" onClick={e => e.stopPropagation()}>
            {modal === 'project' ? (<>
              <div className="font-bold text-[13px] mb-1">Project</div>
              <div className="text-[#8c97a8] text-[11px] mb-2">A project file keeps audio (level, mute, AUTO, gain), transition, speeds, master level and your Scripts text. It does not change OBS scenes.</div>
              <div className="flex flex-wrap gap-2">
                <button className={btn} onClick={() => { const t = JSON.stringify(project.get(), null, 2); localStorage.setItem('remix-project-last', t); download(`remix-project-${stamp()}.json`, t); bbEvent('Project saved'); setMsg('Saved. Also kept as "last saved" in this app.'); }}>Save to file</button>
                <label className={btn + ' cursor-pointer flex items-center'}>Open file...<input type="file" accept=".json,application/json" className="hidden" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { const err = project.set(JSON.parse(await f.text())); setMsg(err || 'Project loaded: ' + f.name); if (!err) bbEvent('Project loaded: ' + f.name); } catch { setMsg('That file is not valid JSON.'); } e.target.value = ''; }} /></label>
                <button className={btn} onClick={() => { const t = localStorage.getItem('remix-project-last'); if (!t) return setMsg('Nothing saved yet.'); const err = project.set(JSON.parse(t)); setMsg(err || 'Restored the last saved project.'); if (!err) bbEvent('Project restored'); }}>Restore last saved</button>
              </div>
              {msg && <div className="mt-3 text-[#f2ba36]" data-msg>{msg}</div>}
              <div className="flex justify-end mt-3"><button className={btn} onClick={() => setModal(null)}>Close</button></div>
            </>) : modal === 'box' ? (<>
              <div className="font-bold text-[13px] mb-1">Incident blackbox</div>
              <div className="text-[#8c97a8] text-[11px] mb-2">Keeps the last 60 seconds of status (OBS link, program, preview, record, stream, transition) and the last events. It is a status log, not a video or audio recording.</div>
              <div className="text-[11px] mb-1">{bbCounts().samples} samples, {bbCounts().events} events in memory. Latest events:</div>
              <div className="h-28 overflow-auto bg-[#1b1f26] border border-[#12151a] rounded-[3px] p-2 font-mono text-[11px] text-[#aeb7c4]">{bbRecent(12).map((l, i) => <div key={i}>{l}</div>)}</div>
              <div className="flex justify-end gap-2 mt-3">
                <button className={btn + ' !bg-[#f2ba36] !text-[#1a1e24]'} onClick={() => { bbEvent('Incident saved by operator'); download(`remix-incident-${stamp()}.json`, bbDump()); setMsg('Saved incident file.'); }}>Save incident</button>
                <button className={btn} onClick={() => setModal(null)}>Close</button>
              </div>
              {msg && <div className="mt-2 text-[#f2ba36]">{msg}</div>}
            </>) : modal === 'pre' ? (<>
              <div className="font-bold text-[13px] mb-2">Pre-Flight check</div>
              <div className="max-h-[52vh] overflow-auto">
              {!checks ? <div className="text-[#8c97a8]">Checking OBS...</div> : checks.map((c, i) => (
                <div key={i} className="flex gap-2 py-1 border-b border-[#343b47]">
                  <span className="w-12 font-bold" style={{ color: COL[c.level] }}>{MARK[c.level]}</span>
                  <span className="flex-1">{c.label}{c.note && <span className="block text-[#8c97a8] text-[11px]">{c.note}</span>}</span>
                </div>))}
              </div>
              <div className="flex items-center gap-2 mt-3">
                <input type="password" placeholder="OBS WebSocket password" value={pw} onChange={e => setPw(e.target.value)} className="flex-1 h-6 px-2 bg-[#1b1f26] border border-[#12151a] rounded-[3px] text-[11px] text-[#dce3ec]" />
                <button className={btn} onClick={() => { setObsPassword(pw); setMsg('Password saved, reconnecting...'); setTimeout(runPre, 2500); }}>Save password</button>
              </div>
              {msg && <div className="mt-1 text-[#f2ba36] text-[11px]">{msg}</div>}
              <div className="flex justify-end gap-2 mt-3"><button className={btn} onClick={async () => { setMsg('Setting up OBS...'); try { const r = await runSetup(); setMsg(`Done: added ${r.added.length}${r.skipped.length ? ', skipped ' + r.skipped.length : ''}.`); bbEvent('OBS setup: added ' + r.added.length); } catch (e) { setMsg('Setup failed: ' + e); } runPre(); }} disabled={!online}>Fix OBS setup</button><button className={btn} onClick={runPre}>Check again</button><button className={btn} onClick={() => setModal(null)}>Close</button></div>
            </>) : (<>
              <div className="font-bold text-[13px] mb-1">Scripts</div>
              <div className="text-[#8c97a8] text-[11px] mb-2">{SCRIPT_HELP}. Sources: 1 to 6 or the name. Lines starting with # are notes.</div>
              <textarea value={script} onChange={e => setScript(e.target.value)} spellCheck={false} className="w-full h-40 bg-[#1b1f26] border border-[#12151a] rounded-[3px] p-2 font-mono text-[11px] text-[#dce3ec]" />
              <div className="h-20 overflow-auto mt-2 bg-[#1b1f26] border border-[#12151a] rounded-[3px] p-2 font-mono text-[11px] text-[#aeb7c4]">{lines.map((l, i) => <div key={i}>{l}</div>)}</div>
              <div className="flex justify-end gap-2 mt-3">
                {running ? <button className={btn} onClick={() => { stopper.current = true; }}>Stop</button> : <button className={btn + ' !bg-[#f2ba36] !text-[#1a1e24]'} onClick={run} disabled={!online}>Run</button>}
                <button className={btn} onClick={() => !running && setModal(null)}>Close</button>
              </div>
              {!online && <div className="mt-2 text-[#e53935] text-[11px]">OBS is offline, so scripts cannot run.</div>}
            </>)}
          </div>
        </div>)}
    </>
  );
}
export default TopTools;
