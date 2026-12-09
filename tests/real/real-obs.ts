// Runs against a REAL OBS (obs-websocket v5). Usage: tsx tests/real/real-obs.ts [ws://127.0.0.1:4455] [password]
import { spawn } from 'child_process';
import { ObsClient } from '../../src/renderer/obs/client';
import { setupObs, audioName } from '../../src/renderer/obs/setup';
const url = process.argv[2] || 'ws://127.0.0.1:4455'; const pw = process.argv[3];
const ev: string[] = []; let open = false;
const c = new ObsClient(url, (t) => { ev.push(t); }, o => { open = o; }, pw);
c.connect();
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const rows: [string, string, string][] = [];
const T = async (name: string, type: string, data: object = {}, expectFail = false) => {
  try { const r = await c.request(type, data); rows.push([expectFail ? 'UNEXPECTED-OK' : 'PASS', name, JSON.stringify(r).slice(0, 90)]); return r; }
  catch (e) { rows.push([expectFail ? 'EXPECTED-FAIL' : 'FAIL', name, String(e).slice(0, 110)]); }
};
(async () => {
  for (let i = 0; i < 30 && !open; i++) await sleep(300);
  if (!open) { console.log('FAIL not connected'); process.exit(1); }
  await T('GetVersion', 'GetVersion');
  await T('GetStudioModeEnabled', 'GetStudioModeEnabled');
  const su = await setupObs(c); rows.push(['PASS', 'setupObs', `added ${su.added.length}, skipped ${su.skipped.length} ${su.skipped.join(';').slice(0, 80)}`]);
  const su2 = await setupObs(c); rows.push([su2.added.length === 0 ? 'PASS' : 'FAIL', 'setupObs is idempotent (2nd run adds 0)', String(su2.added.length)]);
  await sleep(300);
  const sl = await T('GetSceneList', 'GetSceneList');
  await T('GetSceneTransitionList', 'GetSceneTransitionList');
  await T('SetCurrentProgramScene Input 2', 'SetCurrentProgramScene', { sceneName: 'Input 2' }); await sleep(800);
  await T('SetCurrentPreviewScene Input 3', 'SetCurrentPreviewScene', { sceneName: 'Input 3' }); await sleep(300);
  await T('SetCurrentSceneTransition Fade', 'SetCurrentSceneTransition', { transitionName: 'Fade' });
  await T('SetCurrentSceneTransitionDuration', 'SetCurrentSceneTransitionDuration', { transitionDuration: 300 });
  await T('TriggerStudioModeTransition', 'TriggerStudioModeTransition'); await sleep(1200);
  const g: any = await T('GetSceneList after mix', 'GetSceneList'); rows.push([g?.currentProgramSceneName === 'Input 3' && g?.currentPreviewSceneName === 'Input 2' ? 'PASS' : 'FAIL', 'mix: Input 3 on program, Input 2 on preview', `${g?.currentProgramSceneName}/${g?.currentPreviewSceneName}`]);
  for (const t of ['Cut', 'Swipe', 'Slide', 'Stinger', 'Luma Wipe', 'Fade to Color']) await T('SetCurrentSceneTransition ' + t, 'SetCurrentSceneTransition', { transitionName: t }, false);
  await T('SetVideoSettings', 'SetVideoSettings', { baseWidth: 1920, baseHeight: 1080, outputWidth: 1920, outputHeight: 1080 });
  await T('GetSourceScreenshot', 'GetSourceScreenshot', { sourceName: 'Input 1', imageFormat: 'jpg', imageWidth: 320, imageCompressionQuality: 70 });
  for (const n of ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer']) {
    if (su.audioKind || n.startsWith('Media')) { await T(`SetInputMute ${audioName(n)}`, 'SetInputMute', { inputName: audioName(n), inputMuted: true }); await T(`SetInputVolume ${audioName(n)} +6dB`, 'SetInputVolume', { inputName: audioName(n), inputVolumeDb: 6 }); const gv: any = await T(`GetInputVolume ${audioName(n)}`, 'GetInputVolume', { inputName: audioName(n) }); rows.push([gv?.inputVolumeDb === 6 ? 'PASS' : 'FAIL', 'gain readback', String(gv?.inputVolumeDb)]); }
  }
  await T('SetCurrentProgramScene Black (FTB)', 'SetCurrentProgramScene', { sceneName: 'Black' }); await sleep(600); await T('back to Input 1', 'SetCurrentProgramScene', { sceneName: 'Input 1' }); await sleep(600);
  for (const o of ['Logo', 'Score', 'Ticker', 'Lower third']) { const id: any = await T('GetSceneItemId ' + o, 'GetSceneItemId', { sceneName: 'Input 1', sourceName: o }); if (id) { await T('SetSceneItemEnabled on ' + o, 'SetSceneItemEnabled', { sceneName: 'Input 1', sceneItemId: id.sceneItemId, sceneItemEnabled: true }); } }
  await T('GetInputKindList', 'GetInputKindList'); await T('GetStats', 'GetStats');
  await T('GetRecordStatus', 'GetRecordStatus'); await T('GetStreamStatus', 'GetStreamStatus');
  await T('StartRecord', 'StartRecord'); await sleep(2500);
  await T('PauseRecord', 'PauseRecord'); await sleep(1200); await T('ResumeRecord', 'ResumeRecord'); await sleep(800);
  const sr = await T('StopRecord', 'StopRecord'); await sleep(1000);
  // Streaming: only to a local loopback RTMP sink (ffmpeg listens), never to the internet.
  const sink = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-listen', '1', '-i', 'rtmp://127.0.0.1:1935/live/test', '-t', '5', '-c', 'copy', '/tmp/stream-out.flv']); await sleep(1000);
  await T('SetStreamServiceSettings (custom RTMP, loopback)', 'SetStreamServiceSettings', { streamServiceType: 'rtmp_custom', streamServiceSettings: { server: 'rtmp://127.0.0.1:1935/live', key: 'test', use_auth: false } });
  await T('StartStream', 'StartStream'); await sleep(2500);
  const st: any = await T('GetStreamStatus while live', 'GetStreamStatus'); rows.push([st?.outputActive && st?.outputBytes > 0 ? 'PASS' : 'FAIL', 'stream active with bytes sent', `${st?.outputActive}/${st?.outputBytes}`]);
  await T('StopStream', 'StopStream'); await sleep(1500); sink.kill();
  console.log('EVENTS', [...new Set(ev)].join(','));
  for (const r of rows) console.log(r.join(' | '));
  console.log('RECORD_PATH', (sr as any)?.outputPath);
  c.close(); process.exit(0);
})();
