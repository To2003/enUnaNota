/**
 * A small confetti burst on a throwaway canvas. Our own palette, no dependency, gone in ~2.5 s.
 * Skipped entirely with prefers-reduced-motion.
 */
const COLORS = ['#ec4899', '#a78bfa', '#a3e635', '#fbbf24', '#ede6f7', '#7c3aed'];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vr: number;
  color: string;
  shape: 0 | 1;
}

export function confetti({
  x = 0.5,
  y = 0.45,
  count = 120,
  spread = 1,
  power = 1,
}: {
  /** Origin as a fraction of the viewport. */
  x?: number;
  y?: number;
  count?: number;
  spread?: number;
  power?: number;
} = {}): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '60',
  });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas.remove();
  ctx.scale(dpr, dpr);

  const scale = Math.max(0.7, Math.min(w, h) / 700);
  const pieces: Piece[] = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9 * spread;
    const speed = (7 + Math.random() * 9) * power * scale;
    return {
      x: x * w,
      y: y * h,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: (6 + Math.random() * 7) * scale,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.35,
      color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
      shape: Math.random() < 0.7 ? 0 : 1,
    };
  });

  const start = performance.now();
  const life = 2600;
  const tick = (t: number) => {
    const age = t - start;
    ctx.clearRect(0, 0, w, h);
    const fade = Math.max(0, 1 - Math.max(0, age - life * 0.6) / (life * 0.4));
    for (const p of pieces) {
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.28 * scale;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 0) {
        // Flip in 3D-ish by squashing one axis with the rotation.
        ctx.fillRect(
          -p.size / 2,
          -p.size / 4,
          p.size,
          (p.size / 2) * Math.abs(Math.cos(p.rot * 2)),
        );
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (age < life) requestAnimationFrame(tick);
    else canvas.remove();
  };
  requestAnimationFrame(tick);
}
