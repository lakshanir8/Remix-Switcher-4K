import { useEffect, useState } from 'react';
import type { Graphic } from '../engine/contract';
import { command, controlsLocked, usePanel } from '../state/store';

function label(key: string): string {
  return key.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function GraphicCard({ g, compact }: { g: Graphic; compact: boolean }) {
  const s = usePanel();
  const key = g.key ?? g.id ?? '';
  const locked = controlsLocked(s);
  const [data, setData] = useState<Record<string, unknown>>(g.data ?? {});
  const isTicker = key.includes('ticker');

  useEffect(() => setData(g.data ?? {}), [g.data]);

  const fields = Object.entries(data).filter(([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean');

  return (
    <div className="gfx-card">
      <div className="top">
        <b>{label(key)}</b>
        <span className="spacer" />
        <span className={`state-tag ${g.state === 'in' ? 'live' : g.state === 'error' ? 'cued' : ''}`}>{g.state}</span>
      </div>
      {!compact && fields.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {fields.map(([k, v]) => (
            <div className="field" key={k}>
              <label htmlFor={`${key}-${k}`}>{label(k)}</label>
              <input
                id={`${key}-${k}`}
                className="input"
                value={String(data[k] ?? '')}
                disabled={locked}
                onChange={(e) => setData((d) => ({ ...d, [k]: e.target.value }))}
                onBlur={(e) => {
                  if (isTicker && k === 'text') {
                    void command('graphics.ticker.set', { text: e.target.value, active: g.state === 'in' });
                  } else {
                    void command('graphics.update', { key, data: { ...data, [k]: e.target.value } });
                  }
                }}
              />
            </div>
          ))}
        </div>
      ) : null}
      <div className="gfx-actions">
        <button
          type="button"
          className="btn primary"
          disabled={locked || g.state === 'in'}
          onClick={() =>
            isTicker
              ? void command('graphics.ticker.set', { text: String(data.text ?? ''), active: true })
              : void command('graphics.trigger', { key })
          }
        >
          {g.state === 'in' ? 'On air' : 'Fire'}
        </button>
        <button
          type="button"
          className="btn"
          disabled={locked || g.state === 'off'}
          onClick={() =>
            isTicker
              ? void command('graphics.ticker.set', { text: String(data.text ?? ''), active: false })
              : void command('graphics.clear', { key })
          }
        >
          Clear
        </button>
      </div>
    </div>
  );
}

export function GraphicsPanel({ compact = false }: { compact?: boolean }) {
  const s = usePanel();
  const graphics = s.state?.graphics ?? [];
  if (!graphics.length) return <p className="dim" style={{ fontSize: 12 }}>The engine reports no graphics.</p>;
  const shown = compact ? graphics.slice(0, 3) : graphics;
  return <div className="gfx-grid">{shown.map((g) => <GraphicCard key={g.id ?? g.key} g={g} compact={compact} />)}</div>;
}
