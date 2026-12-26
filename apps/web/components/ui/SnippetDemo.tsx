'use client';
import { useEffect, useState } from 'react';

const LEVELS = [
  { s: 1, pts: 3, grow: 2 },
  { s: 2, pts: 2, grow: 3 },
  { s: 4, pts: 1, grow: 4.5 },
  { s: 8, pts: 1, grow: 7 },
];

/**
 * The game in one picture: the snippet grows 1 s → 2 s → 4 s → 8 s and is worth less each time.
 * The bars fill in turn (each over its own length, like the real snippet), rest full, and start
 * over. With reduced motion they just sit full.
 */
export function SnippetDemo() {
  const [step, setStep] = useState(LEVELS.length);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let t: ReturnType<typeof setTimeout>;
    const run = (i: number) => {
      setStep(i);
      const wait = i === 0 ? 500 : i < LEVELS.length ? 250 * LEVELS[i - 1]!.s + 350 : 2600;
      t = setTimeout(() => run(i < LEVELS.length ? i + 1 : 0), wait);
    };
    run(0);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="flex w-full max-w-lg gap-2.5" aria-hidden>
      {LEVELS.map((l, i) => (
        <div key={l.s} className="flex min-w-0 flex-col gap-2" style={{ flex: l.grow }}>
          <div className="surface-sunken relative h-3 overflow-hidden rounded-full">
            <span
              className="absolute inset-0 origin-left rounded-full bg-[linear-gradient(90deg,var(--color-violeta),var(--color-rosa))]"
              style={{
                transform: `scaleX(${i < step ? 1 : 0})`,
                transition:
                  i < step
                    ? `transform ${250 * l.s}ms linear`
                    : 'transform 300ms var(--ease-out)',
              }}
            />
          </div>
          <span className="font-display text-lg font-bold leading-none tabular-nums">{l.s} s</span>
          <span className="whitespace-nowrap text-sm leading-none text-niebla tabular-nums">
            {l.pts === 1 ? '1 pt' : `${l.pts} pts`}
          </span>
        </div>
      ))}
    </div>
  );
}
