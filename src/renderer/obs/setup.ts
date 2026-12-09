// Idempotent OBS setup for Remix. Only ADDS what is missing (scenes, inputs, overlay text, studio mode). Never deletes or edits user sources.
// Transitions (Swipe, Slide, Stinger, Luma Wipe, Fade to Color) cannot be created over obs-websocket; the bundled scene collection seeds them.
import type { ObsClient } from './client';
export const SCENE_NAMES = ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer'] as const;
export const OVERLAYS = ['Logo', 'Score', 'Ticker', 'Lower third'] as const;
export const audioName = (scene: string) => `${scene} Audio`;
const PICK = {
  audio: ['wasapi_input_capture', 'coreaudio_input_capture', 'pulse_input_capture', 'alsa_input_capture'],
  text: ['text_gdiplus_v3', 'text_gdiplus_v2', 'text_ft2_source_v2', 'text_ft2_source'],
};
export async function setupObs(c: Pick<ObsClient, 'request'>, log: (m: string) => void = () => {}) {
  const added: string[] = []; const skipped: string[] = [];
  const tryReq = async (t: string, d: object) => { try { return await c.request(t, d); } catch (e) { skipped.push(`${t}: ${e}`); return undefined; } };
  const kinds: string[] = (await c.request('GetInputKindList', { unversioned: false })).inputKinds;
  const kind = (list: string[]) => list.find(k => kinds.includes(k));
  const have = async () => ({ scenes: new Set<string>(((await c.request('GetSceneList'))?.scenes ?? []).map((s: any) => s.sceneName)), inputs: new Set<string>(((await c.request('GetInputList'))?.inputs ?? []).map((i: any) => i.inputName)) });
  let h = await have();
  const scene = async (n: string) => { if (!h.scenes.has(n)) { await tryReq('CreateScene', { sceneName: n }) !== undefined && added.push('scene ' + n); } };
  for (const n of [...SCENE_NAMES, 'Black']) await scene(n);
  h = await have();
  const aKind = kind(PICK.audio), tKind = kind(PICK.text);
  for (const n of SCENE_NAMES) {
    const media = n.startsWith('Media');
    if (media) { if (!h.inputs.has(audioName(n)) && kinds.includes('ffmpeg_source')) await tryReq('CreateInput', { sceneName: n, inputName: audioName(n), inputKind: 'ffmpeg_source', inputSettings: { is_local_file: true, looping: true } }) !== undefined && added.push('media ' + audioName(n)); }
    else {
      if (!h.inputs.has(n + ' Video') && kinds.includes('color_source_v3')) await tryReq('CreateInput', { sceneName: n, inputName: n + ' Video', inputKind: 'color_source_v3', inputSettings: { color: 4281545523 + SCENE_NAMES.indexOf(n) * 0x101010, width: 1920, height: 1080 } }) !== undefined && added.push('video ' + n);
      if (aKind && !h.inputs.has(audioName(n))) await tryReq('CreateInput', { sceneName: n, inputName: audioName(n), inputKind: aKind, inputSettings: {} }) !== undefined && added.push('audio ' + audioName(n));
    }
  }
  if (!h.inputs.has('Black Video') && kinds.includes('color_source_v3')) await tryReq('CreateInput', { sceneName: 'Black', inputName: 'Black Video', inputKind: 'color_source_v3', inputSettings: { color: 4278190080, width: 1920, height: 1080 } });
  // Overlays: one text input each, placed (disabled) in every Input and Media scene so "Overlay X" works on any program scene.
  if (tKind) for (const o of OVERLAYS) {
    if (!h.inputs.has(o)) { await tryReq('CreateInput', { sceneName: 'Input 1', inputName: o, inputKind: tKind, inputSettings: { text: o }, sceneItemEnabled: false }) !== undefined && added.push('overlay ' + o); }
    for (const n of SCENE_NAMES) { const r = await c.request('GetSceneItemList', { sceneName: n }); if (!r.sceneItems.some((i: any) => i.sourceName === o)) await tryReq('CreateSceneItem', { sceneName: n, sourceName: o, sceneItemEnabled: false }); }
  } else skipped.push('overlay text source kind not available in this OBS');
  const sm = await c.request('GetStudioModeEnabled'); if (!sm.studioModeEnabled) { await c.request('SetStudioModeEnabled', { studioModeEnabled: true }); added.push('studio mode'); }
  log(`setup: added ${added.length}, skipped ${skipped.length}`);
  return { added, skipped, audioKind: aKind, textKind: tKind };
}
