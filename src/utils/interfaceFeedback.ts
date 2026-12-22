import { isMenuClickTarget } from './menuPresentation';

// Ability controls already have their own action sounds, including keyboard input.
const combatActionSelector = '.battle-actions, .mobile-combat-controls, .battle-party, .battle-party-mobile, .battle-special';
const controlSelector = 'button, summary, input[type="checkbox"], input[type="radio"]';
export type InterfaceCue = 'click' | 'confirm' | 'cancel';

export function installInterfaceFeedback(root: Document, play: (cue: InterfaceCue) => void) {
  const onClick = (event: MouseEvent) => {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const control = event.target.closest<HTMLElement>(controlSelector);
    if (!control || control.closest('[inert], [aria-disabled="true"], ' + combatActionSelector)) return;
    if (isMenuClickTarget(true, control.matches(':disabled'), control.getAttribute('aria-disabled'))) {
      const cue = control.dataset.feedbackCue;
      play(cue === 'confirm' || cue === 'cancel' ? cue : 'click');
    }
  };
  const onChange = (event: Event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.matches('select, input[type="range"]')
      && !event.target.closest('[inert], [aria-disabled="true"]')
      && !event.target.matches(':disabled')) play('click');
  };
  root.addEventListener('click', onClick, true);
  root.addEventListener('change', onChange, true);
  return () => {
    root.removeEventListener('click', onClick, true);
    root.removeEventListener('change', onChange, true);
  };
}
