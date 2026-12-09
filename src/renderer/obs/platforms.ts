// Platform stream presets. Every figure is copied from the platform's own page, checked 2026-12-09. Nothing here is our own guess.
// YouTube: Mbps from the H.264 columns (x1000 = kbps). Twitch: one bitrate per line. Facebook: low and high end of the listed range.
export type PlatPreset = { id: string; label: string; kbps: number; w: number; h: number; fps: number; abr: number };
export type Platform = { id: string; label: string; src: string; note: string; presets: PlatPreset[] };
const R: Record<string, [number, number]> = { '2160': [3840, 2160], '1440': [2560, 1440], '1080': [1920, 1080], '720': [1280, 720], '480': [854, 480], '360': [640, 360] };
const mk = (plat: string, h: string, fps: number, kbps: number, abr: number, tag: string): PlatPreset => ({ id: `${plat}|${h}p${fps}|${tag}`, label: `${h}p ${fps} fps, ${kbps} kbps (${tag})`, kbps, w: R[h][0], h: R[h][1], fps, abr });
// YouTube table: [res, fps, min H.264 Mbps, recommended H.264 Mbps]
const YT: [string, number, number, number][] = [['2160', 60, 14, 50], ['2160', 30, 11, 42], ['1440', 60, 8, 34], ['1440', 30, 7, 21], ['1080', 60, 6, 17], ['1080', 30, 5, 14], ['720', 60, 3, 8], ['720', 30, 3, 8], ['480', 30, 0.4, 4], ['360', 30, 0.4, 4]];
// Facebook ranges: [res, fps, low, high] in kbps
const FB: [string, number, number, number][] = [['1080', 60, 4500, 9000], ['1080', 30, 3000, 6000], ['720', 60, 2250, 6000], ['720', 30, 1500, 4000], ['480', 30, 600, 2000], ['360', 30, 400, 1000]];
export const PLATFORMS: Platform[] = [
  { id: 'yt', label: 'YouTube', src: 'https://support.google.com/youtube/answer/2853702', note: 'YouTube table, H.264 columns (minimum and recommended). Audio AAC 128 kbps stereo. Keyframe every 2 s (never over 4 s), CBR. Higher bitrates need a fast upload.',
    presets: YT.flatMap(([h, f, mn, rc]) => [mk('yt', h, f, Math.round(rc * 1000), 128, 'recommended'), mk('yt', h, f, Math.round(mn * 1000), 128, 'minimum')]) },
  { id: 'tw', label: 'Twitch', src: 'https://help.twitch.tv/articles/en_US/Knowledge/broadcasting-guidelines', note: 'Twitch Broadcasting Guidelines (one bitrate per line). Audio: AAC, 96 kbps recommended, 160 kbps maximum. Keyframe every 2 s.',
    presets: [mk('tw', '1080', 60, 6000, 96, 'Twitch'), mk('tw', '1080', 30, 4500, 96, 'Twitch'), mk('tw', '720', 60, 4500, 96, 'Twitch'), mk('tw', '720', 30, 3000, 96, 'Twitch')] },
  { id: 'fb', label: 'Facebook', src: 'https://developers.facebook.com/docs/live-video-api/reference', note: 'Facebook Live API reference: each resolution lists a range, so you get its low end and high end. H.264 and AAC, audio 128 kbps preferred (256 maximum), keyframe 2 s (4 s maximum).',
    presets: FB.flatMap(([h, f, lo, hi]) => [mk('fb', h, f, hi, 128, 'high end'), mk('fb', h, f, lo, 128, 'low end')]) },
];
export const findPreset = (id: string) => { for (const p of PLATFORMS) { const x = p.presets.find(q => q.id === id); if (x) return { plat: p, p: x }; } return undefined; };
