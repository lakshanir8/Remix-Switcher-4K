import { BootScreen } from './components/BootScreen';
import { useEffect } from 'react';
import { useStore, THEMES } from './store';
import { Main } from './components/Main';
import Studio from './components/Studio';
import { Monitor } from './components/Monitor';
import { Launcher } from './components/Launcher';
import { Striker, Simba } from './components/Console';
export function App() {
  const { launched, theme, connect, layout } = useStore();
  useEffect(() => { connect(); }, [connect]);
  useEffect(() => { document.documentElement.dataset.theme = THEMES[theme][0]; }, [theme]);
  const classic = new URLSearchParams(location.search).get('ui') === 'classic';
  const view = new URLSearchParams(location.search).get('view');
  if (view === 'preview' || view === 'program') return <Monitor kind={view} />;
  return launched ? <div className="soft-open">{layout === 'striker' ? <Striker /> : layout === 'simba' ? <Simba /> : classic ? <Main /> : <Studio />}</div> : <><Launcher /><BootScreen /></>;
}
