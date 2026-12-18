import { Monitor, Moon, ShieldAlert, Sun, Wifi, WifiOff } from 'lucide-react';
import { setTheme, setView, usePanel, type ThemePref, type ViewKey } from '../state/store';
import { version } from '../version';

const VIEWS: { key: ViewKey; label: string }[] = [
  { key: 'control', label: 'Control' },
  { key: 'multiview', label: 'Multiview' },
  { key: 'audio', label: 'Audio' },
  { key: 'graphics', label: 'Graphics' },
  { key: 'output', label: 'Output' },
  { key: 'show', label: 'Show' },
];

const NEXT_THEME: Record<ThemePref, ThemePref> = { system: 'light', light: 'dark', dark: 'system' };
const THEME_LABEL: Record<ThemePref, string> = {
  system: 'Appearance: follow system. Switch to light',
  light: 'Appearance: light. Switch to dark',
  dark: 'Appearance: dark. Follow system',
};

function ThemeIcon({ pref }: { pref: ThemePref }) {
  const Icon = pref === 'light' ? Sun : pref === 'dark' ? Moon : Monitor;
  return (
    <span className="theme-ico" key={pref}>
      <Icon size={20} aria-hidden="true" />
    </span>
  );
}

export function TopBar() {
  const s = usePanel();
  const status = s.conn.status;
  const live = status === 'live';
  const stale = status === 'stale';
  const health = s.state?.health;
  const degraded = live && health ? !health.ok : false;
  const isMock = (s.state?.engine.version ?? '').includes('mock');

  return (
    <header className="topbar">
      <div className="brand">
        <img src="/logo.svg" alt="" width={26} height={26} />
        <div className="brand-txt">
          <span className="brand-name">Remux UltraHD</span>
          <span className="brand-sub">Panel {version}</span>
        </div>
      </div>

      <nav className="nav" aria-label="Panel sections">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            className="nav-pill"
            aria-current={s.view === v.key ? 'page' : undefined}
            onClick={() => setView(v.key)}
          >
            {v.label}
          </button>
        ))}
      </nav>

      <div className="topbar-right">
        <span
          className={`chip ${live && !degraded ? 'is-live' : degraded ? 'is-stale' : stale ? 'is-stale' : 'is-off'}`}
          title={s.conn.detail}
        >
          {live ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
          <span className="dot" aria-hidden="true" />
          {live
            ? degraded
              ? 'Engine degraded'
              : 'Engine ok'
            : status === 'unauthorized'
              ? 'Token required'
              : stale
                ? 'Engine stale'
                : status === 'connecting'
                  ? 'Connecting'
                  : 'Engine offline'}
        </span>
        {degraded ? (
          <span className="chip is-stale" title={(health?.reasons ?? []).join(', ')}>
            <ShieldAlert size={13} aria-hidden="true" />
            {(health?.reasons ?? []).length}
          </span>
        ) : null}
        {isMock ? <span className="chip is-mock">Dev mock</span> : null}
        <button
          type="button"
          className="iconbtn"
          aria-label={THEME_LABEL[s.theme]}
          title={THEME_LABEL[s.theme]}
          onClick={() => setTheme(NEXT_THEME[s.theme])}
        >
          <ThemeIcon pref={s.theme} />
        </button>
      </div>
    </header>
  );
}
