// Some embedded WebViews provide the original MediaQueryList listener API only.
// Motion's listener expects the modern API, including on its first render.
export function installMediaQueryCompatibility(host: Pick<Window, 'matchMedia'>) {
  if (typeof host.matchMedia !== 'function') return;
  const original = host.matchMedia.bind(host);
  if (typeof original('(prefers-reduced-motion)').addEventListener === 'function') return;
  host.matchMedia = query => {
    const result = original(query);
    if (typeof result.addEventListener !== 'function') {
      Object.defineProperties(result, {
        addEventListener: { value: (type: string, listener: (event: MediaQueryListEvent) => void) => {
          if (type === 'change') result.addListener?.(listener);
        }, configurable: true },
        removeEventListener: { value: (type: string, listener: (event: MediaQueryListEvent) => void) => {
          if (type === 'change') result.removeListener?.(listener);
        }, configurable: true },
      });
    }
    return result;
  };
}
