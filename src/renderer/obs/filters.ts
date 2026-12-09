// Per-input video filters using OBS's own built-in filters (free). Applied to the input's scene, so they affect that input wherever it is used.
import { obsCall } from '../store';
export type Ctl = { key: string; label: string; min: number; max: number; step: number; def: number };
export type FDef = { id: string; label: string; kind: string; ctl: Ctl[]; extra?: object; map?: (v: Record<string, number>) => object };
export const FILTERS: FDef[] = [
  { id: 'Remix Chroma', label: 'Chroma key (green)', kind: 'chroma_key_filter_v2', extra: { key_color_type: 'green' }, ctl: [{ key: 'similarity', label: 'Similarity', min: 1, max: 1000, step: 1, def: 400 }, { key: 'smoothness', label: 'Smooth', min: 1, max: 1000, step: 1, def: 80 }, { key: 'spill', label: 'Spill', min: 1, max: 1000, step: 1, def: 100 }] },
  { id: 'Remix Luma', label: 'Luma key', kind: 'luma_key_filter_v2', ctl: [{ key: 'luma_max', label: 'Max', min: 0, max: 1, step: 0.01, def: 1 }, { key: 'luma_min', label: 'Min', min: 0, max: 1, step: 0.01, def: 0 }, { key: 'luma_max_smooth', label: 'Max smooth', min: 0, max: 1, step: 0.01, def: 0 }, { key: 'luma_min_smooth', label: 'Min smooth', min: 0, max: 1, step: 0.01, def: 0 }] },
  { id: 'Remix Colour', label: 'Colour correction', kind: 'color_filter_v2', ctl: [{ key: 'brightness', label: 'Bright', min: -1, max: 1, step: 0.02, def: 0 }, { key: 'contrast', label: 'Contrast', min: -2, max: 2, step: 0.02, def: 0 }, { key: 'gamma', label: 'Gamma', min: -2, max: 2, step: 0.02, def: 0 }, { key: 'saturation', label: 'Saturation', min: -1, max: 3, step: 0.02, def: 0 }, { key: 'hue_shift', label: 'Hue', min: -180, max: 180, step: 1, def: 0 }] },
  { id: 'Remix Sharpen', label: 'Sharpen', kind: 'sharpness_filter_v2', ctl: [{ key: 'sharpness', label: 'Amount', min: 0, max: 1, step: 0.01, def: 0.2 }] },
  { id: 'Remix Crop', label: 'Crop', kind: 'crop_filter', extra: { relative: true }, ctl: [{ key: 'left', label: 'Left', min: 0, max: 900, step: 2, def: 0 }, { key: 'right', label: 'Right', min: 0, max: 900, step: 2, def: 0 }, { key: 'top', label: 'Top', min: 0, max: 500, step: 2, def: 0 }, { key: 'bottom', label: 'Bottom', min: 0, max: 500, step: 2, def: 0 }] },
];
export const defaults = (f: FDef) => Object.fromEntries(f.ctl.map(c => [c.key, c.def])) as Record<string, number>;
export async function applyFilter(source: string, f: FDef, on: boolean, v: Record<string, number>): Promise<string> {
  const settings = { ...(f.extra || {}), ...v };
  const have = await obsCall('GetSourceFilter', { sourceName: source, filterName: f.id });
  const r = have.ok ? await obsCall('SetSourceFilterSettings', { sourceName: source, filterName: f.id, filterSettings: settings, overlay: true })
    : on ? await obsCall('CreateSourceFilter', { sourceName: source, filterName: f.id, filterKind: f.kind, filterSettings: settings }) : { ok: true as const, data: {} };
  if (!r.ok) return 'OBS refused: ' + r.err;
  if (have.ok || on) { const e = await obsCall('SetSourceFilterEnabled', { sourceName: source, filterName: f.id, filterEnabled: on }); if (!e.ok) return 'OBS refused: ' + e.err; }
  return f.label + (on ? ' on' : ' off');
}
export async function readState(source: string): Promise<Record<string, boolean>> {
  const o: Record<string, boolean> = {};
  for (const f of FILTERS) { const r = await obsCall('GetSourceFilter', { sourceName: source, filterName: f.id }); o[f.id] = r.ok && r.data.filterEnabled !== false; }
  return o;
}
