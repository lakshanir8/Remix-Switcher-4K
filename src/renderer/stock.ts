// Bundled free stock media (see assets/stock/CREDITS.md). Works offline, no network needed.
// Video drives the input tiles, preview and program monitors. Music drives the audio meters.
const u = (f: string) => new URL(`./assets/stock/${f}`, import.meta.url).href;

export type StockId = 'input1' | 'input2' | 'input3' | 'input4' | 'mediaClip' | 'mediaSeq';
const VIDEO: Record<StockId, string> = { input1: 'input1.webm', input2: 'input2.webm', input3: 'input3.webm', input4: 'input4.webm', mediaClip: 'clip.webm', mediaSeq: 'seq.webm' };
const MUSIC: Record<StockId, string> = { input1: 'm1.webm', input2: 'm2.webm', input3: 'm3.webm', input4: 'm1.webm', mediaClip: 'm2.webm', mediaSeq: 'm3.webm' };
export const STOCK_IMAGES = ['i1.jpg', 'i2.jpg', 'i3.jpg', 'i4.jpg'].map(u);
export const sceneToStock: Record<string, StockId> = { 'Input 1': 'input1', 'Input 2': 'input2', 'Input 3': 'input3', 'Input 4': 'input4', 'Media Clip': 'mediaClip', 'Media Sequencer': 'mediaSeq' };
export const stockVideoUrl = (id: StockId) => u(VIDEO[id]);

const vids: Partial<Record<StockId, HTMLVideoElement>> = {};
export function stockVideo(id: StockId): HTMLVideoElement | undefined {
  if (typeof document === 'undefined') return undefined;
  let v = vids[id];
  if (!v) {
    v = document.createElement('video'); v.src = u(VIDEO[id]); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.play().catch(() => {}); vids[id] = v;
  }
  return v;
}
// Draw the stock frame (cover-fit). Returns false until the first frame is ready.
export function drawStock(ctx: CanvasRenderingContext2D, id: StockId, w: number, h: number): boolean {
  const v = stockVideo(id); if (!v || v.readyState < 2 || !v.videoWidth) return false;
  const s = Math.max(w / v.videoWidth, h / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s;
  ctx.drawImage(v, (w - dw) / 2, (h - dh) / 2, dw, dh); return true;
}

// ---- music: one looping track per source, analysed for meter levels; only the program source is audible ----
let ac: AudioContext | undefined;
type Chan = { el: HTMLAudioElement; an: AnalyserNode; gain: GainNode; buf: Uint8Array };
const chans: Partial<Record<StockId, Chan>> = {};
export function startMusic() {
  if (ac || typeof AudioContext === 'undefined') return; ac = new AudioContext();
  (Object.keys(MUSIC) as StockId[]).forEach((id, i) => {
    const el = new Audio(u(MUSIC[id])); el.loop = true; el.crossOrigin = 'anonymous';
    const src = ac!.createMediaElementSource(el), an = ac!.createAnalyser(); an.fftSize = 256;
    const gain = ac!.createGain(); gain.gain.value = 0; src.connect(an); an.connect(gain); gain.connect(ac!.destination);
    chans[id] = { el, an, gain, buf: new Uint8Array(an.fftSize) };
    el.currentTime = i * 7; el.play().catch(() => {});
  });
  ac.resume().catch(() => {});
}
export function setAudible(id: StockId | undefined, on = true) {
  (Object.keys(chans) as StockId[]).forEach(k => { const c = chans[k]!; c.gain.gain.value = on && k === id ? 0.6 : 0; });
}
// 0..1 loudness of a source's music track, or undefined when music is not running.
export function musicLevel(id: StockId): number | undefined {
  const c = chans[id]; if (!c || !ac || ac.state !== 'running' || c.el.paused) return undefined;
  c.an.getByteTimeDomainData(c.buf as never); let s = 0; for (const b of c.buf) { const x = (b - 128) / 128; s += x * x; }
  return Math.min(1, Math.sqrt(s / c.buf.length) * 3.2);
}
