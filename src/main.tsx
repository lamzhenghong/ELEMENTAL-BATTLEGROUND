import {lazy, StrictMode, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './components/ui/MenuPolish.css';
import './components/ui/AdventureMenus.css';
import './components/combat/CombatHud.css';
import './components/combat/BattleCinematic.css';
import './components/ui/ReleasePolish.css';
import { GAME_BUILD, GAME_VERSION } from './config/gameVersion';
import { getInitialScreen } from './utils/gameUpdate';
import { installMediaQueryCompatibility } from './utils/mediaQueryCompatibility';
import { installInterfaceFeedback } from './utils/interfaceFeedback';
import { AetheriaAudioEngine } from './utils/audio';

installMediaQueryCompatibility(window);
const disposeInterfaceFeedback = installInterfaceFeedback(document, cue => AetheriaAudioEngine.playClick(cue));
if (import.meta.hot) import.meta.hot.dispose(disposeInterfaceFeedback);
console.log(`Elemental Battleground v${GAME_VERSION} (${GAME_BUILD})`);

const CharacterKitTestPage = lazy(() => import('./components/CharacterKitTestPage.tsx'));
const isCharacterKitTestRoute = window.location.pathname === '/kit-test';
const initialScreen = isCharacterKitTestRoute ? 'menu' : getInitialScreen();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isCharacterKitTestRoute ? <Suspense fallback="Loading character kit..."><CharacterKitTestPage /></Suspense> : <App initialScreen={initialScreen} />}
  </StrictMode>,
);
