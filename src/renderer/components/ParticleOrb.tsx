import { useEffect, useRef } from 'react';
import { useMediaQuery } from '../lib/useMediaQuery';

/**
 * The Start page's orb: a slowly turning sphere of points, with ribbons of
 * light drifting across its surface and a bright rim.
 *
 * Drawn on a 2D canvas, in the theme's own colours (read from the CSS
 * tokens). The ribbons are the contour lines of two slowly moving wave fields
 * on the sphere, so they flow and fold without any stored animation.
 *
 * It answers the mouse, gently: the sphere leans a little toward the pointer
 * and the side facing it brightens, easing back when the pointer leaves.
 *
 * Cheap by design: about two thousand points drawn in a handful of batches.
 * It stops while the page is hidden or scrolled out of view, and with Reduce
 * Motion on it draws one still frame.
 */

const POINTS = 7000;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Alpha steps: points are batched by brightness so each batch is one fill style. */
const LEVELS = 14;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function token(name: string, fallback: Rgb): Rgb {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  return fallback;
}

const rgba = (c: Rgb, a: number) => `rgba(${c.r},${c.g},${c.b},${a})`;

/** 0 far from a contour line of the field, rising to 1 on it. */
function band(f: number, width: number): number {
  const d = Math.abs(f) / width;
  return d >= 1 ? 0 : 1 - d * d * (3 - 2 * d);
}

export function ParticleOrb({ className = '' }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;

    const base = token('--color-accent', { r: 139, g: 92, b: 246 });
    const glow = token('--color-accent-soft', { r: 167, g: 139, b: 250 });
    const cool = token('--color-ws-blue', { r: 75, g: 157, b: 255 });

    // Points spread evenly over the unit sphere (a Fibonacci lattice).
    const px = new Float32Array(POINTS);
    const py = new Float32Array(POINTS);
    const pz = new Float32Array(POINTS);
    for (let i = 0; i < POINTS; i += 1) {
      const y = 1 - (2 * (i + 0.5)) / POINTS;
      const r = Math.sqrt(1 - y * y);
      px[i] = Math.cos(i * GOLDEN) * r;
      py[i] = y;
      pz[i] = Math.sin(i * GOLDEN) * r;
    }

    // Batches: [colour][level] → flat list of x, y, size.
    const batches: number[][][] = [0, 1, 2].map(() => Array.from({ length: LEVELS }, () => []));
    const colours = [base, glow, cool];

    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    // Where the pointer is, relative to the orb, eased toward its target each frame.
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

    const draw = (t: number) => {
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.4;
      if (R <= 0) return;

      // Halo behind the sphere.
      const halo = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.45);
      halo.addColorStop(0, rgba(base, 0.22));
      halo.addColorStop(0.6, rgba(base, 0.07));
      halo.addColorStop(1, rgba(base, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = 'lighter';

      // Rim light.
      ctx.save();
      ctx.shadowColor = rgba(cool, 0.9);
      ctx.shadowBlur = R * 0.12;
      ctx.strokeStyle = rgba(glow, 0.5);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const spin = t * 0.00011 + pointer.x * 0.3;
      const cs = Math.cos(spin);
      const sn = Math.sin(spin);
      const tilt = 0.38 + pointer.y * 0.2;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const a = t * 0.00023;
      const b = t * 0.00017;

      for (const set of batches) for (const list of set) list.length = 0;

      for (let i = 0; i < POINTS; i += 1) {
        const x0 = px[i];
        const y0 = py[i];
        const z0 = pz[i];

        // Two drifting wave fields on the surface; their zero lines are the ribbons.
        const f1 =
          Math.sin(3.1 * x0 + 1.9 * Math.sin(2.3 * y0 + a) + a * 1.3) * Math.cos(2.2 * z0 - b);
        const f2 =
          Math.sin(2.7 * z0 - 1.6 * Math.cos(2.1 * x0 - b * 1.4) - b) +
          0.6 * Math.sin(3.4 * y0 + a);
        const ribbon = Math.max(band(f1, 0.11), band(f2, 0.085) * 0.9);

        // Turn about the vertical axis, then tip toward the viewer.
        const x1 = x0 * cs + z0 * sn;
        const z1 = -x0 * sn + z0 * cs;
        const y2 = y0 * ct - z1 * st;
        const z2 = y0 * st + z1 * ct;

        const front = z2 > 0;
        const rim = Math.pow(1 - Math.abs(z2), 3);
        let alpha = (front ? 0.11 : 0.05) + rim * 0.45 + ribbon * (front ? 1 : 0.45);
        // Quieter across the middle band, where the wordmark and tagline sit.
        if (front) alpha *= 0.35 + 0.65 * Math.min(1, Math.abs(y2 - 0.08) / 0.42);
        // The side facing the pointer glows a little brighter.
        const facing = x1 * pointer.x + y2 * pointer.y;
        if (facing > 0) alpha *= 1 + facing * 0.6;
        alpha = Math.min(1, alpha);
        const level = Math.min(LEVELS - 1, Math.floor(alpha * LEVELS));
        if (level === 0) continue;

        const colour = ribbon > 0.35 ? 1 : rim > 0.45 ? 2 : 0;
        const size = (ribbon > 0.35 ? 1 + ribbon * 0.7 : 0.85) * (front ? 1 : 0.8);
        const list = batches[colour][level];
        list.push(cx + x1 * R, cy + y2 * R, size);
      }

      for (let c = 0; c < 3; c += 1) {
        for (let l = 1; l < LEVELS; l += 1) {
          const list = batches[c][l];
          if (list.length === 0) continue;
          ctx.fillStyle = rgba(colours[c], (l + 0.5) / LEVELS);
          for (let k = 0; k < list.length; k += 3) {
            const s = list[k + 2];
            ctx.fillRect(list[k] - s / 2, list[k + 1] - s / 2, s, s);
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    };

    if (still) {
      draw(42_000);
      return () => ro.disconnect();
    }

    // Run only while visible: on screen and the window not hidden.
    let frame = 0;
    let onScreen = true;
    const start = performance.now() - 42_000;
    const loop = (now: number) => {
      draw(now - start);
      frame = requestAnimationFrame(loop);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (onScreen && !document.hidden) frame = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const reach = Math.max(1, Math.min(r.width, r.height));
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      pointer.tx = clamp((e.clientX - (r.left + r.width / 2)) / reach);
      pointer.ty = clamp((e.clientY - (r.top + r.height / 2)) / reach);
    };
    const onLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };
    window.addEventListener('pointermove', onMove);
    document.documentElement.addEventListener('pointerleave', onLeave);

    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      run();
    });
    io.observe(el);
    document.addEventListener('visibilitychange', run);
    run();

    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [still]);

  return <canvas ref={canvas} aria-hidden className={className} />;
}
