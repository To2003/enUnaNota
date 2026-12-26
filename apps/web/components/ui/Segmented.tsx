'use client';
import { motion, useReducedMotion } from 'motion/react';
import { useId } from 'react';

/**
 * A row of mutually exclusive options. The selected pill slides between options (it shows
 * where the choice moved), and each option keeps aria-pressed for screen readers and tests.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = 'md',
}: {
  options: Array<{ value: T; label: string; hint?: string }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: 'md' | 'lg';
}) {
  const id = useId();
  const reduce = useReducedMotion();
  return (
    <div
      role="group"
      aria-label={label}
      className="surface-sunken grid gap-1 rounded-2xl p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={`pressable relative rounded-xl px-2 font-display font-bold leading-tight ${
              size === 'lg' ? 'min-h-14 text-xl' : 'min-h-11'
            } ${on ? 'text-white' : 'text-niebla [@media(hover:hover)]:hover:text-humo'}`}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={
                  reduce ? { duration: 0 } : { type: 'spring', duration: 0.35, bounce: 0.15 }
                }
                className="absolute inset-0 rounded-xl bg-[linear-gradient(180deg,#8b4cf5,#7c3aed)] shadow-[0_6px_16px_-6px_rgb(124_58_237/0.9)]"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
