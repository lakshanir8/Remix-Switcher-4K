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
// ---------- Production clocks (two clocks, one on-air text source) ----------
export type PC = { type: 'clock' | 'event' | 'rec' | 'stream'; offset: number; h24: boolean; start: string; end: string; inverted: boolean; prec: 'min' | 'sec' | 'frac' };
export type PCfg = { a: PC; b: PC; corner: Corner; show: [boolean, boolean] };
export const CLOCK = 'Prod Clocks';
const p2 = (n: number) => String(n).padStart(2, '0');
const dur = (ms: number, prec: PC['prec']) => { const t = Math.max(0, ms); const s = Math.floor(t / 1000); const base = p2(Math.floor(s / 3600)) + ':' + p2(Math.floor(s / 60) % 60); return prec === 'min' ? base : base + ':' + p2(s % 60) + (prec === 'frac' ? '.' + p2(Math.floor((t % 1000) / 10)) : ''); };
const at = (hhmm: string, now: number) => { const [h, m, s] = (hhmm || '00:00').split(':').map(Number); const d = new Date(now); d.setHours(h || 0, m || 0, s || 0, 0); return d.getTime(); };
export const PC_AMBER = '#ffb300', PC_GREEN = '#43a047', PC_RED = '#e53935';
export function pcRender(c: PC, now = Date.now()): { text: string; color?: string } {
  const st = useStore.getState() as any;
  if (c.type === 'clock') { const d = new Date(now + c.offset * 3600000); let h = d.getHours(); const suf = c.h24 ? '' : (h >= 12 ? ' PM' : ' AM'); if (!c.h24) h = h % 12 || 12; const ms = d.getMilliseconds();
    return { text: p2(h) + ':' + p2(d.getMinutes()) + (c.prec !== 'min' ? ':' + p2(d.getSeconds()) : '') + (c.prec === 'frac' ? '.' + p2(Math.floor(ms / 10)) : '') + suf }; }
  if (c.type === 'rec') return { text: dur(st.rec ? now - st.recT0 : 0, c.prec) };
  if (c.type === 'stream') return { text: dur(st.stream && st.streamT0 ? now - st.streamT0 : 0, c.prec) };
  const s = at(c.start, now), e = c.end ? at(c.end, now) : 0;
  if (now < s) return { text: dur(s - now, c.prec), color: PC_AMBER };
  if (e) return now < e ? { text: dur(e - now, c.prec), color: PC_GREEN } : { text: dur(now - e, c.prec), color: PC_RED };
  return { text: dur(now - s, c.prec), color: PC_GREEN };
}
export const pcSize = (c: PC) => (c.prec === 'min' ? 96 : c.prec === 'sec' ? 80 : 64);
const lineOf = (c: PC) => pcRender(c).text;
let timer: any; let cur: PCfg | undefined;
export const clockRunning = () => !!timer;
const lines = (c: PCfg) => [c.show[0] && c.a, c.show[1] && c.b].filter(Boolean) as PC[];
const stateColor = (c: PCfg) => { const l = lines(c); const ev = l.map(x => pcRender(x)).find(r => r.color); return ev?.color || (l[0]?.inverted ? '#000000' : '#ffffff'); };
const push = (c: PCfg) => { const l = lines(c); const inv = !!l[0]?.inverted; return obsCall('SetInputSettings', { inputName: CLOCK, inputSettings: { text: l.map(lineOf).join('\n'), color: abgr(stateColor(c)), bk_color: abgr(inv ? '#ffffff' : '#000000'), font: { face: 'Consolas', size: Math.min(...l.map(pcSize)), style: 'Bold' } }, overlay: true }); };
export async function startClock(c: PCfg): Promise<string> {
  const k = await textKind(); if (!k) return 'This OBS has no text source.';
  if (!lines(c).length) return 'Turn on at least one clock.';
  const { w, h } = await canvas(); cur = c;
  const ids = await ensure(CLOCK, k, { text: ' ', align: 'center', bk_opacity: 100 }); if (typeof ids === 'string') return ids;
  const m = 30; await place(CLOCK, ids, () => ({ alignment: ALIGN[c.corner], positionX: c.corner.includes('L') ? m : c.corner.includes('R') ? w - m : w / 2, positionY: c.corner.includes('T') ? m : c.corner.includes('B') ? h - m : h / 2, boundsType: 'OBS_BOUNDS_NONE', scaleX: 1, scaleY: 1 }));
  await push(c); await setShown(CLOCK, true);
  clearInterval(timer); timer = setInterval(() => { if (cur) push(cur); }, lines(c).some(x => x.prec === 'frac') ? 200 : 1000);
  return 'Clocks on air as one overlay. Updates while this app is open.';
}
export async function stopClock(): Promise<string> { clearInterval(timer); timer = undefined; return setShown(CLOCK, false); }
export const updateClock = (c: PCfg) => { cur = c; };
export async function restartClock(c: PCfg) { if (timer) { await startClock(c); } }

// Generic text overlay (Lower third, Score, Next Up): one text source in every scene, with colours and a corner.
export async function applyText(name: string, text: string, o: { corner: Corner; size: number; fg: string; bg: string }): Promise<string> {
  const k = await textKind(); if (!k) return 'This OBS has no text source.';
  const { w, h } = await canvas();
  const ids = await ensure(name, k, { text: text || ' ', font: { face: 'Arial', size: o.size, style: 'Bold' }, color: abgr(o.fg), bk_color: abgr(o.bg), bk_opacity: 100, align: 'left' }); if (typeof ids === 'string') return ids;
  const m = 60; await place(name, ids, () => ({ alignment: ALIGN[o.corner], positionX: o.corner.includes('L') ? m : o.corner.includes('R') ? w - m : w / 2, positionY: o.corner.includes('T') ? m : o.corner.includes('B') ? h - m : h / 2, boundsType: 'OBS_BOUNDS_NONE', scaleX: 1, scaleY: 1 }));
  return name + ' updated.';
}
