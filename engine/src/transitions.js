/**
 * The transition library. These are presets over what OBS actually provides: a kind,
 * a duration and, where OBS exposes one, a setting. Availability is read from OBS at
 * request time, so a preset whose plugin is missing is reported as unavailable rather
 * than offered and then failing on air.
 */
export const PRESETS = [
  { id: 'cut', name: 'Cut', kind: 'Cut', durationMs: 0, family: 'cut' },
  { id: 'fade-150', name: 'Fade, quick', kind: 'Fade', durationMs: 150, family: 'fade' },
  { id: 'fade-300', name: 'Fade, standard', kind: 'Fade', durationMs: 300, family: 'fade' },
  { id: 'fade-600', name: 'Fade, slow', kind: 'Fade', durationMs: 600, family: 'fade' },
  { id: 'fade-1200', name: 'Fade, ceremony', kind: 'Fade', durationMs: 1200, family: 'fade' },
  { id: 'black-300', name: 'Through black', kind: 'Fade to Color', durationMs: 300, family: 'fade', settings: { color: 0xff000000 } },
  { id: 'white-300', name: 'Through white', kind: 'Fade to Color', durationMs: 300, family: 'fade', settings: { color: 0xffffffff } },
  { id: 'luma-wipe-400', name: 'Luma wipe', kind: 'Luma Wipe', durationMs: 400, family: 'wipe' },
  { id: 'slide-300', name: 'Slide', kind: 'Slide', durationMs: 300, family: 'move' },
  { id: 'slide-600', name: 'Slide, slow', kind: 'Slide', durationMs: 600, family: 'move' },
  { id: 'swipe-h-300', name: 'Swipe across', kind: 'Swipe', durationMs: 300, family: 'wipe' },
  { id: 'swipe-v-300', name: 'Swipe down', kind: 'Swipe', durationMs: 300, family: 'wipe' },
  { id: 'stinger', name: 'Stinger', kind: 'Stinger', durationMs: 500, family: 'stinger' },
];

export function library(availableKinds) {
  const have = new Set(availableKinds || []);
  return PRESETS.map((p) => ({ ...p, available: have.size ? have.has(p.kind) : true }));
}

export function findPreset(id) {
  return PRESETS.find((p) => p.id === id) || null;
}

/** Presets this engine will actually offer: only the ones the running OBS can do. */
export async function availablePresets(client) {
  const list = await client.request('GetSceneTransitionList');
  const kinds = (list.transitions || []).map((t) => t.transitionName);
  return library(kinds);
}
