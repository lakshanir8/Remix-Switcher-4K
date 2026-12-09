import { BootScreen } from './components/BootScreen';
import { AlertBar } from './components/AlertBar';
import { useEffect, useState } from 'react';
import { useStore, THEMES } from './store';
import { Main } from './components/Main';
import Studio from './components/Studio';
import { Monitor } from './components/Monitor';
import V2 from './components/V2';
import { Launcher } from './components/Launcher';
import { SetupWizard } from './components/SetupWizard';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import { Shortcuts } from './shortcuts/useShortcuts';
if (typeof document !== 'undefined' && localStorage.getItem('remix-touch') === '1') document.documentElement.classList.add('touch');
export function App() {
  const { launched, theme, connect } = useStore();
  const [setup, setSetup] = useState(() => new URLSearchParams(location.search).get('setup') === '1' || (localStorage.getItem('remix-setup-done') !== '1' && !navigator.webdriver && !/debug/.test(location.search)));
  useEffect(() => { connect(); }, [connect]);
  useEffect(() => { document.documentElement.dataset.theme = THEMES[theme][0]; }, [theme]);
  const classic = new URLSearchParams(location.search).get('ui') === 'classic';
  const view = new URLSearchParams(location.search).get('view');
  if (view === 'preview' || view === 'program') return <Monitor kind={view} />;
  if (!launched && setup) return <SetupWizard onDone={() => setSetup(false)} />;
  return launched ? <><Shortcuts /><AlertBar /><div className="soft-open">{['v2','v3'].includes(new URLSearchParams(location.search).get('ui') || localStorage.getItem('remix-ui') || 'v2') ? <V2 v3={(new URLSearchParams(location.search).get('ui') || localStorage.getItem('remix-ui')) === 'v3'} /> : classic ? <Main /> : <Studio />}</div></> : <><Launcher /><BootScreen /></>;
}
