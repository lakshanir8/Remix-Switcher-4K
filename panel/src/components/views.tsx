import { engine, sourceById, usePanel } from '../state/store';
import { Monitors } from './Monitors';
import { SourcesDetail } from './Sources';
import { SceneGrid } from './Scenes';
import { TransitionBar } from './TransitionBar';
import { AudioConsole } from './AudioConsole';
import { GraphicsPanel } from './GraphicsPanel';
import { OutputPanel } from './OutputPanel';
import { ShowPanel } from './ShowPanel';
import { Panel, useFrameRev } from './ui';

function Tiles(_props: { cols?: number }) {
  const s = usePanel();
  const rev = useFrameRev(2000);
  const sources = s.state?.sources ?? [];
  const pgm = s.state?.program.sceneId ?? null;
  const pvw = s.state?.preview.sceneId ?? null;
  return (
    <div style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))' }}>
      {sources.map((src) => {
        const onPgm = src.id === pgm;
        const onPvw = src.id === pvw;
        return (
          <div
            key={src.id}
            style={{
              position: 'relative',
              aspectRatio: '16 / 9',
              borderRadius: 8,
              overflow: 'hidden',
              background: '#000',
              border: `1px solid ${onPgm ? 'var(--pgm)' : onPvw ? 'var(--pvw-fill)' : 'var(--line)'}`,
            }}
          >
            {src.online && engine() ? (
              <img src={engine()!.snapshotUrl(src.id, 480, rev)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div className="no-signal" style={{ position: 'absolute', inset: 0 }}>
                <span>{src.online ? src.name : 'No frames'}</span>
              </div>
            )}
            <span style={{ position: 'absolute', top: 4, left: 4, display: 'flex', gap: 3 }}>
              {onPgm ? <span className="tally-badge pgm">PGM</span> : null}
              {onPvw ? <span className="tally-badge pvw">PVW</span> : null}
            </span>
            <span
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                padding: '3px 6px',
                fontSize: 11,
                fontWeight: 600,
                color: '#fff',
                background: 'rgba(0,0,0,0.62)',
                whiteSpace: 'normal',
                overflowWrap: 'anywhere',
                lineHeight: 1.25,
              }}
            >
              {src.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function MultiviewStrip() {
  const s = usePanel();
  const count = s.state?.sources.length ?? 0;
  const cols = count > 9 ? 4 : count > 4 ? 3 : 2;
  return (
    <Panel title="Multiview" actions={<span className="dim" style={{ fontSize: 11 }}>{count} inputs · live tally</span>} className="multiview-panel">
      <Tiles cols={cols} />
    </Panel>
  );
}

export function ControlView() {
  return (
    <div className="view view-control">
      <div className="area-monitors">
        <Monitors />
      </div>
      <div className="area-transition">
        <TransitionBar />
      </div>
      <div className="area-sources">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Panel
            title="Scenes"
            className="sources-panel"
            actions={<span className="dim" style={{ fontSize: 11 }}>Tap sets preview</span>}
          >
            <SceneGrid />
          </Panel>
          <Panel title="Audio" className="audio-panel">
            <AudioConsole compact />
          </Panel>
        </div>
      </div>
      <div className="area-multiview">
        <MultiviewStrip />
      </div>
      <div className="area-side">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Panel title="Output" className="output-panel">
            <OutputPanel />
          </Panel>
          <Panel title="Graphics" className="gfx-panel">
            <GraphicsPanel compact />
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function MultiviewView() {
  const s = usePanel();
  const count = s.state?.sources.length ?? 0;
  const cols = count > 9 ? 4 : count > 4 ? 3 : 2;
  return (
    <div className="view">
      <div className="view-title">
        <h1>Multiview</h1>
        <p>Every input the engine reports, with measured state and live tally</p>
      </div>
      <Panel title="Multiview">
        <Tiles cols={cols} />
      </Panel>
      <Panel title="Sources">
        <SourcesDetail />
      </Panel>
    </div>
  );
}

export function AudioView() {
  return (
    <div className="view" style={{ maxWidth: 900 }}>
      <div className="view-title">
        <h1>Audio</h1>
        <p>Faders, mute, AFV and lip-sync per source, as the engine reports them</p>
      </div>
      <Panel title="Console">
        <AudioConsole />
      </Panel>
    </div>
  );
}

export function GraphicsView() {
  return (
    <div className="view" style={{ maxWidth: 1100 }}>
      <div className="view-title">
        <h1>Graphics</h1>
        <p>Each key is fired and cleared by the engine, and its state comes back from the engine</p>
      </div>
      <Panel title="Graphics keys">
        <GraphicsPanel />
      </Panel>
    </div>
  );
}

export function OutputView() {
  return (
    <div className="view" style={{ maxWidth: 1100 }}>
      <div className="view-title">
        <h1>Output</h1>
        <p>Recording with its segments and ISO paths, and every streaming destination</p>
      </div>
      <OutputPanel />
    </div>
  );
}

export function ShowView() {
  return (
    <div className="view" style={{ maxWidth: 900 }}>
      <div className="view-title">
        <h1>Show</h1>
        <p>Session, show file, supervised processes and the engine's journal</p>
      </div>
      <ShowPanel />
    </div>
  );
}
