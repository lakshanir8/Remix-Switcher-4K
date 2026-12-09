import { useEffect, useState } from 'react';
import { obsCall } from '../store';
// Real free disk space of the folder OBS records to (when OBS runs on this PC) and a rough recording time at the current video bitrate.
export function useDiskLeft(): { short: string; long: string; dir: string } {
  const [v, setV] = useState({ short: '...', long: 'checking...', dir: '' });
  useEffect(() => { let on = true; const f = async () => {
    const d = await obsCall('GetRecordDirectory'); if (!on) return; if (!d.ok) return setV({ short: 'n/a', long: 'no answer from OBS', dir: '' });
    const dir = String(d.data.recordDirectory); const api = (window as any).remixDisk; const r = api ? await api.free(dir) : { ok: false };
    if (!on) return; if (!r?.ok) return setV({ short: 'n/a', long: 'unknown (OBS folder not on this PC)', dir });
    const vb = await obsCall('GetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: 'VBitrate' }); const kb = (vb.ok && +vb.data.parameterValue) || 2500;
    const mins = Math.floor((r.freeBytes * 8) / ((kb + 160) * 1000) / 60); const t = Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm';
    setV({ short: t, long: (r.freeBytes / 1e9).toFixed(0) + ' GB free, about ' + t + ' at ' + kb + ' kbps', dir }); }; f(); const t = setInterval(f, 15000); return () => { on = false; clearInterval(t); }; }, []);
  return v;
}
