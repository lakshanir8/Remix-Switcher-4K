import { command, usePanel } from '../state/store';

/** The switchable scenes the engine reports. Scene ids and source ids are different
 *  namespaces in the contract, so the switcher lists scenes and the multiview lists
 *  sources; nothing here assumes the two match. */
export function SceneGrid() {
  const s = usePanel();
  const scenes = s.state?.scenes ?? [];
  const pgm = s.state?.program.sceneId ?? null;
  const pvw = s.state?.preview.sceneId ?? null;
  const locked = s.conn.status !== 'live';

  if (!scenes.length) {
    return <p className="dim" style={{ fontSize: 12 }}>The engine reports no scenes.</p>;
  }

  return (
    <div className="sources">
      {scenes.map((sc) => {
        const onPgm = sc.id === pgm;
        const onPvw = sc.id === pvw;
        return (
          <button
            key={sc.id}
            type="button"
            className={`source scene ${onPgm ? 'is-program' : ''} ${onPvw ? 'is-preview' : ''}`}
            aria-pressed={onPvw}
            aria-label={`Scene ${sc.name}${onPgm ? ', on program' : ''}${onPvw ? ', on preview' : ''}. Set preview.`}
            disabled={locked}
            onClick={() => void command('preview.setScene', { sceneId: sc.id })}
          >
            <span className="thumb scene-thumb">
              <span className="scene-index mono">{typeof sc.index === 'number' ? String(sc.index + 1).padStart(2, '0') : '--'}</span>
              <span className="tally">
                {onPgm ? <span className="tally-badge pgm">PGM</span> : null}
                {onPvw ? <span className="tally-badge pvw">PVW</span> : null}
              </span>
            </span>
            <span className="meta">
              <span className="name">{sc.name}</span>
              <span className="sub">Scene</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
