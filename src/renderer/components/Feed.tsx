import { useEffect, useState } from 'react';
import { grab } from '../store';
import { useVCrop, nudgeVCrop, useVZoom, nudgeVZoom, useVLocked, lockVCrop } from '../vcrop';
import { sceneToStock, stockVideoUrl } from '../stock';

// One small monitor window for a single OBS bus. PREVIEW = plan (next), PROGRAM = live (on air).
// Frames come from OBS (GetSourceScreenshot). With no OBS video it plays the bundled stock clip of that scene.
export function Feed({ kind, scene, online, vertical, fill }: { kind: 'preview' | 'program'; scene: string; online: boolean; vertical?: boolean; fill?: boolean }) {
  const [img, setImg] = useState<string>(); const crop = useVCrop(); const lockedNow = useVLocked(); const zoom = useVZoom();
  useEffect(() => {
    if (!online || !scene) { setImg(undefined); return; }
    let stop = false;
    const tick = async () => { const d = await grab(scene); if (stop) return; setImg(d); setTimeout(tick, d ? 120 : 1000); };
    tick(); return () => { stop = true; };
  }, [online, scene]);
  const stock = sceneToStock[scene];
  const col = kind === 'program' ? '#e53935' : '#f2ba36';
  return (
    <div className="flex-1 min-w-0 flex flex-col bg-[#12151a] rounded-[2px]" style={{ border: `2px solid ${col}` }}>
      <div className="h-[24px] shrink-0 flex items-center justify-between px-1.5 text-[11px] font-bold tracking-wide text-[#e6e8ec] bg-[#20252d]">
        <span className="whitespace-nowrap shrink-0" style={{ color: col }}>{vertical ? (kind === 'program' ? 'PGM 9:16' : 'PRV 9:16') : kind === 'program' ? 'PROGRAM \u00b7 LIVE' : 'PREVIEW \u00b7 PLAN'}</span>
        <span className="truncate ml-2 text-[#cfd6e0]">{vertical ? "crop" : scene || (online ? '...' : 'OBS offline')}</span>
      </div>
      <div className={(fill ? "flex-1 min-h-0" : vertical ? "aspect-[9/16]" : "aspect-video") + " w-full overflow-hidden bg-black"} data-vertical={vertical ? 1 : 0} style={vertical ? { cursor: lockedNow ? 'default' : 'ew-resize', touchAction: 'none' } : undefined} title={vertical ? 'Preview only. Press the lock button above to unlock, then drag to move or wheel to zoom' : undefined}
        onWheel={vertical ? e => nudgeVZoom(e.deltaY < 0 ? 0.1 : -0.1) : undefined}
        onPointerDown={vertical ? e => { const el = e.currentTarget; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } let x = e.clientX; const mv = (m: PointerEvent) => { const r = el.getBoundingClientRect(); const range = Math.max(1, r.height * 16 / 9 - r.width); nudgeVCrop(-(m.clientX - x) / range * 100); x = m.clientX; }; const up = () => { lockVCrop(); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); } : undefined}>
        {img ? <img src={img} className="w-full h-full object-cover" style={vertical ? { objectPosition: crop + '% 50%', transform: `scale(${zoom})`, transformOrigin: crop + '% 50%' } : undefined} draggable={false} />
          : stock ? <video key={stock} src={stockVideoUrl(stock)} autoPlay loop muted className="w-full h-full object-cover scale-[1.25]" style={vertical ? { objectPosition: crop + '% 50%', transform: `scale(${zoom})`, transformOrigin: crop + '% 50%' } : undefined} />
          : <span className="text-[#8c97a8] text-[11px]">No video</span>}
      </div>
    </div>
  );
}
