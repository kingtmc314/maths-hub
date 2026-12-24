import { useEffect, useRef } from 'react';

/**
 * Canvas with device-pixel-ratio scaling, ResizeObserver sizing and a
 * requestAnimationFrame loop. `draw(ctx, width, height, timeSeconds)` receives
 * CSS-pixel dimensions; the context is already scaled by the DPR.
 */
export function useCanvas(draw, deps = [], { animate = false } = {}) {
  const canvasRef = useRef(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const dirtyRef = useRef(true);
  const animateRef = useRef(animate);
  animateRef.current = animate;

  useEffect(() => {
    dirtyRef.current = true;
  }, deps);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let raf = 0;
    let w = 1;
    let h = 1;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dirtyRef.current = true;
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        dirtyRef.current = true;
      });
    }

    const loop = (ts) => {
      if (!document.hidden && (animateRef.current || dirtyRef.current)) {
        dirtyRef.current = false;
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        try {
          drawRef.current(ctx, w, h, ts / 1000);
        } catch (err) {
          // A drawing error must not kill the loop; surface it in dev tools.
          console.error('[canvas]', err);
        }
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onVisibility = () => {
      dirtyRef.current = true;
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return canvasRef;
}
