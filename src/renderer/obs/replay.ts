import { obsCall } from '../store';
// Instant replay with OBS's own Replay Buffer (no plugin). Flow: Start buffer -> Save last N seconds -> play the saved file from the "Replay" scene.
// Slow motion = the media source's speed_percent (built in to OBS). Audio pitch also changes at other speeds (not tested).
export const REPLAY_SCENE = 'Replay'; export const REPLAY_INPUT = 'Replay Clip';
export const LENGTHS = [10, 20, 30] as const; // seconds; OBS buffer length, set while the buffer is stopped
export const SPEEDS = [100, 50, 25] as const; // percent; 100 = normal
const sp = (name: string, value: string) => obsCall('SetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: name, parameterValue: value });
export async function bufferStatus(): Promise<boolean | undefined> { const r = await obsCall('GetReplayBufferStatus'); return r.ok ? !!r.data.outputActive : undefined; }
export async function startBuffer(secs: number): Promise<string> {
  const a = await sp('RecRB', 'true'); const b = await sp('RecRBTime', String(secs));
  const r = await obsCall('StartReplayBuffer');
  return r.ok ? `Replay buffer on, keeps the last ${secs} s.` + (a.ok && b.ok ? '' : ' (OBS refused to set the length; it uses its own saved length.)') : 'OBS refused: ' + r.err + ' (replay buffer may need to be enabled in OBS Settings > Output).';
}
export async function stopBuffer(): Promise<string> { const r = await obsCall('StopReplayBuffer'); return r.ok ? 'Replay buffer off.' : 'OBS refused: ' + r.err; }
// Save the last seconds and return the file path.
export async function saveClip(): Promise<{ ok: boolean; msg: string; path?: string }> {
  const s = await obsCall('SaveReplayBuffer'); if (!s.ok) return { ok: false, msg: 'Save failed: ' + s.err + ' (is the buffer on?)' };
  for (let i = 0; i < 10; i++) { await new Promise(r => setTimeout(r, 300)); const g = await obsCall('GetLastReplayBufferReplay'); if (g.ok && g.data.savedReplayPath) return { ok: true, msg: 'Saved.', path: g.data.savedReplayPath }; }
  return { ok: false, msg: 'Saved, but OBS gave no file path yet. Try Play again.' };
}
// Make sure scene "Replay" with media source "Replay Clip" exists, point it at the file at the chosen speed, restart it, and put the scene on Preview.
export async function playClip(path: string, speed: number): Promise<string> {
  const settings = { local_file: path, is_local_file: true, speed_percent: speed, looping: false, restart_on_activate: true, close_when_inactive: false };
  await obsCall('CreateScene', { sceneName: REPLAY_SCENE }); // error when it already exists is fine
  const have = await obsCall('GetInputSettings', { inputName: REPLAY_INPUT });
  const w = have.ok ? await obsCall('SetInputSettings', { inputName: REPLAY_INPUT, inputSettings: settings, overlay: true })
    : await obsCall('CreateInput', { sceneName: REPLAY_SCENE, inputName: REPLAY_INPUT, inputKind: 'ffmpeg_source', inputSettings: settings, sceneItemEnabled: true });
  if (!w.ok) return 'OBS refused the clip: ' + w.err;
  await obsCall('TriggerMediaInputAction', { inputName: REPLAY_INPUT, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART' });
  const p = await obsCall('SetCurrentPreviewScene', { sceneName: REPLAY_SCENE });
  return p.ok ? `Replay on Preview at ${speed}%. Press CUT or AUTO to air it.` : 'Clip ready but OBS would not set Preview: ' + p.err;
}
