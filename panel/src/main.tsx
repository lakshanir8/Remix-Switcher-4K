import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { startEngine, stopEngine } from './state/store';
import './styles/app.css';

// Test hook, only with ?test=1: lets the walkthrough script drop the engine link
// without reaching into React internals. It exposes nothing but connect/disconnect.
if (new URLSearchParams(location.search).get('test') === '1') {
  (window as unknown as Record<string, unknown>).__panel = { startEngine, stopEngine };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
