import { useEffect } from 'react';
import { useStore, THEMES } from './store';
import { Main } from './components/Main';
import Studio from './components/Studio';
import { Launcher } from './components/Launcher';
export function App() {
  const { launched, theme, connect } = useStore();
  useEffect(() => { connect(); }, [connect]);
  useEffect(() => { document.documentElement.dataset.theme = THEMES[theme][0]; }, [theme]);
  const classic = new URLSearchParams(location.search).get('ui') === 'classic';
  return launched ? (classic ? <Main /> : <Studio />) : <Launcher />;
}
