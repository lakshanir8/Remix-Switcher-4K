import { useState } from 'react';
import { engine, sourceById, usePanel } from '../state/store';
import { useFrameRev } from './ui';

function Frame({ sceneId, sceneName, bus }: { sceneId: string | null; sceneName: string | null; bus: 'pgm' | 'pvw' }) {
  const rev = useFrameRev(2000);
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
      alt={`${bus === 'pgm' ? 'Program' : 'Preview'}: ${sceneName ?? sceneId}`}
    />
  );
}

export function Monitor({ bus }: { bus: 'pgm' | 'pvw' }) {
  const s = usePanel();
  const b = bus === 'pgm' ? s.state?.program : s.state?.preview;
  const src = sourceById(s.state, b?.sceneId ?? null);
  return (
    <div className={`monitor ${bus === 'pgm' && b?.sceneId ? 'on-air' : ''}`}>
      <div className="monitor-frame">
        <Frame sceneId={b?.sceneId ?? null} sceneName={b?.sceneName ?? null} bus={bus} />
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
        <span className="fmt mono">{src?.format ?? ''}</span>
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
