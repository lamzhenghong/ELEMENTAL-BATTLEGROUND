import { useLayoutEffect, type RefObject } from 'react';

// Full-screen portals live beside the dashboard. Leave the rotation gate and
// device-save warning available, but don't let a Tab press activate hidden menus.
export function useGameOverlay(open: boolean, returnTo?: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (!open) return;
    const dashboard = document.querySelector<HTMLElement>('[data-menu-feedback]');
    const overflow = document.body.style.overflow;
    // Portals using autoFocus can have already taken focus before layout effects run.
    const previous = returnTo?.current ?? document.activeElement;
    const wasInert = dashboard?.inert ?? false;
    document.body.style.overflow = 'hidden';
    if (dashboard) dashboard.inert = true;
    return () => {
      document.body.style.overflow = overflow;
      if (dashboard) dashboard.inert = wasInert;
      if (previous instanceof HTMLElement && previous.isConnected && dashboard?.contains(previous)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open, returnTo]);
}
