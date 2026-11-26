import { useEffect, useRef } from 'react';

/**
 * HeroDotMatrix — lightweight 2D canvas background for the landing hero.
 *
 * Visual behavior (inspired by Workspaces Focus, adapted to Solarized/sage):
 *   - Grid of soft sage dots on cream (#FDF6E3) with gentle drift
 *   - ~7% of dots pulse Solarized orange (#CB4B16) to suggest active spaces
 *   - Subtle pointer parallax on mouse move
 *   - Respects `prefers-reduced-motion: reduce` (renders one static frame)
 *   - Includes a CSS radial-dot static fallback underneath
 */
export default function HeroDotMatrix() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dots = [];
    let rafId = null;

    // Smoothed pointer parallax offsets
    const pointer = { targetX: 0, targetY: 0, x: 0, y: 0 };

    const buildDots = () => {
      const gap = 28;
      const cols = Math.ceil(width / gap) + 2;
      const rows = Math.ceil(height / gap) + 2;
      const list = [];

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          // Deterministic pseudo-random seed per grid cell so dots stay stable on resize
          const hash = Math.sin(r * 127.1 + c * 311.7) * 43758.5453;
          const frac = hash - Math.floor(hash);
          const isOrange = frac > 0.93;
          list.push({
            baseX: c * gap,
            baseY: r * gap,
            phase: frac * Math.PI * 2,
            speed: 0.4 + (frac * 0.5),
            isOrange,
            radius: isOrange ? 2.6 : 1.7,
          });
        }
      }
      dots = list;
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildDots();
    };

    const drawFrame = (timeSec) => {
      ctx.clearRect(0, 0, width, height);

      // Ease pointer toward target
      pointer.x += (pointer.targetX - pointer.x) * 0.08;
      pointer.y += (pointer.targetY - pointer.y) * 0.08;

      for (let i = 0; i < dots.length; i += 1) {
        const d = dots[i];
        const driftX = reducedMotion ? 0 : Math.sin(timeSec * d.speed + d.phase) * 2.2;
        const driftY = reducedMotion ? 0 : Math.cos(timeSec * d.speed + d.phase) * 2.2;

        const x = d.baseX + driftX + pointer.x;
        const y = d.baseY + driftY + pointer.y;

        if (d.isOrange) {
          const pulse = reducedMotion
            ? 0.75
            : 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 1.8 + d.phase));
          ctx.fillStyle = `rgba(203, 75, 22, ${pulse.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, d.radius + (reducedMotion ? 0 : pulse * 0.9), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(156, 175, 136, 0.55)';
          ctx.beginPath();
          ctx.arc(x, y, d.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const handleMouseMove = (e) => {
      if (reducedMotion) return;
      const rect = canvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      pointer.targetX = -nx * 14;
      pointer.targetY = -ny * 10;
    };

    const handleMouseLeave = () => {
      pointer.targetX = 0;
      pointer.targetY = 0;
    };

    resize();
    window.addEventListener('resize', resize);
    const parent = canvas.parentElement;
    parent?.addEventListener('mousemove', handleMouseMove);
    parent?.addEventListener('mouseleave', handleMouseLeave);

    if (reducedMotion) {
      drawFrame(0);
    } else {
      const loop = (now) => {
        drawFrame(now / 1000);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      parent?.removeEventListener('mousemove', handleMouseMove);
      parent?.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{
        // Static CSS fallback when canvas is disabled or before first paint
        backgroundImage: 'radial-gradient(rgba(156, 175, 136, 0.32) 1.25px, transparent 1.25px)',
        backgroundSize: '28px 28px',
      }}
    >
      <canvas ref={canvasRef} className="h-full w-full block" />
      {/* Soft fade along bottom edge so the hero transitions cleanly */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-bg to-transparent" />
    </div>
  );
}
