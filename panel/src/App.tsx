import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { StatusStrip } from './components/StatusStrip';
import { Sheet, ToastNote } from './components/ui';
import { AudioView, ControlView, GraphicsView, MultiviewView, OutputView, ShowView } from './components/views';
import { applyTheme, command, controlsLocked, setView, startEngine, store, usePanel } from './state/store';

function LockBanner() {
  const s = usePanel();
  if (s.conn.status === 'live') return null;
  const stale = s.conn.status === 'stale';
  if (s.conn.status === 'unauthorized') {
    return (
      <div className="banner" role="alert">
        <AlertTriangle size={16} aria-hidden="true" />
        <span>The engine refused the token, so the panel stopped retrying. Controls are locked.</span>
        <button type="button" className="btn" style={{ marginLeft: 'auto' }} onClick={() => setView('show')}>
          Enter token
        </button>
      </div>
    );
  }
  return (
    <div className={`banner ${stale ? 'stale' : ''}`} role="status">
      <AlertTriangle size={16} aria-hidden="true" />
      <span>
        {stale
          ? `Engine state is stale (${s.conn.detail}). Controls are locked until the engine answers again.`
          : `Engine disconnected (${s.conn.detail}). Controls are locked; nothing is being sent.`}
      </span>
    </div>
  );
}

function MobileActions() {
  const s = usePanel();
  const locked = controlsLocked(s);
  return (
    <div className="actionbar">
      <button
        type="button"
        className="take cut"
        disabled={locked}
        onClick={() => void command('transition.cut', {})}
      >
        CUT
      </button>
      <button type="button" className="take auto" disabled={locked} onClick={() => void command('transition.trigger', {})}>
        TAKE
      </button>
    </div>
  );
}

export default function App() {
  const s = usePanel();

  useEffect(() => {
    startEngine();
    applyTheme(store.get().theme);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (store.get().theme === 'system') applyTheme('system');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    applyTheme(s.theme);
  }, [s.theme]);

  return (
    <div className="app" data-ready={s.state ? 'true' : 'false'} data-view={s.view}>
      <a className="skip" href="#main">
        Skip to the surface
      </a>
      <TopBar />
      <p className="sr" role="status" aria-live="polite">
        {s.state?.program.sceneName ? `Program: ${s.state.program.sceneName}` : ''}
      </p>
      <main className="main" id="main" tabIndex={-1}>
        <LockBanner />
        {s.view === 'control' ? <ControlView /> : null}
        {s.view === 'multiview' ? <MultiviewView /> : null}
        {s.view === 'audio' ? <AudioView /> : null}
        {s.view === 'graphics' ? <GraphicsView /> : null}
        {s.view === 'output' ? <OutputView /> : null}
        {s.view === 'show' ? <ShowView /> : null}
      </main>
      <MobileActions />
      <StatusStrip />
      <Sheet />
      <ToastNote />
    </div>
  );
}
