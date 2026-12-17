import { useEffect, useState } from 'react';
import { Circle, Square, Zap } from 'lucide-react';
import { command, controlsLocked, guarded, sourceById, usePanel } from '../state/store';
import { fmtBytes, fmtDuration, fmtElapsed } from '../state/format';

function useElapsed(startedAt: string | null | undefined, running: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [running]);
  if (!startedAt) return 0;
  return Math.max(0, now - Date.parse(startedAt));
}

function RecordCard() {
  const s = usePanel();
  const rec = s.state?.recording;
  const locked = controlsLocked(s);
  const segments = rec?.segments ?? [];
  const writing = segments.find((seg) => seg.state === 'writing') ?? null;
  const elapsed = useElapsed(writing?.startedAt, !!rec?.active && !!writing);
  const active = !!rec?.active;
  const iso = (rec?.iso ?? []).filter((i) => i.active);

  return (
    <div className="out-card">
      <div className="out-head">
        <Circle size={14} aria-hidden="true" style={{ color: active ? 'var(--pgm)' : 'var(--dim)', fill: active ? 'var(--pgm)' : 'none' }} />
        <h3>Recording</h3>
        <span className="spacer" />
        <span className={`state-tag ${active ? 'live' : ''}`}>{active ? 'recording' : 'idle'}</span>
      </div>
      <div className="big-clock mono">{fmtElapsed(elapsed)}</div>
      <dl className="kv">
        <dt>Segments</dt>
        <dd>{rec ? `${segments.length} × ${rec.segmentSeconds ?? 0}s, ${rec.format ?? 'format unknown'}` : '--'}</dd>
        <dt>Session dir</dt>
        <dd>{rec?.sessionDir ?? 'not opened'}</dd>
        <dt>ISO</dt>
        <dd>{iso.length ? iso.map((i) => sourceById(s.state, i.sourceId)?.name ?? i.sourceId).join(', ') : 'none'}</dd>
        <dt>Disk free</dt>
        <dd>
          {fmtBytes(rec?.diskFreeBytes)} {rec?.estimatedRemainingMinutes !== null && rec?.estimatedRemainingMinutes !== undefined ? `· ~${Math.round(rec.estimatedRemainingMinutes)} min left` : ''}
        </dd>
      </dl>
      {rec?.lastError ? <p style={{ fontSize: 12, color: 'var(--pgm)' }}>{rec.lastError}</p> : null}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          className={`btn ${active ? 'danger' : 'primary'} block`}
          disabled={locked}
          onClick={() =>
            active
              ? guarded(s, 'recording.stop', {}, 'Stop recording? The open segment closes and is remuxed to mp4.')
              : void command('recording.start', {})
          }
        >
          {active ? <Square size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
          {active ? 'Stop recording' : 'Start recording'}
        </button>
        <button
          type="button"
          className="btn sq"
          aria-label="Split the recording into a new segment"
          title="Split segment"
          disabled={locked || !active}
          onClick={() => void command('recording.split', {})}
        >
          <Zap size={18} aria-hidden="true" />
        </button>
      </div>
      {segments.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {segments.slice(-4).reverse().map((seg) => (
            <div key={`${seg.index}-${seg.path}`} style={{ display: 'flex', gap: 8, fontSize: 11, color: 'var(--dim)' }}>
              <span className="mono">#{seg.index ?? '--'}</span>
              <span className="mono">{seg.startedAt ? new Date(seg.startedAt).toLocaleTimeString() : '--'}</span>
              <span className="spacer" style={{ flex: 1 }} />
              <span>{fmtBytes(seg.bytes)}</span>
              <span>{seg.state}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function StreamCard() {
  const s = usePanel();
  const stream = s.state?.streaming;
  const locked = controlsLocked(s);
  const active = !!stream?.active;

  return (
    <div className="out-card">
      <div className="out-head">
        <Zap size={14} aria-hidden="true" style={{ color: active ? 'var(--pgm)' : 'var(--dim)' }} />
        <h3>Stream</h3>
        <span className="spacer" />
        <span className={`state-tag ${active ? 'live' : ''}`}>{active ? 'live' : 'idle'}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {(stream?.destinations ?? []).map((d) => (
          <div className="dest" key={d.id}>
            <span className="name">
              {d.name} <span className="dim" style={{ fontSize: 11 }}>{d.protocol}</span>
            </span>
            <span className={`state-tag ${d.state === 'live' ? 'live' : d.state === 'failed' ? 'cued' : ''}`}>{d.state ?? 'unknown'}</span>
            <span className="url">
              {d.bitrateKbps != null ? `${Math.round(d.bitrateKbps)} kbps` : 'no bitrate'} · {fmtDuration(d.uptimeMs ?? null)}
              {d.lastError ? ` · ${d.lastError}` : ''}
            </span>
          </div>
        ))}
        {!(stream?.destinations ?? []).length ? <p className="dim" style={{ fontSize: 12 }}>The engine reports no destinations.</p> : null}
      </div>
      <button
        type="button"
        className={`btn ${active ? 'danger' : 'primary'} block`}
        disabled={locked}
        onClick={() =>
          active
            ? guarded(s, 'streaming.stop', {}, 'Stop streaming? Every destination drops at once.')
            : guarded(s, 'streaming.start', {}, 'Start streaming to every destination the engine has configured?')
        }
      >
        {active ? 'Stop stream' : 'Start stream'}
      </button>
    </div>
  );
}

export function OutputPanel() {
  return (
    <div className="out-grid">
      <RecordCard />
      <StreamCard />
    </div>
  );
}
