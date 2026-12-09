import { obsCall } from '../store';
// Output presets. Values are sent to OBS Simple output with SetProfileParameter. Nothing here is hidden: the popup shows what each option does.
// Sources: YouTube encoder settings, Twitch broadcasting guidelines, OBS Audio/Video Formats Guide, OBS Hybrid MP4 page (links in the popup).
export type StreamPreset = { id: string; label: string; vbitrate: number; abitrate: number; info: string; src: string };
export const STREAM_PRESETS: StreamPreset[] = [
  { id: 'safe', label: 'Safe for all', vbitrate: 5000, abitrate: 128, info: '1080p30, H.264, AAC 128 kbps. 5000 kbps is inside the Facebook range (3000-6000), under Twitch\'s 6000 ceiling and at YouTube\'s 1080p30 H.264 minimum (5 Mbps). Our pick, not a platform rule.', src: 'https://support.google.com/youtube/answer/2853702' },
  { id: 'twitch', label: 'Twitch', vbitrate: 4500, abitrate: 128, info: 'Twitch lists 4500 kbps for 1080p30 (6000 for 1080p60). Source figures via a third-party summary.', src: 'https://help.twitch.tv/articles/en_US/Knowledge/broadcasting-guidelines' },
  { id: 'youtube', label: 'YouTube', vbitrate: 10000, abitrate: 128, info: 'YouTube H.264 1080p30: minimum 5, recommended 14 Mbps. 10000 kbps is our middle pick. Needs a fast upload.', src: 'https://support.google.com/youtube/answer/2853702' },
  { id: 'facebook', label: 'Facebook', vbitrate: 4000, abitrate: 128, info: 'Facebook 1080p30: 3000-6000 kbps. 4000 is our middle pick. Source figures via third-party summaries, not Meta\'s page.', src: 'https://nwkglobal.com/guides/facebook-live-settings/' },
];
export type RecFormat = { id: string; label: string; crash: string; edit: string; info: string; minObs?: string };
// ids are OBS RecFormat2 values as I know them; not verified against a real OBS (see report).
export const REC_FORMATS: RecFormat[] = [
  { id: 'hybrid_mp4', label: 'Hybrid MP4', crash: 'Survives a crash', edit: 'Excellent', minObs: '30.2', info: 'OBS: "resilience of fragmentation with the wider compatibility of a regular file". Chapters are lost in a crash.' },
  { id: 'mkv', label: 'MKV', crash: 'Survives a crash', edit: 'Poor, remux first', info: 'OBS: "failsafe", works with every encoder. Most editors need it converted to MP4.' },
  { id: 'fragmented_mp4', label: 'Fragmented MP4', crash: 'Survives a crash', edit: 'Good', info: 'OBS: "similarly fault-resistant" to MKV. May need remux with lossless audio.' },
  { id: 'mpegts', label: 'MPEG-TS (.ts)', crash: 'Survives a crash', edit: 'Good', info: 'OBS: resilience "similarly to MKV with lesser codec support". No AV1.' },
  { id: 'mp4', label: 'Plain MP4', crash: 'NOT safe: a crash can lose the file', edit: 'Excellent', info: 'Only finished when you press Stop. Not recommended for live events.' },
];
export const FPS_OPTIONS = [24, 25, 30, 50, 60];
export const BITRATE_STEPS = [2500, 3000, 4000, 4500, 5000, 6000, 8000, 10000, 12000, 15000];
export const BR_MIN = 500, BR_MAX = 50000;
export type Choice = { stream: string; rec: string; vbitrate: number; fps: number };
export const DEFAULTS: Choice = { stream: 'safe', rec: 'hybrid_mp4', vbitrate: 5000, fps: 30 };
// Short advice for the chosen bitrate and fps. Our reading of the platform guides, not a platform rule.
export function advice(c: Choice): string[] {
  const out: string[] = [];
  if (c.vbitrate < BR_MIN || c.vbitrate > BR_MAX) out.push(`Bitrate must be ${BR_MIN} to ${BR_MAX} kbps.`);
  if (c.fps >= 50 && c.vbitrate < 4500) out.push('60 fps needs more bitrate. Platform guides list 6000 kbps or more for 1080p60.');
  if (c.stream === 'twitch' && c.vbitrate > 6000) out.push('Above Twitch\'s 6000 kbps ceiling for normal streams.');
  if (c.stream === 'facebook' && (c.vbitrate < 3000 || c.vbitrate > 9000)) out.push('Outside Facebook\'s published 3000 to 9000 kbps range.');
  if (c.stream === 'youtube' && c.vbitrate < 5000) out.push('Below YouTube\'s 5 Mbps 1080p30 H.264 minimum.');
  if (c.vbitrate > 8000) out.push('High bitrate: needs about 1.3 times that as free upload speed.');
  return out;
}
const KEY = 'remix-output';
export const loadChoice = (): Choice => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; } };
export const saveChoice = (c: Choice) => localStorage.setItem(KEY, JSON.stringify(c));
const setP = (name: string, value: string) => obsCall('SetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: name, parameterValue: value });
export async function applyOutput(c: Choice): Promise<string[]> {
  const sp = STREAM_PRESETS.find(p => p.id === c.stream) ?? STREAM_PRESETS[0]; const rf = REC_FORMATS.find(f => f.id === c.rec) ?? REC_FORMATS[0];
  const msgs: string[] = [];
  const rs = await obsCall('GetRecordStatus'); const recording = rs.ok && rs.data.outputActive;
  if (!(c.vbitrate >= BR_MIN && c.vbitrate <= BR_MAX)) return [`Bitrate must be ${BR_MIN} to ${BR_MAX} kbps. Nothing changed.`];
  const a = await setP('VBitrate', String(Math.round(c.vbitrate))); const b = await setP('ABitrate', String(sp.abitrate));
  msgs.push(a.ok && b.ok ? `Stream: ${sp.label}, ${Math.round(c.vbitrate)} kbps video, ${sp.abitrate} kbps audio.` : 'OBS refused the stream setting: ' + (!a.ok ? a.err : !b.ok ? b.err : ''));
  if (recording) msgs.push('Recording is running. Format not changed; stop the recording and apply again.');
  else { const r = await setP('RecFormat2', rf.id); msgs.push(r.ok ? `Recording: ${rf.label}.` : 'OBS refused the record format: ' + r.err); }
  const st = await obsCall('GetStreamStatus'); const live = st.ok && st.data.outputActive;
  if (recording || live) msgs.push('Frame rate not changed while streaming or recording. Stop, then apply again.');
  else { const f = await obsCall('SetVideoSettings', { fpsNumerator: c.fps, fpsDenominator: 1 }); msgs.push(f.ok ? `Frame rate: ${c.fps} fps.` : 'OBS refused the frame rate: ' + f.err); }
  return msgs;
}
