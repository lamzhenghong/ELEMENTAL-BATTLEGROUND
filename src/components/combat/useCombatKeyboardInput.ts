import { useEffect, useLayoutEffect, useRef } from 'react';

export type CombatKeyCommand =
  | 'pause'
  | 'basic-attack'
  | 'ultimate'
  | 'special-ultimate'
  | 'skill'
  | 'dodge'
  | 'parry'
  | 'swap-0'
  | 'swap-1'
  | 'swap-2'
  | 'swap-3';

export const getCombatKeyCommand = (key: string): CombatKeyCommand | null => {
  switch (key.toLowerCase()) {
    case 'escape':
    case 'p':
      return 'pause';
    case 'j':
    case 'f':
      return 'basic-attack';
    case 'q':
      return 'ultimate';
    case 'z':
      return 'special-ultimate';
    case 'e':
      return 'skill';
    case ' ':
      return 'dodge';
    case 'c':
      return 'parry';
    case '1':
      return 'swap-0';
    case '2':
      return 'swap-1';
    case '3':
      return 'swap-2';
    case '4':
      return 'swap-3';
    default:
      return null;
  }
};

interface CombatKeyboardLoopState {
  battleStarted: boolean;
  isPaused: boolean;
  isGameOver: boolean;
  storyVictory: boolean;
  dungeonVictory: boolean;
  isUltCutsceneActive: boolean;
  countdownValue: number | null;
}

interface MutableCurrent<T> {
  current: T;
}

export interface UseCombatKeyboardInputOptions {
  loopStateRef: MutableCurrent<CombatKeyboardLoopState>;
  keyboardState: MutableCurrent<Record<string, boolean>>;
  onTogglePause: () => void;
  onBasicAttack: () => void;
  onUltimate: () => void;
  onSpecialUltimate: () => void;
  onElementalSkill: () => void;
  onDodge: () => void;
  onParry: () => void;
  onStopParry: () => void;
  onSwapPartyIndex: (index: number) => void;
}

export const useCombatKeyboardInput = (options: UseCombatKeyboardInputOptions) => {
  const latest = useRef(options);
  useLayoutEffect(() => { latest.current = options; });
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || target?.closest?.('input, select, textarea, dialog[open]')) return;
      const key = event.key.toLowerCase();
      const command = getCombatKeyCommand(key);
      const controls = latest.current;
      const state = controls.loopStateRef.current;
      if (!state.battleStarted || state.isGameOver || state.storyVictory || state.dungeonVictory) return;

      if (command === 'pause') {
        if (!event.repeat) controls.onTogglePause();
        return;
      }
      if (state.isPaused || state.isUltCutsceneActive || state.countdownValue !== null) return;
      if (command === 'dodge' || key.startsWith('arrow')) event.preventDefault();
      if (event.repeat && command !== 'basic-attack') return;
      controls.keyboardState.current[key] = true;
      switch (command) {
        case 'basic-attack': controls.onBasicAttack(); break;
        case 'ultimate': controls.onUltimate(); break;
        case 'special-ultimate': controls.onSpecialUltimate(); break;
        case 'skill': controls.onElementalSkill(); break;
        case 'dodge': controls.onDodge(); break;
        case 'parry': controls.onParry(); break;
        case 'swap-0': controls.onSwapPartyIndex(0); break;
        case 'swap-1': controls.onSwapPartyIndex(1); break;
        case 'swap-2': controls.onSwapPartyIndex(2); break;
        case 'swap-3': controls.onSwapPartyIndex(3); break;
      }
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      latest.current.keyboardState.current[key] = false;
      if (getCombatKeyCommand(key) === 'parry') latest.current.onStopParry();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);
};
