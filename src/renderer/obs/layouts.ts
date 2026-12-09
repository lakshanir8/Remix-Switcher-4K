import { obsCall } from '../store';
// Multi-source layouts (2 Live ... 6-Src PiP). Builds the OBS scene "PIP" from nested scenes Input 1..4, Media Clip, Media Sequencer
// with obs-websocket CreateSceneItem + SetSceneItemTransform. Sizes are fractions of the canvas, so any canvas size works.
export const LAYOUT_SCENE = 'PIP';
const SOURCES = ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer'];
type Rect = [number, number, number, number]; // x, y, w, h as fractions
const grid = (cols: number, rows: number, n: number): Rect[] => Array.from({ length: n }, (_, i) => [(i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows] as Rect);
const pip = (n: number): Rect[] => [[0, 0, 1, 1], ...Array.from({ length: n - 1 }, (_, i): Rect => [0.78, 0.02 + i * 0.19, 0.2, 0.17])];
export const LAYOUTS: Record<string, Rect[]> = { '2 Live': grid(2, 1, 2), '3 Live': grid(3, 1, 3), '4 Live': grid(2, 2, 4), '5 Sources': [...grid(3, 2, 5)], '6 Sources': grid(3, 2, 6), '5-Src PiP': pip(5), '6-Src PiP': pip(6) };
export async function applyLayout(name: string): Promise<string> {
  const rects = LAYOUTS[name]; if (!rects) return 'Unknown layout.';
  const vs = await obsCall('GetVideoSettings'); if (!vs.ok) return 'OBS did not answer: ' + vs.err; const W = vs.data.baseWidth, H = vs.data.baseHeight;
  await obsCall('CreateScene', { sceneName: LAYOUT_SCENE }); // already exists is fine
  let il = await obsCall('GetSceneItemList', { sceneName: LAYOUT_SCENE }); if (!il.ok) return 'OBS refused: ' + il.err;
  const have = new Map<string, number>((il.data.sceneItems ?? []).map((i: any) => [i.sourceName, i.sceneItemId]));
  for (let k = 0; k < SOURCES.length; k++) {
    const src = SOURCES[k]; let id = have.get(src); const r = rects[k];
    if (!r) { if (id !== undefined) await obsCall('SetSceneItemEnabled', { sceneName: LAYOUT_SCENE, sceneItemId: id, sceneItemEnabled: false }); continue; }
    if (id === undefined) { const c = await obsCall('CreateSceneItem', { sceneName: LAYOUT_SCENE, sourceName: src, sceneItemEnabled: true }); if (!c.ok) return `OBS could not add ${src}: ${c.err}`; id = c.data.sceneItemId; }
    await obsCall('SetSceneItemEnabled', { sceneName: LAYOUT_SCENE, sceneItemId: id, sceneItemEnabled: true });
    const t = await obsCall('SetSceneItemTransform', { sceneName: LAYOUT_SCENE, sceneItemId: id, sceneItemTransform: { positionX: Math.round(r[0] * W), positionY: Math.round(r[1] * H), alignment: 5, boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsAlignment: 0, boundsWidth: Math.round(r[2] * W), boundsHeight: Math.round(r[3] * H) } });
    if (!t.ok) return `OBS refused to place ${src}: ${t.err}`;
    // later items sit above earlier ones (big picture first, small ones on top) - creation order gives this on first build
  }
  const p = await obsCall('SetCurrentPreviewScene', { sceneName: LAYOUT_SCENE });
  return p.ok ? `Layout "${name}" built in scene ${LAYOUT_SCENE} and on Preview.` : 'Layout built, but OBS would not set Preview: ' + p.err;
}
