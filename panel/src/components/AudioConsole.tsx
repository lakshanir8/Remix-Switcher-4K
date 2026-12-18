import { useEffect, useState } from 'react';
import type { AudioChannel } from '../engine/contract';
import { command, controlsLocked, sourceById, usePanel } from '../state/store';
import { fmtDb } from '../state/format';
import { Meter } from './ui';

function TrackRow({ track, name, compact }: { track: AudioChannel; name: string; compact: boolean }) {
  const s = usePanel();
  const locked = controlsLocked(s);
  const volumeDb = track.volumeDb ?? 0;
  const sourceId = track.sourceId ?? '';
  const delayMs = track.delayMs ?? 0;
  const [val, setVal] = useState(volumeDb);
  const [dragging, setDragging] = useState(false);
  const [delay, setDelay] = useState(String(track.delayMs));

  useEffect(() => {
    if (!dragging) setVal(volumeDb);
  }, [volumeDb, dragging]);
  useEffect(() => setDelay(String(delayMs)), [delayMs]);

  const commit = () => {
    setDragging(false);
    if (Math.abs(val - volumeDb) > 0.01) void command('source.audio.setVolume', { sourceId, volumeDb: val });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 0', borderTop: '1px solid var(--line)' }}>
      <div className="audio-row" style={compact ? { gridTemplateColumns: 'minmax(0,1fr) minmax(84px,1fr) auto auto' } : undefined}>
        <div className="an">
          <b>{name}</b>
          <span>{track.afv ? 'AFV' : 'always audible'}{compact ? ` · ${fmtDb(volumeDb)} dB` : ''}</span>
        </div>
        <div className="meter-wrap">
          <Meter db={track.muted ? -100 : track.peakDb ?? -100} />
          {compact ? null : <span className="db mono">{fmtDb(volumeDb)}</span>}
        </div>
        <button
          type="button"
          className="mute afv"
          aria-pressed={!!track.afv}
          aria-label={`${track.afv ? 'Turn off' : 'Turn on'} audio follows video for ${name}`}
          disabled={locked}
          onClick={() => void command('source.audio.setAfv', { sourceId, afv: !track.afv })}
        >
          AFV
        </button>
        <button
          type="button"
          className="mute"
          aria-pressed={!!track.muted}
          aria-label={`${track.muted ? 'Unmute' : 'Mute'} ${name}`}
          disabled={locked}
          onClick={() => void command('source.audio.setMute', { sourceId, muted: !track.muted })}
        >
          {track.muted ? 'MUTED' : 'MUTE'}
        </button>
      </div>
      {compact ? null : (
        <>
          <input
            className="fader"
            type="range"
            min={-60}
            max={6}
            step={0.5}
            value={val}
            disabled={locked}
            aria-label={`${name} volume in decibels`}
            onChange={(e) => {
              setDragging(true);
              setVal(Number(e.target.value));
            }}
            onPointerUp={commit}
            onTouchEnd={commit}
            onKeyUp={commit}
            onBlur={commit}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor={`delay-${sourceId}`} style={{ fontSize: 11, color: 'var(--dim)', flex: '0 0 auto' }}>
              Lip-sync delay
            </label>
            <input
              id={`delay-${sourceId}`}
              className="input"
              style={{ maxWidth: 120 }}
              inputMode="numeric"
              value={delay}
              disabled={locked}
              onChange={(e) => setDelay(e.target.value.replace(/[^0-9-]/g, ''))}
              onBlur={() => {
                const n = Number(delay);
                if (Number.isFinite(n) && n !== delayMs) void command('source.audio.setDelay', { sourceId, delayMs: Math.round(n) });
              }}
            />
            <span className="dim" style={{ fontSize: 11 }}>ms</span>
          </div>
        </>
      )}
    </div>
  );
}

function MasterRow({ value, disabled, compact }: { value: number; disabled: boolean; compact: boolean }) {
  const [val, setVal] = useState(value);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!dragging) setVal(value);
  }, [value, dragging]);
  const commit = () => {
    setDragging(false);
    if (Math.abs(val - value) > 0.01) void command('audio.setMaster', { volumeDb: val });
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
        <span style={{ fontWeight: 600 }}>Master</span>
        <span className="dim" style={{ fontSize: 11 }}>moves every source fader</span>
        <span className="mono" style={{ marginLeft: 'auto' }}>{fmtDb(val)} dB</span>
      </div>
      {compact ? null : (
        <input
          className="fader"
          type="range"
          min={-60}
          max={6}
          step={0.5}
          value={val}
          disabled={disabled}
          aria-label="Master level in decibels"
          onChange={(e) => {
            setDragging(true);
            setVal(Number(e.target.value));
          }}
          onPointerUp={commit}
          onTouchEnd={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
      )}
    </div>
  );
}

export function AudioConsole({ compact = false }: { compact?: boolean }) {
  const s = usePanel();
  const a = s.state?.audio;
  if (!a) return <p className="dim" style={{ fontSize: 12 }}>Waiting for the engine's audio state.</p>;
  const all = a.tracks ?? [];
  const tracks = compact ? all.slice(0, 4) : all;
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {tracks.map((t) => (
        <TrackRow key={t.sourceId ?? ''} track={t} name={sourceById(s.state, t.sourceId)?.name ?? t.sourceId ?? ''} compact={compact} />
      ))}
      <MasterRow value={a.masterDb ?? 0} disabled={controlsLocked(s)} compact={compact} />
      {!tracks.length ? <p className="dim" style={{ fontSize: 12, paddingTop: 8 }}>The engine reports no audio tracks.</p> : null}
    </div>
  );
}
