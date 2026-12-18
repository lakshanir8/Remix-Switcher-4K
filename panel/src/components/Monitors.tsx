import { useEffect, useRef, useState } from 'react';
import { engine, sourceById, usePanel } from '../state/store';

/** Still: one frame every two seconds. Live: one request in flight, no faster than the
 *  engine answers, with the rate it actually achieved measured from image loads. */
function useFrameTicker(mode: 'still' | 'live') {
  const [rev, setRev] = useState(0);
  const [fps, setFps] = useState<number | null>(null);
  const loads = useRef<number[]>([]);
  useEffect(() => {
    const period = mode === 'live' ? 140 : 2000;
    const id = window.setInterval(() => setRev((r) => r + 1), period);
    return () => window.clearInterval(id);
  }, [mode]);
  const onLoad = () => {
    const now = Date.now();
    loads.current = [...loads.current.filter((t) => now - t < 3000), now];
    if (loads.current.length > 2) {
      const span = (now - loads.current[0]) / 1000;
      setFps(loads.current.length / span);
    }
  };
  return { rev, fps, onLoad };
}

function Frame({ sceneId, sceneName, bus, ticker }: { sceneId: string | null; sceneName: string | null; bus: 'pgm' | 'pvw'; ticker: ReturnType<typeof useFrameTicker> }) {
  const { rev, onLoad } = ticker;
  const [failed, setFailed] = useState(false);
  const s = usePanel();
  const src = sourceById(s.state, sceneId);
  if (!sceneId) {
    return (
      <div className="no-signal">
        <span>No scene</span>
        <span style={{ fontSize: 11, letterSpacing: '0.04em' }}>{bus === 'pgm' ? 'Program' : 'Preview'} is empty</span>
      </div>
    );
  }
  if (!engine()) {
    return (
      <div className="no-signal">
        <span>{sceneName ?? sceneId}</span>
        <span style={{ fontSize: 11, letterSpacing: '0.04em' }}>No panel link</span>
      </div>
    );
  }
  if (failed) {
    return (
      <div className="no-signal">
        <span>{sceneName ?? sceneId}</span>
        <span style={{ fontSize: 11, letterSpacing: '0.04em' }}>The engine has no frame for this bus</span>
      </div>
    );
  }
  return (
    <img
      src={engine()!.frameUrl(bus === 'pgm' ? 'program' : 'preview', 960, rev)}
      onError={() => setFailed(true)}
      onLoad={onLoad}
      alt={`${bus === 'pgm' ? 'Program' : 'Preview'}: ${sceneName ?? sceneId}`}
    />
  );
}

export function Monitor({ bus }: { bus: 'pgm' | 'pvw' }) {
  const s = usePanel();
  const ticker = useFrameTicker(s.frameMode);
  const b = bus === 'pgm' ? s.state?.program : s.state?.preview;
  const src = sourceById(s.state, b?.sceneId ?? null);
  return (
    <div className={`monitor ${bus === 'pgm' && b?.sceneId ? 'on-air' : ''}`}>
      <div className="monitor-frame">
        <Frame sceneId={b?.sceneId ?? null} sceneName={b?.sceneName ?? null} bus={bus} ticker={ticker} />
        <span className={`monitor-tag ${bus}`}>{bus === 'pgm' ? 'PGM' : 'PVW'}</span>
        {bus === 'pgm' && s.state?.transition.inProgress ? (
          <span className="monitor-tag" style={{ left: 'auto', right: 8, background: 'var(--acc)', color: 'var(--on-acc)' }}>
            {s.state.transition.kind}
          </span>
        ) : null}
        {bus === 'pgm' && s.state?.transition.fadeToBlack ? (
          <span className="monitor-tag" style={{ left: 'auto', right: 8, background: '#000', color: '#fff' }}>
            FTB
          </span>
        ) : null}
      </div>
      <div className="monitor-foot">
        <span className="src-name">{b?.sceneName ?? 'Nothing on this bus'}</span>
        <span className="fmt mono">
          {s.frameMode === 'live' && ticker.fps ? `${ticker.fps.toFixed(1)} fps · ` : ''}
          {src?.format ?? ''}
        </span>
      </div>
    </div>
  );
}

export function Monitors() {
  return (
    <div className="monitors">
      <Monitor bus="pgm" />
      <Monitor bus="pvw" />
    </div>
  );
}
