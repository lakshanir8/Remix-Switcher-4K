import { useEffect, useState } from 'react';
import { useStore, grab } from '../store';
import { sceneToStock, stockVideoUrl } from '../stock';
import { logoUrl as logo } from '../brand';

// A separate window that shows one OBS bus: 'preview' or 'program'. Frames come from OBS
// (GetSourceScreenshot). When OBS has no video (mock or sources off) it shows a placeholder picture.
export function Monitor({ kind }: { kind: 'preview' | 'program' }) {
  const { prog, prev, online, connect, theme } = useStore();
  const scene = kind === 'program' ? prog : prev;
  const [img, setImg] = useState<string>();
  const [live, setLive] = useState(false);
  useEffect(() => { connect(); }, [connect]);
  useEffect(() => { document.documentElement.dataset.theme = ['bluegrey', 'oled', 'glass'][theme] || 'bluegrey'; }, [theme]);
  useEffect(() => {
    if (!online || !scene) return;
    let stop = false;
    const tick = async () => { const d = await grab(scene); if (stop) return; setLive(!!d); setImg(d); setTimeout(tick, d ? 100 : 1000); };
    tick(); return () => { stop = true; };
  }, [online, scene]);
  const stock = sceneToStock[scene];
  const src = img;
  const col = kind === 'program' ? '#e53935' : '#f2ba36';
  return (
    <div className="w-screen h-screen bg-black flex flex-col select-none" style={{ border: `3px solid ${col}`, boxSizing: 'border-box' }}>
      <div className="flex items-center justify-between px-2 h-6 text-[11px] font-bold tracking-wider text-[#e6e8ec] bg-[#20252d]">
        <span className="flex items-center gap-1.5"><img src={logo} className="w-4 h-4" />{kind === 'program' ? 'PROGRAM' : 'PREVIEW'}</span>
        <span style={{ color: col }}>{scene || (online ? '...' : 'OBS offline')}{!live && online ? ' (no video)' : ''}</span>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center">
        {src ? <img src={src} className="max-w-full max-h-full object-contain" draggable={false} /> : stock ? <video key={stock} src={stockVideoUrl(stock)} autoPlay loop muted className="max-w-full max-h-full object-contain" /> : <span className="text-[#8c97a8] text-sm">Waiting for OBS</span>}
      </div>
    </div>
  );
}
