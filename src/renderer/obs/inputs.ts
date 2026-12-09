import { obsCall } from '../store';
// Inputs 1 to 4: live thumbnails, refresh, and a stream (RTMP/SRT/HTTP) source. Everything goes through obs-websocket.
export const INPUTS = ['Input 1', 'Input 2', 'Input 3', 'Input 4'] as const;
export const streamName = (scene: string) => scene + ' Stream';
// Small frame of one scene. Undefined when OBS has no video for it.
export async function thumb(scene: string): Promise<string | undefined> {
  const r = await obsCall('GetSourceScreenshot', { sourceName: scene, imageFormat: 'jpg', imageWidth: 320, imageCompressionQuality: 50 });
  return r.ok ? r.data.imageData : undefined;
}
export type StreamInfo = { exists: boolean; url: string; enabled: boolean };
export async function readStream(scene: string): Promise<StreamInfo> {
  const n = streamName(scene);
  const il = await obsCall('GetSceneItemList', { sceneName: scene });
  const it = il.ok ? (il.data.sceneItems ?? []).find((i: any) => i.sourceName === n) : undefined;
  if (!it) return { exists: false, url: '', enabled: false };
  const s = await obsCall('GetInputSettings', { inputName: n });
  return { exists: true, url: s.ok ? String(s.data.inputSettings?.input ?? '') : '', enabled: it.sceneItemEnabled !== false };
}
// Create (or update) the stream source of an input. The source is added on top of the scene; nothing existing is removed.
export async function setStream(scene: string, url: string): Promise<{ ok: boolean; msg: string }> {
  const u = url.trim(); if (!/^(rtmps?|srt|rtsp|https?|udp|tcp):\/\//i.test(u)) return { ok: false, msg: 'Use an address like rtmp://host/app/name (also srt, rtsp, http, udp).' };
  const n = streamName(scene); const cur = await readStream(scene);
  const settings = { input: u, is_local_file: false, restart_on_activate: false, close_when_inactive: false, hw_decode: false, buffering_mb: 2 };
  if (cur.exists) { const r = await obsCall('SetInputSettings', { inputName: n, inputSettings: settings, overlay: true }); return r.ok ? { ok: true, msg: 'Updated ' + n + '.' } : { ok: false, msg: r.err }; }
  const r = await obsCall('CreateInput', { sceneName: scene, inputName: n, inputKind: 'ffmpeg_source', inputSettings: settings, sceneItemEnabled: true });
  return r.ok ? { ok: true, msg: 'Added ' + n + ' to ' + scene + '.' } : { ok: false, msg: r.err };
}
export async function removeStream(scene: string) { const r = await obsCall('RemoveInput', { inputName: streamName(scene) }); return r.ok ? { ok: true, msg: 'Removed ' + streamName(scene) + '.' } : { ok: false, msg: r.err }; }
const SKIP = /^(color_source|text_|wasapi|coreaudio|pulse|alsa|image_source|scene)/;
// Refresh by kind: browser reload, media restart, device off then on.
export async function refreshInput(scene: string): Promise<string> {
  const il = await obsCall('GetSceneItemList', { sceneName: scene }); if (!il.ok) return 'OBS did not answer: ' + il.err;
  const done: string[] = [];
  for (const it of il.data.sceneItems ?? []) {
    const k = String(it.inputKind ?? ''); if (!k || SKIP.test(k) || it.sceneItemEnabled === false) continue;
    if (k === 'browser_source') { await obsCall('PressInputPropertiesButton', { inputName: it.sourceName, propertyName: 'refreshnocache' }); done.push(it.sourceName + ' reloaded'); }
    else if (k === 'ffmpeg_source' || k === 'vlc_source') { await obsCall('TriggerMediaInputAction', { inputName: it.sourceName, mediaAction: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART' }); done.push(it.sourceName + ' restarted'); }
    else { await obsCall('SetSceneItemEnabled', { sceneName: scene, sceneItemId: it.sceneItemId, sceneItemEnabled: false }); await new Promise(r => setTimeout(r, 400)); await obsCall('SetSceneItemEnabled', { sceneName: scene, sceneItemId: it.sceneItemId, sceneItemEnabled: true }); done.push(it.sourceName + ' switched off and on'); }
  }
  return done.length ? done.join(', ') + '.' : 'Nothing to refresh here (only placeholder colour sources).';
}

// Web page as a source (OBS browser source) on top of an Input scene. "Interact" opens OBS's own click/type window for the page.
export const webName = (scene: string) => scene + ' Web';
export async function readWeb(scene: string): Promise<{ exists: boolean; url: string }> {
  const il = await obsCall('GetSceneItemList', { sceneName: scene }); const n = webName(scene);
  if (!il.ok || !(il.data.sceneItems ?? []).some((i: any) => i.sourceName === n)) return { exists: false, url: '' };
  const s = await obsCall('GetInputSettings', { inputName: n }); return { exists: true, url: s.ok ? String(s.data.inputSettings?.url ?? '') : '' };
}
export async function setWeb(scene: string, url: string): Promise<{ ok: boolean; msg: string }> {
  const u = url.trim(); if (!/^https?:\/\/\S+/i.test(u)) return { ok: false, msg: 'Use a web address starting with http:// or https://.' };
  const n = webName(scene); const cur = await readWeb(scene); const settings = { url: u, width: 1920, height: 1080, fps: 30 };
  const r = cur.exists ? await obsCall('SetInputSettings', { inputName: n, inputSettings: settings, overlay: true }) : await obsCall('CreateInput', { sceneName: scene, inputName: n, inputKind: 'browser_source', inputSettings: settings, sceneItemEnabled: true });
  return r.ok ? { ok: true, msg: (cur.exists ? 'Updated ' : 'Added ') + n + '.' } : { ok: false, msg: r.err };
}
export async function removeWeb(scene: string) { const r = await obsCall('RemoveInput', { inputName: webName(scene) }); return r.ok ? { ok: true, msg: 'Removed ' + webName(scene) + '.' } : { ok: false, msg: r.err }; }
export async function interactWeb(scene: string) { const r = await obsCall('OpenInputInteractDialog', { inputName: webName(scene) }); return r.ok ? 'Interact window opened in OBS (click and type there).' : 'OBS would not open Interact: ' + r.err; }
