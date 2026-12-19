'use client';
import { useEffect, useRef } from 'react';
import { audio } from '@/lib/audio/engine';

/** Bars from the Web Audio analyser. Idle state: a low, calm line. */
export function Visualizer({ className = '' }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const data = new Uint8Array(64);
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth * dpr;
      const h = el.clientHeight * dpr;
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      const an = audio.analyser;
      if (an) an.getByteFrequencyData(data);
      const bars = 32;
      const gap = w / bars;
      for (let i = 0; i < bars; i++) {
        const v = an ? (data[i + 2] ?? 0) / 255 : 0;
        const bh = Math.max(h * 0.04, v * h * 0.95);
        const grad = ctx.createLinearGradient(0, h, 0, h - bh);
        grad.addColorStop(0, '#7c3aed');
        grad.addColorStop(1, '#ec4899');
        ctx.fillStyle = grad;
        const x = i * gap + gap * 0.18;
        const bw = gap * 0.64;
        ctx.beginPath();
        ctx.roundRect(x, (h - bh) / 2, bw, bh, bw / 2);
        ctx.fill();
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    draw();
    const id = reduced ? setInterval(draw, 250) : null;
    return () => {
      cancelAnimationFrame(raf);
      if (id) clearInterval(id);
    };
  }, []);
  return <canvas ref={canvas} className={className} aria-hidden />;
}
