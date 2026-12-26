/**
 * Decorative equalizer along the bottom of the screen while nothing plays (lobby). Pure CSS,
 * deterministic bar timings so server and client render the same; still with reduced motion.
 */
export function IdleEq({ bars = 56, className = '' }: { bars?: number; className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none flex h-40 items-end justify-center gap-[0.6%] ${className}`}
    >
      {Array.from({ length: bars }, (_, i) => {
        const wave = Math.sin(i * 1.7) * 0.5 + 0.5;
        return (
          <span
            key={i}
            className="idle-eq-bar w-[1.1%] rounded-t-full bg-[linear-gradient(0deg,var(--color-violeta),var(--color-rosa))]"
            style={{
              height: `${30 + wave * 70}%`,
              animationDuration: `${1.1 + ((i * 37) % 13) / 10}s`,
              animationDelay: `-${((i * 53) % 17) / 10}s`,
            }}
          />
        );
      })}
    </div>
  );
}
