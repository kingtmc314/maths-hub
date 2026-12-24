import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/** Read at render and before a timer tick, including before effects have run. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(QUERY).matches
    : false;
}

/**
 * Refresh on preference changes and synchronously stop an active player when
 * reduced motion is enabled. The callback should have a stable identity.
 */
export function useReducedMotion(onStop?: (playing: false) => void): boolean {
  // The state is only a revision trigger; reading matchMedia during render
  // also gives the correct initial value before effects subscribe.
  const [, setRevision] = useState(false);
  const reduced = prefersReducedMotion();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(QUERY);
    const update = () => {
      if (media.matches) onStop?.(false);
      setRevision(previous => !previous);
    };
    // Close the gap between the render-time read and subscription.
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', update);
      update();
      return () => media.removeEventListener('change', update);
    }
    if (typeof media.addListener === 'function') {
      media.addListener(update);
      update();
      return () => media.removeListener(update);
    }
    update();
  }, [onStop]);

  return reduced;
}
