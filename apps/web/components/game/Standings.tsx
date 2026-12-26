'use client';
import { LayoutGroup, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { PublicPlayer } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { Avatar } from './Avatar';

/**
 * Animated table. With `deltas` (points of this round) it first shows the order before the
 * round and then moves rows to the new order (Motion layout / FLIP), with a +N chip.
 */
export function Standings({
  players,
  highlightId,
  big = false,
  limit,
  order,
  deltas,
}: {
  players: PublicPlayer[];
  highlightId?: string | null;
  big?: boolean;
  limit?: number;
  /** Final order from the server (ties broken by reaction time); defaults to score. */
  order?: string[];
  deltas?: Record<string, number>;
}) {
  const hasDeltas = !!deltas && Object.keys(deltas).length > 0;
  const [settled, setSettled] = useState(!hasDeltas);
  useEffect(() => {
    if (settled) return;
    const t = setTimeout(() => setSettled(true), 700);
    return () => clearTimeout(t);
  }, [settled]);
  const scoreOf = (p: PublicPlayer) => (settled ? p.score : p.score - (deltas?.[p.id] ?? 0));
  const rank = (id: string) => order?.indexOf(id) ?? -1;
  const rows = [...players]
    .sort((a, b) => (order ? rank(a.id) - rank(b.id) : scoreOf(b) - scoreOf(a)))
    .slice(0, limit);
  return (
    <LayoutGroup>
      <ol className="flex flex-col gap-2">
        {rows.map((p, i) => {
          const d = deltas?.[p.id] ?? 0;
          const me = p.id === highlightId;
          return (
            <motion.li
              layout
              key={p.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                layout: { type: 'spring', duration: 0.6, bounce: 0.2 },
                default: { duration: 0.3, delay: Math.min(i, 8) * 0.04, ease: [0.23, 1, 0.32, 1] },
              }}
              className={`flex items-center gap-3 rounded-2xl px-3 ${big ? 'py-3' : 'py-2'} ${
                me
                  ? 'bg-violeta/30 ring-2 ring-violeta-claro'
                  : i === 0
                    ? 'surface-raised'
                    : 'surface'
              }`}
            >
              <span
                className={`w-8 text-right font-display font-extrabold tabular-nums ${
                  i === 0 ? 'text-oro' : 'text-niebla'
                } ${big ? 'text-2xl' : ''}`}
              >
                {i + 1}
              </span>
              <Avatar avatar={p.avatar} size={big ? 'md' : 'sm'} dim={!p.connected} />
              <span className={`min-w-0 flex-1 truncate font-bold ${big ? 'text-2xl' : ''}`}>
                {p.name}
                {me && (
                  <span className="ml-2 text-sm font-normal text-violeta-claro">
                    ({copy.game.you})
                  </span>
                )}
              </span>
              {d !== 0 && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.35, type: 'spring', duration: 0.4, bounce: 0.4 }}
                  className={`rounded-full px-2.5 py-0.5 font-display font-extrabold tabular-nums ${
                    d > 0 ? 'bg-lima/15 text-lima' : 'bg-rojo/15 text-rojo'
                  } ${big ? 'text-2xl' : 'text-sm'}`}
                >
                  {d > 0 ? `+${d}` : d}
                </motion.span>
              )}
              <span
                className={`min-w-10 text-right font-display font-extrabold tabular-nums ${big ? 'text-4xl' : 'text-xl'}`}
              >
                {scoreOf(p)}
              </span>
            </motion.li>
          );
        })}
      </ol>
    </LayoutGroup>
  );
}
