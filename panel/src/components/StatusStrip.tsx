import { usePanel } from '../state/store';
import { fmtAge } from '../state/format';
import { version } from '../version';

export function StatusStrip() {
  const s = usePanel();
  const procs = s.state?.processes ?? [];
  const health = s.state?.health;
  return (
    <footer className="statusbar">
      <span className="grp">
        <b>Panel {version}</b>
      </span>
      <span className="grp">
        Engine <b>{s.state?.engine.version ?? '--'}</b>
        {s.state?.engine.boundAddress ? <span className="mono">{s.state.engine.boundAddress}</span> : null}
      </span>
      <span className="grp">
        {procs.length
          ? procs.map((p) => (
              <span key={p.name} className="chip" style={{ minHeight: 22 }} title={`pid ${p.pid ?? '--'}, restarts ${p.restarts}${p.lastError ? `, ${p.lastError}` : ''}`}>
                <span
                  className="dot"
                  style={{ background: p.healthy ? 'var(--ok)' : p.state === 'failed' ? 'var(--pgm)' : 'var(--dim)' }}
                />
                {p.name}
              </span>
            ))
          : <span>Processes: not reported</span>}
      </span>
      <span className="grp" style={{ marginLeft: 'auto' }}>
        {health ? (health.ok ? 'healthy' : health.degraded ? `degraded (${(health.reasons ?? []).length})` : 'failing') : 'health unknown'} ·{' '}
        {s.state ? `v${s.state.stateVersion}` : 'no state'} · {s.state ? fmtAge(Date.now() - Date.parse(health?.checkedAt ?? new Date().toISOString())) : '--'}
      </span>
    </footer>
  );
}
