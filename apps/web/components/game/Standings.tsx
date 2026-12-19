'use client';
import { LayoutGroup, motion } from 'motion/react';
import type { PublicPlayer } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { Avatar } from './Avatar';

/** Animated table: rows reorder with FLIP (Motion layout) when scores change. */
export function Standings({
  players,
  highlightId,
  big = false,
  limit,
  order,
}: {
  players: PublicPlayer[];
  highlightId?: string | null;
  big?: boolean;
  limit?: number;
  /** Final order from the server (ties broken by reaction time); defaults to score. */
  order?: string[];
}) {
  const rank = (id: string) => order?.indexOf(id) ?? -1;
  const rows = [...players]
    .sort((a, b) => (order ? rank(a.id) - rank(b.id) : b.score - a.score))
    .slice(0, limit);
  return (
    <LayoutGroup>
      <ol className="flex flex-col gap-2">
        {rows.map((p, i) => (
          <motion.li
            layout
            key={p.id}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className={`flex items-center gap-3 rounded-2xl px-3 ${big ? 'py-3' : 'py-2'} ${
              p.id === highlightId ? 'bg-violeta/30 ring-2 ring-violeta-claro' : 'bg-noche-2/80'
            }`}
          >
            <span
              className={`w-8 text-right font-display font-extrabold tabular-nums text-niebla ${big ? 'text-2xl' : ''}`}
            >
              {i + 1}
            </span>
            <Avatar avatar={p.avatar} size={big ? 'md' : 'sm'} dim={!p.connected} />
            <span className={`min-w-0 flex-1 truncate font-bold ${big ? 'text-2xl' : ''}`}>
              {p.name}
              {p.id === highlightId && (
                <span className="ml-2 text-sm font-normal text-violeta-claro">
                  ({copy.game.you})
                </span>
              )}
            </span>
            <span
              className={`font-display font-extrabold tabular-nums ${big ? 'text-4xl' : 'text-xl'}`}
            >
              {p.score}
            </span>
          </motion.li>
        ))}
      </ol>
    </LayoutGroup>
  );
}
