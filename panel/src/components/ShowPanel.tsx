import { useEffect, useState } from 'react';
import { FolderOpen, RotateCw, Save } from 'lucide-react';
import { command, controlsLocked, engine, guarded, mergeJournal, setFrameMode, setToken, usePanel } from '../state/store';
import { fmtBytes, fmtDuration } from '../state/format';

export function ShowPanel() {
  const s = usePanel();
  const session = s.state?.session ?? null;
  const health = s.state?.health;
  const locked = controlsLocked(s);
  const [title, setTitle] = useState('');
  const [showPath, setShowPath] = useState(session?.showFile ?? '');
  const [shows, setShows] = useState<{ name: string; path: string; modifiedAt: string; bytes: number }[]>([]);
  const [showsError, setShowsError] = useState<string | null>(null);
  const [tokenDraft, setTokenDraft] = useState(s.token);

  const loadShows = () => {
    engine()
      ?.fetchShows()
      .then((list) => {
        setShows(list);
        setShowsError(null);
      })
      .catch((err: Error) => setShowsError(err.message));
  };

  useEffect(() => {
    loadShows();
  }, []);

  useEffect(() => {
    if (session?.showFile) setShowPath(session.showFile);
  }, [session?.showFile]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="out-card">
        <div className="out-head">
          <Save size={15} aria-hidden="true" />
          <h3>Session</h3>
          <span className="spacer" />
          <span className={`state-tag ${session ? 'live' : ''}`}>{session ? (session.resumed ? 'resumed' : 'open') : 'closed'}</span>
        </div>
        <dl className="kv">
          <dt>Title</dt>
          <dd>{session?.title ?? 'No session open'}</dd>
          <dt>Opened</dt>
          <dd>{session?.openedAt ? new Date(session.openedAt).toLocaleString() : '--'}</dd>
          <dt>Directory</dt>
          <dd>{session?.dir ?? '--'}</dd>
          <dt>Show file</dt>
          <dd>{session?.showFile ?? 'none'}</dd>
        </dl>
        {session ? (
          <button
            type="button"
            className="btn danger block"
            disabled={locked}
            onClick={() => guarded(s, 'session.close', {}, 'Close the session? Recording stops, segments are remuxed and the journal range closes.')}
          >
            Close session
          </button>
        ) : (
          <>
            <div className="field">
              <label htmlFor="session-title">Open a session</label>
              <input
                id="session-title"
                className="input"
                placeholder="Wedding, 18 December"
                value={title}
                disabled={locked}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn primary block"
              disabled={locked || title.trim().length < 2}
              onClick={() => {
                void command('session.open', { title: title.trim() });
                setTitle('');
              }}
            >
              Open session
            </button>
          </>
        )}
      </div>

      <div className="out-card">
        <div className="out-head">
          <FolderOpen size={15} aria-hidden="true" />
          <h3>Show file</h3>
        </div>
        <div className="field">
          <label htmlFor="show-path">Path on the engine</label>
          <input
            id="show-path"
            className="input"
            placeholder="D:\\Remux\\shows\\wedding-a.json"
            value={showPath}
            disabled={locked}
            onChange={(e) => setShowPath(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn block"
            disabled={locked || showPath.trim().length < 3}
            onClick={() => void command('show.save', { path: showPath.trim() })}
          >
            Save show
          </button>
          <button
            type="button"
            className="btn block"
            disabled={locked || showPath.trim().length < 3}
            onClick={() => guarded(s, 'show.load', { path: showPath.trim() }, `Load "${showPath.trim()}"? Sources, scenes, transitions and graphics keys are replaced.`)}
          >
            Load show
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--dim)' }}>
            On the engine
          </span>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn ghost" onClick={loadShows} style={{ fontSize: 11 }}>
            Refresh
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {shows.map((f) => (
            <button
              key={f.path}
              type="button"
              className="btn"
              style={{ justifyContent: 'space-between', marginBottom: 6 }}
              disabled={locked}
              onClick={() => guarded(s, 'show.load', { path: f.path }, `Load "${f.name}"? Sources, scenes, transitions and graphics keys are replaced.`)}
            >
              <span className="lbl">{f.name}</span>
              <span className="dim mono" style={{ fontSize: 11 }}>
                {f.modifiedAt ? new Date(f.modifiedAt).toLocaleDateString() : '--'}
              </span>
            </button>
          ))}
          {!shows.length && !showsError ? <p className="dim" style={{ fontSize: 11 }}>The engine reports no show files.</p> : null}
          {showsError ? <p style={{ fontSize: 11, color: 'var(--pgm)' }}>Cannot read the show list: {showsError}</p> : null}
        </div>
      </div>

      <div className="out-card">
        <div className="out-head">
          <RotateCw size={15} aria-hidden="true" />
          <h3>Supervised processes</h3>
          <span className="spacer" />
          <span className={`state-tag ${health?.ok ? 'live' : health?.degraded ? 'cued' : ''}`}>
            {health ? (health.ok ? 'healthy' : health.degraded ? 'degraded' : 'failing') : 'unknown'}
          </span>
        </div>
        <dl className="kv">
          <dt>Journal</dt>
          <dd>{health?.journalWritable ? 'writable' : 'not writable'}</dd>
          <dt>Disk free</dt>
          <dd>{fmtBytes(health?.diskFreeBytes)}</dd>
          <dt>Output gap</dt>
          <dd>{fmtDuration(health?.lastOutputGapMs)}</dd>
          <dt>Checked</dt>
          <dd>{health?.checkedAt ? new Date(health.checkedAt).toLocaleTimeString() : '--'}</dd>
        </dl>
        {health?.reasons?.length ? (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: 'var(--dim)' }}>
            {(health?.reasons ?? []).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : null}
        {(s.state?.processes ?? []).map((p) => (
          <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 10, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 600, minWidth: 72 }}>{p.name ?? '--'}</span>
            <span className={`state-tag ${p.state === 'running' || p.state === 'adopted' ? 'live' : p.state === 'failed' ? 'cued' : ''}`}>{p.state}</span>
            <span className="dim mono" style={{ fontSize: 11 }}>pid {p.pid ?? '--'} · {p.restarts} restarts</span>
            <span style={{ flex: 1 }} />
            <button
              type="button"
              className="btn"
              disabled={locked}
              onClick={() => {
                const restart = async () => {
                  const res = await engine()?.restartProcess(p.name ?? '');
                  if (res && !res.accepted) {
                    void import('../state/store').then((m) => m.toast(res.error?.message ?? 'Restart refused', 'err'));
                  }
                };
                void restart();
              }}
            >
              Restart
            </button>
          </div>
        ))}
      </div>

      <div className="out-card">
        <div className="out-head">
          <h3>What this machine can do</h3>
          <span className="spacer" />
          <span className="dim" style={{ fontSize: 11 }}>GET /capabilities</span>
        </div>
        {s.capabilities ? (
          <dl className="kv">
            <dt>Record split</dt>
            <dd>{s.capabilities.obs?.recordSplit ? 'OBS exposes it' : 'not available on this OBS'}</dd>
            <dt>ISO filter</dt>
            <dd>{s.capabilities.obs?.isoFilter ?? 'none installed'}</dd>
            <dt>Segments</dt>
            <dd>{s.capabilities.recording?.segments ? 'yes' : 'no'}</dd>
            <dt>ISO recording</dt>
            <dd>{s.capabilities.recording?.iso ? 'yes' : 'no'}</dd>
            <dt>Fan-out</dt>
            <dd>{s.capabilities.destinations?.mediamtxForward ? 'MediaMTX forward' : 'single destination'}</dd>
            <dt>Graphics</dt>
            <dd className="mono">{s.capabilities.graphics?.pageTemplate ?? 'no CG page server'}</dd>
          </dl>
        ) : (
          <p className="dim" style={{ fontSize: 12 }}>The engine has not reported its capabilities yet.</p>
        )}
      </div>

      <div className="out-card">
        <div className="out-head">
          <h3>Connection</h3>
        </div>
        <dl className="kv">
          <dt>Engine</dt>
          <dd className="mono">{s.engineBase}</dd>
          <dt>Panel</dt>
          <dd className="mono">{s.actor}</dd>
        </dl>
        <div className="field">
          <label htmlFor="token">Bearer token, needed when the engine is bound beyond loopback</label>
          <input
            id="token"
            className="input"
            type="password"
            autoComplete="off"
            placeholder="paste the engine token"
            value={tokenDraft}
            onChange={(e) => setTokenDraft(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="btn block"
          onClick={() => setToken(tokenDraft.trim())}
        >
          Reconnect with this token
        </button>
        <div className="field">
          <span style={{ fontSize: 11, color: 'var(--dim)', letterSpacing: '0.03em' }}>Monitor frames</span>
          <div className="seg" role="group" aria-label="Monitor frame rate">
            <button type="button" className="seg-item" aria-pressed={s.frameMode === 'still'} onClick={() => setFrameMode('still')}>
              Still, 2 s
            </button>
            <button type="button" className="seg-item" aria-pressed={s.frameMode === 'live'} onClick={() => setFrameMode('live')}>
              Live, as fast as it answers
            </button>
          </div>
          <span className="dim" style={{ fontSize: 11 }}>
            Live keeps one frame request in flight and shows the rate it achieved, so the two modes can be compared on a real OBS.
          </span>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Journal</h2>
          <div className="spacer" />
          <button
            type="button"
            className="btn"
            style={{ fontSize: 11 }}
            onClick={() => {
              engine()
                ?.fetchJournal(2000)
                .then((entries) => mergeJournal(entries))
                .catch(() => undefined);
            }}
          >
            Load earlier
          </button>
          <span className="dim" style={{ fontSize: 11 }}>append-only, newest first</span>
        </div>
        <div className="journal">
          {(s.journal ?? []).map((j) => (
            <div className="journal-row" key={j.seq}>
              <span className="t mono">{new Date(j.at).toLocaleTimeString()}</span>
              <span className="nowrap" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {j.commandType ?? j.type}
                {j.actor ? <span className="dim"> · {j.actor}</span> : null}
              </span>
              <span className={j.outcome === 'ok' ? 'ok' : j.outcome ? 'err' : 'dim'}>{j.outcome ?? j.type}</span>
            </div>
          ))}
          {!(s.journal ?? []).length ? <p className="dim" style={{ fontSize: 12, padding: 12 }}>The journal is empty for this range.</p> : null}
        </div>
      </div>
    </div>
  );
}
