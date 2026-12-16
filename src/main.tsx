import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/jost/400.css';
import '@fontsource/jost/500.css';
import '@fontsource/jost/600.css';
import '@fontsource/source-serif-4/400.css';
import '@fontsource/source-serif-4/400-italic.css';
import '@fontsource/source-serif-4/600.css';
import './styles/global.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Dev builds only: hooks for the browser checks in e2e/ (switching scenes without tapping through Settings).
if (import.meta.env.DEV) {
  void Promise.all([import('./state/store'), import('./features/scene/backgrounds'), import('./features/previews/player')]).then(([store, bg, player]) => {
    (window as unknown as { __crate: unknown }).__crate = { useApp: store.useApp, setBackgroundVariant: bg.setBackgroundVariant, usePlayer: player.usePlayer };
  });
}
