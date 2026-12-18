import { useEffect, useRef, useState } from 'react';
import { engine, sourceById, usePanel } from '../state/store';

/** Still: one frame every two seconds. Live: exactly one request in flight, the next
 *  only after the last one lands, so a slow engine slows the picture rather than
 *  stacking requests. The footer reports the rate, the last frame's time, and an
 *  explicit waiting state once a request has been out for longer than a second, so a
 *  slow engine can be told from a still one. */
function useFrameTicker(mode: 'still' | 'live') {
  const [rev, setRev] = useState(0);
  const [stats, setStats] = useState<{ fps: number | null; lastMs: number | null }>({ fps: null, lastMs: null });
  const [now, setNow] = useState(Date.now());
  const pendingAt = useRef<number | null>(null);
  const loads = useRef<number[]>([]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 400);
    return () => window.clearInterval(id);
  }, []);

  const request = () => {
    pendingAt.current = Date.now();
    setRev((r) => r + 1);
  };

  useEffect(() => {
    if (mode === 'still') {
      request();
      const id = window.setInterval(request, 2000);
      return () => window.clearInterval(id);
    }
    request();
    return () => {
      pendingAt.current = null;
    };
  }, [mode]);

  const onLoad = () => {
    const t = Date.now();
    const ms = pendingAt.current ? t - pendingAt.current : null;
    pendingAt.current = null;
    if (ms !== null) {
      loads.current = [...loads.current.filter((x) => t - x < 3000), t];
      const fps = loads.current.length > 2 ? loads.current.length / ((t - loads.current[0]) / 1000) : null;
      setStats({ fps, lastMs: ms });
    }
    if (mode === 'live') window.setTimeout(request, Math.max(0, 140 - (ms ?? 0)));
  };

  const onError = () => {
    pendingAt.current = null;
    if (mode === 'live') window.setTimeout(request, 1000);
  };

  const waitingMs = pendingAt.current ? now - pendingAt.current : null;
  return { rev, onLoad, onError, ...stats, waitingMs };
}

function Frame({ sceneId, sceneName, bus, ticker }: { sceneId: string | null; sceneName: string | null; bus: 'pgm' | 'pvw'; ticker: ReturnType<typeof useFrameTicker> }) {
  const { rev, onLoad, onError } = ticker;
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
      onError={() => {
        setFailed(true);
        onError();
      }}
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
          {s.frameMode === 'live'
            ? ticker.waitingMs && ticker.waitingMs > 1200
              ? `slow: ${(ticker.waitingMs / 1000).toFixed(1)} s and waiting · `
              : `${ticker.fps ? `${ticker.fps.toFixed(1)} fps` : 'live'}${ticker.lastMs !== null ? ` · ${ticker.lastMs} ms` : ''} · `
            : ''}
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
