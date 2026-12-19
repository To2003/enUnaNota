'use client';
import { useServerNow } from '@/lib/game/useServerNow';

/** Ring + seconds left until a server-time deadline. */
export function Countdown({
  deadlineAt,
  totalMs,
  size = 64,
  className = '',
}: {
  deadlineAt: number | null;
  totalMs: number;
  size?: number;
  className?: string;
}) {
  const now = useServerNow(100);
  if (!deadlineAt) return null;
  const left = Math.max(0, deadlineAt - now);
  const frac = Math.min(1, left / totalMs);
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const urgent = left < 3000;
  return (
    <div
      className={`relative inline-grid place-items-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.15}
          strokeWidth={6}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={urgent ? 'var(--color-rojo)' : 'var(--color-lima)'}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 100ms linear' }}
        />
      </svg>
      <span
        className="absolute font-display font-extrabold tabular-nums"
        style={{ fontSize: size * 0.34 }}
        aria-live="off"
      >
        {Math.ceil(left / 1000)}
      </span>
    </div>
  );
}
