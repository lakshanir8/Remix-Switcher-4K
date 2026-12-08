import { useEffect } from 'react';
import { useStore, THEMES } from './store';
import { Main } from './components/Main';
import { Launcher } from './components/Launcher';
export function App() {
  const { launched, theme, connect } = useStore();
  useEffect(() => { connect(); }, [connect]);
  useEffect(() => { document.documentElement.dataset.theme = THEMES[theme][0]; }, [theme]);
  return launched ? <Main /> : <Launcher />;
}
