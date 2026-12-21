import { useLayoutEffect, type RefObject } from 'react';

let overlayCount = 0;
let initialOverflow = '';
const dashboards = new Map<HTMLElement, { count: number; inert: boolean }>();

// Full-screen portals live beside the dashboard. Leave the rotation gate and
// device-save warning available, but don't let a Tab press activate hidden menus.
export function useGameOverlay(open: boolean, returnTo?: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (!open) return;
    const dashboard = document.querySelector<HTMLElement>('[data-menu-feedback]');
    // Portals using autoFocus can have already taken focus before layout effects run.
    const previous = returnTo?.current ?? document.activeElement;
    if (overlayCount++ === 0) initialOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (dashboard) {
      const state = dashboards.get(dashboard) ?? { count: 0, inert: dashboard.inert };
      state.count++;
      dashboards.set(dashboard, state);
      dashboard.inert = true;
    }
    return () => {
      if (--overlayCount === 0) document.body.style.overflow = initialOverflow;
      const state = dashboard && dashboards.get(dashboard);
      if (dashboard && state && --state.count === 0) {
        dashboard.inert = state.inert;
        dashboards.delete(dashboard);
      }
      if (previous instanceof HTMLElement && previous.isConnected && dashboard?.contains(previous) && !dashboard.inert) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open, returnTo]);
}
