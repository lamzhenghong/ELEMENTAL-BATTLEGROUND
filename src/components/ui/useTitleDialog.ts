import { useLayoutEffect, useRef } from 'react';
import { AetheriaAudioEngine } from '../../utils/audio';

const stack: HTMLElement[] = [];
const menuLocks = new Map<HTMLElement, { count: number; inert: boolean }>();

export function useTitleDialog(open: boolean, onClose?: () => void) {
  const ref = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const dialog: HTMLElement | null = ref.current;
    if (!open || !dialog) return;
    const previous = document.activeElement;
    const menu = document.querySelector<HTMLElement>('.aether-main-menu');
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]'))
      .filter(element => element.tabIndex >= 0 && element.getClientRects().length > 0 && !element.closest('[inert]'));
    stack.push(dialog);
    if (menu) {
      const lock = menuLocks.get(menu) ?? { count: 0, inert: menu.inert };
      lock.count++;
      menuLocks.set(menu, lock);
      menu.inert = true;
    }
    const warningVisible = () => Boolean(document.querySelector('dialog[open], [aria-labelledby="device-save-title"]'));
    const top = () => stack.at(-1) === dialog && !warningVisible();
    const focusFirst = () => (dialog.matches('[data-dialog-initial-focus]') ? dialog : dialog.querySelector<HTMLElement>('[data-dialog-initial-focus]') ?? controls()[0] ?? dialog).focus({ preventScroll: true });
    focusFirst();
    const onKeyDown = (event: KeyboardEvent) => {
      if (!top()) return;
      if (event.key === 'Escape') {
        if (!close.current) return;
        event.preventDefault();
        event.stopPropagation();
        AetheriaAudioEngine.playClick('cancel');
        close.current();
      } else if (event.key === 'Tab') {
        const items = controls();
        const index = items.indexOf(document.activeElement as HTMLElement);
        if (index < 0 || (event.shiftKey ? index === 0 : index === items.length - 1)) {
          event.preventDefault();
          (event.shiftKey ? items.at(-1) ?? dialog : items[0] ?? dialog).focus();
        }
      }
    };
    const onFocus = (event: FocusEvent) => {
      if (top() && event.target instanceof Node && !dialog.contains(event.target)) focusFirst();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocus);
      const wasTop = stack.at(-1) === dialog;
      const index = stack.indexOf(dialog);
      if (index >= 0) stack.splice(index, 1);
      const lock = menu && menuLocks.get(menu);
      if (menu && lock && --lock.count === 0) { menu.inert = lock.inert; menuLocks.delete(menu); }
      if (!wasTop) return;
      const parent = stack.at(-1);
      const restore = () => {
        if (stack.at(-1) !== parent || warningVisible()) return;
        if (previous instanceof HTMLElement && previous !== document.body && previous.isConnected && !previous.closest('[inert]') && (!parent || parent.contains(previous))) previous.focus({ preventScroll: true });
        else parent?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
      };
      restore();
      // Animated exits can remove the focused node after the layout cleanup.
      requestAnimationFrame(() => { if (document.activeElement === document.body || dialog.contains(document.activeElement)) restore(); });
    };
  }, [open]);
  return ref;
}
