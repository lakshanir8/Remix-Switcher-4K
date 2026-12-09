import { useStore, obsCall } from './store';
import { audioName, OVERLAYS } from './obs/setup';
import { obsNeedsPassword, runSetup } from './store';

export type Level = 'ok' | 'warn' | 'block';
export type Check = { level: Level; label: string; note?: string; fix?: 'setup' | 'recq' | 'restart'; help?: string };
export const COL: Record<Level, string> = { ok: '#3be34b', warn: '#f2ba36', block: '#e53935' };
export const MARK: Record<Level, string> = { ok: 'OK', warn: 'CHECK', block: 'BLOCK' };
const SCENES = ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer'];

export async function preflight(): Promise<Check[]> { try { return (await rawPreflight()).map(annotate); } catch (e) { console.error('[remix] preflight crashed', e); return [{ level: 'block', label: 'Pre-Flight could not finish', note: 'OBS gave an answer Remix could not read. Technical detail is in the log.', help: 'Press Try again. If it repeats, restart OBS.' }]; } }

// Repairs only touch app/OBS setup (scenes, sources, OBS profile settings, the OBS process). Never project files, recordings or exports.
const FIXES: [RegExp, Pick<Check, 'fix' | 'help'>][] = [
  [/^Studio Mode|^Scenes for|^Audio inputs|^Overlay sources/, { fix: 'setup', help: 'One-click fix adds the missing scenes, inputs and overlays in OBS. Nothing is deleted.' }],
  [/^Pause recording/, { fix: 'recq', help: 'One-click fix sets the OBS record quality to Small so pause works. Your existing recordings are not touched.' }],
  [/WebSocket reachable/, { fix: 'restart', help: 'Steps: 1) press Restart OBS. 2) If it still fails, close other OBS windows and try again. 3) If you use your own OBS: Tools > WebSocket Server Settings > Enable, then type its password in Pre-Flight.' }],
  [/^All 7 transitions/, { help: 'Swipe, Slide, Stinger, Luma Wipe and Fade to Color come from the Remix scene collection. Steps: in OBS pick Scene Collection > Remix, or import assets/obs/Remix.template.json. Cut and Fade still work without it.' }],
  [/^Free disk space/, { help: 'Free some disk space or change the OBS record folder before recording.' }],
  [/^Stream destination/, { help: 'Add your stream key in OBS > Settings > Stream. Remix never stores it.' }],
  [/^Camera/, { help: 'Connect a camera or capture card, then add it to the Input scenes in OBS. Placeholder colour sources are used until then.' }],
  [/^OBS version/, { help: 'Update OBS to 28 or newer (the Remix installer bundles a current one).' }],
];
const annotate = (c: Check): Check => { if (c.level === 'ok') return c; const m = FIXES.find(([r]) => r.test(c.label)); return m ? { ...c, ...m[1] } : c; };

export async function repair(id: 'setup' | 'recq' | 'restart'): Promise<string> {
  try {
    if (id === 'setup') { const r = await runSetup(); return `Added ${r.added.length} item(s)`; }
    if (id === 'recq') { const r = await obsCall('SetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: 'RecQuality', parameterValue: 'Small' }); return r.ok ? 'Record quality set to Small' : 'OBS refused: ' + r.err; }
    const b = (window as any).remixObs; if (!b?.restart) return 'Restart is only available in the Remix app'; const i = await b.restart(); return i.note || i.state;
  } catch (e) { return 'Repair failed: ' + e; }
}

async function rawPreflight(): Promise<Check[]> {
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
  const enc = await obsCall('GetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: 'StreamEncoder' });
  const ev = enc.ok ? String(enc.data.parameterValue || enc.data.defaultParameterValue || '') : '';
  out.push({ level: ev && !(localStorage.getItem('remix-enc') && localStorage.getItem('remix-enc') !== 'auto' && localStorage.getItem('remix-enc') !== ev) ? 'ok' : 'warn', label: 'Video encoder set in OBS', note: (ev || 'not readable') + (ev && localStorage.getItem('remix-enc') && localStorage.getItem('remix-enc') !== 'auto' && localStorage.getItem('remix-enc') !== ev ? ' (differs from your launcher choice: ' + localStorage.getItem('remix-enc') + ')' : '') + '. Read from the OBS setting only. Remix cannot prove a hardware encoder works until a real test record runs (Test my computer).' });
  const rs0 = await obsCall('GetRecordStatus'); const ss0 = await obsCall('GetStreamStatus');
  out.push(rs0.ok && ss0.ok ? { level: 'ok', label: 'Outputs answer (record and stream)', note: (rs0.data.outputActive ? 'recording now' : 'idle') + ' / ' + (ss0.data.outputActive ? 'streaming now' : 'idle') } : { level: 'warn', label: 'Outputs answer (record and stream)', note: 'OBS did not answer the status request.' });
  if (typeof localStorage !== 'undefined' && localStorage.getItem('remix-format') === 'both') {
    const pv = await obsCall('CallVendorRequest', { vendorName: 'aitum-vertical-canvas', requestType: 'version', requestData: {} });
    out.push(pv.ok ? { level: 'ok', label: 'Vertical canvas plugin answers', note: 'Aitum Vertical ' + JSON.stringify(pv.data?.responseData?.version ?? 'ok') } : { level: 'block', label: 'Vertical canvas plugin answers', note: 'Format is Both but the plugin did not answer. Install Aitum Vertical or pick 16:9 only.', help: 'Pick 16:9 only in the launcher, or install the Aitum Vertical plugin for your OBS version.' });
  }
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

