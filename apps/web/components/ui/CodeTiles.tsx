/**
 * The room code as separate letter tiles, like a scoreboard: easier to read from the couch.
 * The big size scales with its container (`@container` on the parent).
 */
export function CodeTiles({ code, size = 'lg' }: { code: string; size?: 'sm' | 'lg' }) {
  const big = size === 'lg';
  return (
    <span
      className={`flex ${big ? 'w-full justify-center gap-[2cqw]' : 'gap-1.5'}`}
      aria-label={code.split('').join(' ')}
    >
      {code.split('').map((ch, i) => (
        <span
          key={i}
          aria-hidden
          className={`surface-sunken grid place-items-center font-display font-extrabold text-humo shadow-[inset_0_-4px_0_rgb(0_0_0/0.35)] ${
            big
              ? 'h-[19cqw] w-[13.5cqw] rounded-[2.5cqw] text-[12cqw]'
              : 'h-10 w-8 rounded-lg text-2xl'
          }`}
        >
          {ch}
        </span>
      ))}
    </span>
  );
}
