/** 1 s, 2 s, 4 s, 8 s: which snippet level is sounding. */
export function LevelPills({
  levelsMs,
  level,
  big = false,
}: {
  levelsMs: number[];
  level: number;
  big?: boolean;
}) {
  return (
    <ol className="flex items-center gap-2" aria-label={`Nivel ${level + 1} de ${levelsMs.length}`}>
      {levelsMs.map((ms, i) => (
        <li
          key={i}
          className={`rounded-full font-display font-bold tabular-nums transition-colors duration-300 ${big ? 'px-5 py-2 text-2xl' : 'px-3 py-1 text-sm'} ${
            i === level
              ? 'bg-rosa text-white shadow-[0_0_24px_-4px_var(--color-rosa)]'
              : i < level
                ? 'bg-noche-3 text-niebla line-through'
                : 'surface text-niebla'
          }`}
        >
          {ms / 1000} s
        </li>
      ))}
    </ol>
  );
}
