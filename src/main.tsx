import {lazy, StrictMode, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './components/ui/MenuPolish.css';
import './components/combat/CombatHud.css';
import './components/combat/BattleCinematic.css';
import { GAME_VERSION } from './config/gameVersion';

console.log(`RPG GAME: Version ${GAME_VERSION}`);

// Let the worker update on the next navigation. Never reload during play.
const CharacterKitTestPage = lazy(() => import('./components/CharacterKitTestPage.tsx'));
const isCharacterKitTestRoute = window.location.pathname === '/kit-test';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isCharacterKitTestRoute ? <Suspense fallback="Loading character kit..."><CharacterKitTestPage /></Suspense> : <App />}
  </StrictMode>,
);
