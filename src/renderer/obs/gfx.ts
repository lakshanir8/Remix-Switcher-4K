// On-air graphics: logo image, scrolling ticker, clock. All are plain OBS sources (image, text, scroll filter), so they show in the real OBS output.
import { obsCall, useStore } from '../store';
export type Corner = 'TL' | 'TR' | 'BL' | 'BR' | 'C';
const ALIGN: Record<Corner, number> = { TL: 5, TR: 6, BL: 9, BR: 10, C: 0 }; // OBS bounds alignment bits
export const abgr = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
const canvas = async () => { const r = await obsCall('GetVideoSettings'); return r.ok ? { w: +r.data.baseWidth || 1920, h: +r.data.baseHeight || 1080 } : { w: 1920, h: 1080 }; };
const textKind = async () => { const r = await obsCall('GetInputKindList', { unversioned: false }); const k: string[] = r.ok ? r.data.inputKinds : []; return ['text_gdiplus_v3', 'text_gdiplus_v2', 'text_ft2_source_v2', 'text_ft2_source'].find(x => k.includes(x)); };
const isGdi = (k?: string) => !!k && k.startsWith('text_gdiplus');
const scenes = async (): Promise<string[]> => { const r = await obsCall('GetSceneList'); return r.ok ? r.data.scenes.map((s: any) => s.sceneName) : []; };
// Make sure the input exists and has an item in every scene. Returns scene -> item id.
async function ensure(name: string, kind: string, settings: object): Promise<Map<string, number> | string> {
  const sc = await scenes(); if (!sc.length) return 'OBS did not answer.';
  const have = await obsCall('GetInputSettings', { inputName: name });
  if (!have.ok) { const c = await obsCall('CreateInput', { sceneName: sc[0], inputName: name, inputKind: kind, inputSettings: settings, sceneItemEnabled: false }); if (!c.ok) return 'OBS refused to create ' + name + ': ' + c.err; }
  else await obsCall('SetInputSettings', { inputName: name, inputSettings: settings, overlay: true });
  const m = new Map<string, number>();
  for (const s of sc) { let g = await obsCall('GetSceneItemId', { sceneName: s, sourceName: name }); if (!g.ok) { const c = await obsCall('CreateSceneItem', { sceneName: s, sourceName: name, sceneItemEnabled: false }); if (c.ok) m.set(s, c.data.sceneItemId); } else m.set(s, g.data.sceneItemId); }
  return m;
}
async function place(name: string, ids: Map<string, number>, tr: (t: any) => object) {
  for (const [s, id] of ids) { const g = await obsCall('GetSceneItemTransform', { sceneName: s, sceneItemId: id }); const t = g.ok ? g.data.sceneItemTransform : {}; await obsCall('SetSceneItemTransform', { sceneName: s, sceneItemId: id, sceneItemTransform: tr(t) }); }
}
export async function setShown(name: string, on: boolean): Promise<string> {
  const sc = await scenes(); let n = 0;
  for (const s of sc) { const g = await obsCall('GetSceneItemId', { sceneName: s, sourceName: name }); if (g.ok) { await obsCall('SetSceneItemEnabled', { sceneName: s, sceneItemId: g.data.sceneItemId, sceneItemEnabled: on }); n++; } }
  return n ? (on ? name + ' is on air.' : name + ' hidden.') : name + ' is not set up yet. Press Apply first.';
}
// ---------- Logo ----------
export type LogoCfg = { file: string; corner: Corner; sizePct: number; opacity: number; margin: number };
export const LOGO = 'Logo Image';
export async function applyLogo(c: LogoCfg): Promise<string> {
  if (!c.file) return 'Choose an image first.';
  const ids = await ensure(LOGO, 'image_source', { file: c.file }); if (typeof ids === 'string') return ids;
  const { w, h } = await canvas();
  await place(LOGO, ids, t => { const sw = t.sourceWidth || 1, k = (c.sizePct / 100) * w / sw; const x = c.corner.includes('L') ? c.margin : c.corner.includes('R') ? w - c.margin : w / 2; const y = c.corner.includes('T') ? c.margin : c.corner.includes('B') ? h - c.margin : h / 2; return { alignment: ALIGN[c.corner], positionX: x, positionY: y, scaleX: k, scaleY: k, boundsType: 'OBS_BOUNDS_NONE' }; });
  const f = await obsCall('GetSourceFilter', { sourceName: LOGO, filterName: 'Opacity' });
  const fs = { opacity: c.opacity };
  if (f.ok) await obsCall('SetSourceFilterSettings', { sourceName: LOGO, filterName: 'Opacity', filterSettings: fs, overlay: true });
  else await obsCall('CreateSourceFilter', { sourceName: LOGO, filterName: 'Opacity', filterKind: 'color_filter_v2', filterSettings: fs });
  return 'Logo placed. Press SHOW to put it on air.';
}
// ---------- Ticker ----------
export type TickerCfg = { text: string; size: number; speed: number; color: string; bar: string; top: boolean };
export const TICKER = 'Ticker';
export async function applyTicker(c: TickerCfg): Promise<string> {
  const k = await textKind(); if (!k) return 'This OBS has no text source.';
  const { w, h } = await canvas(); const bh = Math.round(c.size * 1.6);
  const s: any = { text: c.text || ' ', font: { face: 'Arial', size: c.size, style: 'Bold' }, color: abgr(c.color), extents: true, extents_cx: w, extents_cy: bh, wrap: false, align: 'left', valign: 'center', bk_color: abgr(c.bar), bk_opacity: 100 };
  if (isGdi(k)) { s.use_extents = true; s.extents = true; }
  const ids = await ensure(TICKER, k, s); if (typeof ids === 'string') return ids;
  await place(TICKER, ids, () => ({ alignment: c.top ? 5 : 9, positionX: 0, positionY: c.top ? 0 : h, boundsType: 'OBS_BOUNDS_NONE', scaleX: 1, scaleY: 1 }));
  const fs = { speed_x: c.speed, speed_y: 0, limit_cx: true, cx: w, loop: true };
  const f = await obsCall('GetSourceFilter', { sourceName: TICKER, filterName: 'Scroll' });
  if (f.ok) await obsCall('SetSourceFilterSettings', { sourceName: TICKER, filterName: 'Scroll', filterSettings: fs, overlay: true });
  else await obsCall('CreateSourceFilter', { sourceName: TICKER, filterName: 'Scroll', filterKind: 'scroll_filter', filterSettings: fs });
  await obsCall('SetSourceFilterEnabled', { sourceName: TICKER, filterName: 'Scroll', filterEnabled: c.speed > 0 });
  return 'Ticker updated.' + (c.speed > 0 ? '' : ' (speed 0 = still text)');
}
// ---------- Clock ----------
export type ClockCfg = { mode: 'time' | 'countdown' | 'rec' | 'stream'; h24: boolean; secs: boolean; offset: number; target: string; label: string; corner: Corner; size: number };
export const CLOCK = 'Clock Text';
const p2 = (n: number) => String(n).padStart(2, '0');
export const hms = (s: number) => { s = Math.max(0, Math.floor(s)); return p2(Math.floor(s / 3600)) + ':' + p2(Math.floor(s / 60) % 60) + ':' + p2(s % 60); };
export function clockText(c: ClockCfg, now = Date.now()): string {
  const st = useStore.getState() as any; let t = '';
  if (c.mode === 'time') { const d = new Date(now + c.offset * 3600000); let h = d.getHours(); const suf = c.h24 ? '' : (h >= 12 ? ' PM' : ' AM'); if (!c.h24) h = h % 12 || 12; t = p2(h) + ':' + p2(d.getMinutes()) + (c.secs ? ':' + p2(d.getSeconds()) : '') + suf; }
  else if (c.mode === 'countdown') { const [hh, mm] = (c.target || '00:00').split(':').map(Number); const d = new Date(now); d.setHours(hh || 0, mm || 0, 0, 0); const diff = (d.getTime() - now) / 1000; t = (diff < 0 ? '-' : '') + hms(Math.abs(diff)); }
  else if (c.mode === 'rec') t = hms(st.rec ? (now - st.recT0) / 1000 : 0);
  else t = hms(st.streamT0 && st.stream ? (now - st.streamT0) / 1000 : 0);
  return (c.label ? c.label + ' ' : '') + t;
}
let timer: any; let cur: ClockCfg | undefined;
export const clockRunning = () => !!timer;
export async function startClock(c: ClockCfg): Promise<string> {
  const k = await textKind(); if (!k) return 'This OBS has no text source.';
  const { w, h } = await canvas(); cur = c;
  const ids = await ensure(CLOCK, k, { text: clockText(c), font: { face: 'Consolas', size: c.size, style: 'Bold' }, color: abgr('#ffffff'), bk_color: abgr('#000000'), bk_opacity: 60 }); if (typeof ids === 'string') return ids;
  const m = 30; await place(CLOCK, ids, () => ({ alignment: ALIGN[c.corner], positionX: c.corner.includes('L') ? m : c.corner.includes('R') ? w - m : w / 2, positionY: c.corner.includes('T') ? m : c.corner.includes('B') ? h - m : h / 2, boundsType: 'OBS_BOUNDS_NONE', scaleX: 1, scaleY: 1 }));
  await setShown(CLOCK, true);
  clearInterval(timer); timer = setInterval(() => { if (cur) obsCall('SetInputSettings', { inputName: CLOCK, inputSettings: { text: clockText(cur) }, overlay: true }); }, 1000);
  return 'Clock on air. It updates while this app is open.';
}
export async function stopClock(): Promise<string> { clearInterval(timer); timer = undefined; return setShown(CLOCK, false); }
export const updateClock = (c: ClockCfg) => { cur = c; };
