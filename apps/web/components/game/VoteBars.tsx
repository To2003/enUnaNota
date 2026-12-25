import { copy } from '@/lib/copy/es-AR';

export function VoteBars({
  yes,
  no,
  unsure,
  eligible,
  big = false,
}: {
  yes: number;
  no: number;
  /** "No sé" (only with a judge, ADR-015). */
  unsure?: number;
  eligible: number;
  big?: boolean;
}) {
  const total = Math.max(1, eligible);
  const bar = (n: number, color: string, label: string) => (
    <div className="flex items-center gap-3">
      <span className={`w-32 shrink-0 font-bold ${big ? 'text-2xl' : ''}`}>{label}</span>
      <div
        className={`relative flex-1 overflow-hidden rounded-full bg-noche-3 ${big ? 'h-10' : 'h-5'}`}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out"
          style={{ width: `${(n / total) * 100}%`, background: color }}
        />
      </div>
      <span
        className={`w-10 text-right font-display font-extrabold tabular-nums ${big ? 'text-3xl' : ''}`}
      >
        {n}
      </span>
    </div>
  );
  return (
    <div className="flex w-full flex-col gap-3" aria-live="polite">
      {bar(yes, 'var(--color-lima)', copy.game.voteYes)}
      {unsure !== undefined && bar(unsure, 'var(--color-niebla)', copy.game.voteUnsure)}
      {bar(no, 'var(--color-rojo)', copy.game.voteNo)}
    </div>
  );
}
