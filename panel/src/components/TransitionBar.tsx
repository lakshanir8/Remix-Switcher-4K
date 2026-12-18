import { useEffect, useState } from 'react';
import { DURATION_STEPS, TRANSITION_KINDS } from '../engine/wire';
import { command, usePanel } from '../state/store';

export function TransitionBar() {
  const s = usePanel();
  const t = s.state?.transition;
  const locked = s.conn.status !== 'live' || !t;
  const [tbar, setTbar] = useState(t?.tbar ?? 0);

  useEffect(() => {
    setTbar(t?.tbar ?? 0);
  }, [t?.tbar]);

  const take = async (kind: 'cut' | 'auto') => {
    if (!t) return;
    if (kind === 'cut') {
      // One call, one button: the engine cuts and restores the selected transition.
      await command('transition.cut', {});
      return;
    }
    await command('transition.trigger', {});
  };

  const kinds = t ? Array.from(new Set([...TRANSITION_KINDS, t.kind])) : [];

  return (
    <div className="transition-bar">
      <button type="button" className="take cut" onClick={() => void take('cut')} disabled={locked} aria-label="Cut to preview">
        CUT
        <span className="k">Take with the cut transition</span>
      </button>
      <button type="button" className="take auto" onClick={() => void take('auto')} disabled={locked} aria-label="Take using the selected transition">
        TAKE
        <span className="k">{t ? `${t.kind} · ${t.durationMs} ms` : 'Transition'}</span>
      </button>

      <div className="row">
        {s.presets.length ? (
          <div className="seg" role="group" aria-label="Transition presets">
            {s.presets
              .filter((p) => p.available)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="seg-item"
                  aria-pressed={t?.kind === p.kind}
                  disabled={locked}
                  title={`${p.name} · ${p.kind} · ${p.durationMs} ms`}
                  onClick={() => void command('transition.setPreset', { presetId: p.id })}
                >
                  {p.name}
                </button>
              ))}
          </div>
        ) : (
          <div className="seg" role="group" aria-label="Transition kind">
            {kinds.map((kind) => (
              <button
                key={kind}
                type="button"
                className="seg-item"
                aria-pressed={t?.kind === kind}
                disabled={locked}
                onClick={() => void command('transition.set', { kind: kind ?? 'fade' })}
              >
                {kind ?? 'fade'}
              </button>
            ))}
          </div>
        )}
      </div>
      {s.presets.some((p) => !p.available) ? (
        <p className="dim" style={{ fontSize: 11, gridColumn: '1 / -1' }}>
          Not on this machine: {s.presets.filter((p) => !p.available).map((p) => p.name).join(', ')}
        </p>
      ) : null}

      <div className="row">
        <div className="duration">
          <button
            type="button"
            className="btn sq"
            aria-label="Shorter transition"
            disabled={locked}
            onClick={() => {
              const i = DURATION_STEPS.indexOf((t?.durationMs ?? 500) as (typeof DURATION_STEPS)[number]);
              const next = DURATION_STEPS[Math.max(0, (i < 0 ? 2 : i) - 1)];
              void command('transition.setDuration', { durationMs: next });
            }}
          >
            -
          </button>
          <span className="val mono">{t ? `${t.durationMs} ms` : '--'}</span>
          <button
            type="button"
            className="btn sq"
            aria-label="Longer transition"
            disabled={locked}
            onClick={() => {
              const i = DURATION_STEPS.indexOf((t?.durationMs ?? 500) as (typeof DURATION_STEPS)[number]);
              const next = DURATION_STEPS[Math.min(DURATION_STEPS.length - 1, (i < 0 ? 2 : i) + 1)];
              void command('transition.setDuration', { durationMs: next });
            }}
          >
            +
          </button>
        </div>
        <button
          type="button"
          className={`btn ${t?.fadeToBlack ? 'pgm' : ''}`}
          aria-pressed={!!t?.fadeToBlack}
          disabled={locked}
          onClick={() => void command('transition.fadeToBlack', { enabled: !t?.fadeToBlack })}
        >
          Fade to black
        </button>
      </div>

      <div className="row">
        <label htmlFor="tbar" style={{ fontSize: 11, color: 'var(--dim)', whiteSpace: 'nowrap' }}>
          T-bar
        </label>
        <input
          id="tbar"
          className="fader"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={tbar}
          disabled={locked}
          aria-label="Transition bar position"
          onChange={(e) => setTbar(Number(e.target.value))}
          onPointerUp={() => void command('transition.setTbar', { position: tbar })}
          onKeyUp={() => void command('transition.setTbar', { position: tbar })}
        />
        <span className="mono dim" style={{ fontSize: 11, minWidth: 34, textAlign: 'right' }}>{Math.round(tbar * 100)}%</span>
      </div>
    </div>
  );
}
