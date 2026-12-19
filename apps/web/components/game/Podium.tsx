'use client';
import { motion } from 'motion/react';
import type { Standing } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { Avatar } from './Avatar';

const HEIGHTS = ['h-56', 'h-40', 'h-28'];
const ORDER = [1, 0, 2]; // 2nd, 1st, 3rd

export function Podium({ standings, big = false }: { standings: Standing[]; big?: boolean }) {
  const top = standings.filter((s) => s.position <= 3).slice(0, 3);
  const winner = standings.find((s) => s.position === 1);
  return (
    <div className="flex w-full flex-col items-center gap-8">
      <div className="text-center">
        <p className={`font-display font-extrabold text-rosa ${big ? 'text-4xl' : 'text-2xl'}`}>
          {copy.game.gameOver}
        </p>
        {winner && (
          <h2
            className={`font-display font-extrabold leading-none ${big ? 'text-8xl' : 'text-5xl'}`}
          >
            {copy.game.winner(winner.name)}
          </h2>
        )}
      </div>
      <div className="flex items-end justify-center gap-3">
        {ORDER.map((idx, col) => {
          const s = top[idx];
          if (!s) return <div key={col} className="w-24" />;
          return (
            <motion.div
              key={s.playerId}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: 0.3 + (2 - idx) * 0.35,
                type: 'spring',
                stiffness: 260,
                damping: 22,
              }}
              className="flex flex-col items-center gap-2"
            >
              <Avatar avatar={s.avatar} size={big && s.position === 1 ? 'lg' : 'md'} />
              <span className={`max-w-28 truncate font-bold ${big ? 'text-xl' : ''}`}>
                {s.name}
              </span>
              <div
                className={`flex w-24 flex-col items-center justify-start rounded-t-2xl pt-3 md:w-32 ${HEIGHTS[s.position - 1] ?? 'h-20'} ${
                  s.position === 1 ? 'bg-violeta' : 'bg-noche-3'
                }`}
              >
                <span className="font-display text-4xl font-extrabold">{s.position}</span>
                <span className="font-display text-xl font-bold tabular-nums">
                  {s.score} {copy.game.pts}
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
