import { command, engine, sourceById, usePanel } from '../state/store';
import { fmtAge } from '../state/format';
import { useFrameRev } from './ui';

export function SourceGrid() {
  const s = usePanel();
  const sources = s.state?.sources ?? [];
  const rev = useFrameRev(2000);
  const pgm = s.state?.program.sceneId ?? null;
  const pvw = s.state?.preview.sceneId ?? null;
  const locked = s.conn.status !== 'live';

  return (
    <div className="sources">
      {sources.map((src) => {
        const onPgm = src.id === pgm;
        const onPvw = src.id === pvw;
        const dropout = src.lastFrameAt ? Date.now() - Date.parse(src.lastFrameAt) : null;
        return (
          <button
            key={src.id}
            type="button"
            className={`source ${onPgm ? 'is-program' : ''} ${onPvw ? 'is-preview' : ''}`}
            aria-pressed={onPvw}
            aria-label={`${src.name}, ${src.kind}${src.format ? `, ${src.format}` : ''}, ${src.online ? 'frames arriving' : `no frames for ${dropout ? Math.round(dropout / 1000) : 'unknown'} seconds`}${onPgm ? ', on program' : ''}. Set preview.`}
            disabled={locked}
            onClick={() => void command('preview.setScene', { sceneId: src.id })}
          >
            <span className="thumb">
              {src.online && engine() ? (
                <img src={engine()!.snapshotUrl(src.id, 480, rev)} alt="" />
              ) : (
                <span className="no-signal">
                  {src.online ? 'No frame' : `No frames${dropout !== null ? ` · ${Math.round(dropout / 1000)}s` : ''}`}
                </span>
              )}
              <span className="tally">
                {onPgm ? <span className="tally-badge pgm">PGM</span> : null}
                {onPvw ? <span className="tally-badge pvw">PVW</span> : null}
                {src.isoRecording ? <span className="tally-badge" style={{ background: 'var(--acc)', color: 'var(--on-acc)' }}>ISO</span> : null}
              </span>
            </span>
            <span className="meta">
              <span className="name">{src.name}</span>
              <span className="sub">
                {src.online ? `${src.format ?? 'format unknown'}${src.framesPerSecond ? ` · ${src.framesPerSecond.toFixed(0)} fps` : ''}` : `Measured dropout, last frame ${src.lastFrameAt ? fmtAge(Date.now() - Date.parse(src.lastFrameAt)) : 'never'}`}
              </span>
            </span>
          </button>
        );
      })}
      {!sources.length ? <p className="dim" style={{ fontSize: 12 }}>The engine reports no sources.</p> : null}
    </div>
  );
}

export function SourcesDetail() {
  const s = usePanel();
  const canIso = s.capabilities?.recording?.iso === true;
  const sources = s.state?.sources ?? [];
  const locked = s.conn.status !== 'live';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {sources.map((src) => (
        <div key={src.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', borderTop: '1px solid var(--line)', paddingTop: 10 }}>
          <div style={{ minWidth: 0, flex: '1 1 140px' }}>
            <div style={{ fontSize: 12, fontWeight: 600 }}>{src.name}</div>
            <div style={{ fontSize: 11, color: 'var(--dim)' }}>
              {src.kind} · {src.online ? 'online' : 'offline'}
              {src.droppedFrames !== null ? ` · ${src.droppedFrames} dropped` : ''}
            </div>
          </div>
          <button
            type="button"
            className="btn"
            aria-pressed={src.visible}
            disabled={locked}
            onClick={() => void command('source.visibility.set', { sourceId: src.id, visible: !src.visible })}
          >
            {src.visible ? 'Visible' : 'Hidden'}
          </button>
          {canIso ? (
            <button
              type="button"
              className="btn"
              aria-pressed={src.isoRecording}
              disabled={locked}
              onClick={() => void command('recording.setIso', { sourceId: src.id, enabled: !src.isoRecording })}
            >
              {src.isoRecording ? 'ISO on' : 'ISO off'}
            </button>
          ) : (
            <span className="dim" style={{ fontSize: 11 }}>No ISO filter on this machine</span>
          )}
        </div>
      ))}
      {!sources.length ? <p className="dim" style={{ fontSize: 12 }}>The engine reports no sources.</p> : null}
    </div>
  );
}
