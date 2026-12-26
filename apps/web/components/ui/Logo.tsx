import Link from 'next/link';

/** LaSaco wordmark. `big` is the home hero; the small one links home from inner pages. */
export function Logo({ big = false, href }: { big?: boolean; href?: string }) {
  const mark = (
    <span
      className={`font-display font-extrabold tracking-tight ${
        big ? 'text-7xl leading-[0.85] md:text-9xl' : 'text-2xl'
      }`}
    >
      La
      <span className="bg-[linear-gradient(100deg,#ff7ac0,var(--color-rosa)_45%,#c026d3)] bg-clip-text text-transparent">
        Saco
      </span>
    </span>
  );
  return href ? (
    <Link href={href} className="pressable inline-block rounded-lg">
      {mark}
    </Link>
  ) : (
    mark
  );
}
