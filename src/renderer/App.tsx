import { BootScreen } from './components/BootScreen';
import { AlertBar } from './components/AlertBar';
import { useEffect } from 'react';
import { useStore, THEMES } from './store';
import { Main } from './components/Main';
import Studio from './components/Studio';
import { Monitor } from './components/Monitor';
import V2 from './components/V2';
import { Launcher } from './components/Launcher';
import { Shortcuts } from './shortcuts/useShortcuts';
export function App() {
  const { launched, theme, connect } = useStore();
  useEffect(() => { connect(); }, [connect]);
  useEffect(() => { document.documentElement.dataset.theme = THEMES[theme][0]; }, [theme]);
  const classic = new URLSearchParams(location.search).get('ui') === 'classic';
  const view = new URLSearchParams(location.search).get('view');
  if (view === 'preview' || view === 'program') return <Monitor kind={view} />;
  return launched ? <><Shortcuts /><AlertBar /><div className="soft-open">{['v2','v3'].includes(new URLSearchParams(location.search).get('ui') || localStorage.getItem('remix-ui') || '') ? <V2 v3={(new URLSearchParams(location.search).get('ui') || localStorage.getItem('remix-ui')) === 'v3'} /> : classic ? <Main /> : <Studio />}</div></> : <><Launcher /><BootScreen /></>;
}
