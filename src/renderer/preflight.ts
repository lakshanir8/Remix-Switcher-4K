import { useStore, obsCall } from './store';
import { audioName, OVERLAYS } from './obs/setup';
import { obsNeedsPassword } from './store';

export type Level = 'ok' | 'warn' | 'block';
export type Check = { level: Level; label: string; note?: string };
export const COL: Record<Level, string> = { ok: '#3be34b', warn: '#f2ba36', block: '#e53935' };
export const MARK: Record<Level, string> = { ok: 'OK', warn: 'CHECK', block: 'BLOCK' };
const SCENES = ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer'];

export async function preflight(): Promise<Check[]> {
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

