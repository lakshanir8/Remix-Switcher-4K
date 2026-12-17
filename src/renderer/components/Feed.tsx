import { useEffect, useState } from 'react';
import { grab } from '../store';
import { sceneToStock, stockVideoUrl } from '../stock';

// One small monitor window for a single OBS bus. PREVIEW = plan (next), PROGRAM = live (on air).
// Frames come from OBS (GetSourceScreenshot). With no OBS video it plays the bundled stock clip of that scene.
export function Feed({ kind, scene, online, fill }: { kind: 'preview' | 'program'; scene: string; online: boolean; fill?: boolean }) {
  const [img, setImg] = useState<string>();
  useEffect(() => {
    if (!online || !scene) { setImg(undefined); return; }
    let stop = false;
    const tick = async () => { const d = await grab(scene); if (stop) return; setImg(d); setTimeout(tick, d ? 120 : 1000); };
    tick(); return () => { stop = true; };
  }, [online, scene]);
  const stock = sceneToStock[scene];
  const col = kind === 'program' ? '#e53935' : '#f2ba36';
  return (
    <div className={"min-w-0 flex flex-col bg-[#12151a] rounded-[2px] " + (fill ? "flex-1 min-h-0" : "flex-1")} style={{ border: `2px solid ${col}` }}>
      <div className="h-[3.2vh] min-h-[16px] shrink-0 flex items-center justify-between px-1.5 text-[10px] font-bold tracking-wider text-[#e6e8ec] bg-[#20252d]">
        <span style={{ color: col }}>{kind === 'program' ? 'PROGRAM \u00b7 LIVE' : 'PREVIEW \u00b7 PLAN'}</span>
        <span className="truncate ml-2 text-[#cfd6e0]">{scene || (online ? '...' : 'OBS offline')}</span>
      </div>
      <div className={(fill ? "flex-1 min-h-0" : "aspect-video") + " w-full overflow-hidden bg-black flex items-center justify-center"}>
        {img ? <img src={img} className="w-full h-full object-contain" draggable={false} />
          : stock ? <video key={stock} src={stockVideoUrl(stock)} autoPlay loop muted className="w-full h-full object-cover scale-[1.25]" />
          : <span className="text-[#8c97a8] text-[11px]">No video</span>}
      </div>
    </div>
  );
}
