'use client';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect } from 'react';
import type { Standing } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { confetti } from '@/lib/confetti';
import { Avatar } from './Avatar';

const ORDER = [1, 0, 2]; // 2nd, 1st, 3rd
/** Steps rise 3rd → 2nd → 1st; the winner's name lands last. */
const DELAY: Record<number, number> = { 3: 0.2, 2: 0.65, 1: 1.1 };
const STEP = {
  1: {
    h: 'h-56',
    hSm: 'h-36',
    bg: 'bg-[linear-gradient(180deg,#fcd34d,#d97706)]',
    text: 'text-amber-950',
    glow: 'shadow-[0_0_60px_-10px_rgb(251_191_36/0.7)]',
  },
  2: {
    h: 'h-40',
    hSm: 'h-28',
    bg: 'bg-[linear-gradient(180deg,#e2e8f0,#94a3b8)]',
    text: 'text-slate-900',
    glow: '',
  },
  3: {
    h: 'h-28',
    hSm: 'h-20',
    bg: 'bg-[linear-gradient(180deg,#e5a06f,#a8562a)]',
    text: 'text-orange-950',
    glow: '',
  },
} as const;

export function Podium({
  standings,
  big = false,
  meId,
}: {
  standings: Standing[];
  big?: boolean;
  /** On the phone: celebrates if you won, otherwise tells you your place. */
  meId?: string;
}) {
  const reduce = useReducedMotion();
  const top = standings.filter((s) => s.position <= 3).slice(0, 3);
  const winner = standings.find((s) => s.position === 1);
  const mine = meId ? standings.find((s) => s.playerId === meId) : undefined;
  const iWon = !!mine && mine.position === 1;

  useEffect(() => {
    // The Screen always celebrates; a phone only if its player won.
    if (!big && !iWon) return;
    const t = setTimeout(
      () => {
        confetti({ x: 0.5, y: 0.5, count: big ? 260 : 160, power: big ? 1.2 : 1 });
        if (iWon) navigator.vibrate?.([40, 60, 40, 60, 120]);
      },
      (DELAY[1]! + 0.35) * 1000,
    );
    return () => clearTimeout(t);
  }, [big, iWon]);

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <motion.div
        className="text-center"
        initial={{ opacity: 0, y: reduce ? 0 : 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.5,
          delay: reduce ? 0 : DELAY[1]! + 0.3,
          ease: [0.23, 1, 0.32, 1],
        }}
      >
        <p className={`font-display font-extrabold text-rosa ${big ? 'text-4xl' : 'text-2xl'}`}>
          {copy.game.gameOver}
        </p>
        {winner && (
          <h2
            className={`font-display font-extrabold leading-none text-balance ${big ? 'text-8xl' : 'text-5xl'}`}
          >
            {copy.game.winner(winner.name)}
          </h2>
        )}
        {mine && (
          <p
            className={`mt-3 font-display text-2xl font-extrabold ${iWon ? 'text-oro' : 'text-violeta-claro'}`}
          >
            {iWon ? copy.game.youWonGame : copy.game.yourPlace(mine.position)}
          </p>
        )}
      </motion.div>
      <div className="flex items-end justify-center gap-3">
        {ORDER.map((idx, col) => {
          const s = top[idx];
          if (!s) return <div key={col} className="w-24 md:w-32" />;
          const step = STEP[s.position as 1 | 2 | 3] ?? STEP[3];
          const delay = reduce ? 0 : (DELAY[s.position] ?? 0);
          return (
            <div key={s.playerId} className="flex flex-col items-center gap-2">
              <motion.div
                className="flex flex-col items-center gap-2"
                initial={{ opacity: 0, y: reduce ? 0 : -16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: delay + 0.3, type: 'spring', duration: 0.5, bounce: 0.35 }}
              >
                {s.position === 1 && (
                  <span aria-hidden className={big ? 'text-5xl' : 'text-3xl'}>
                    👑
                  </span>
                )}
                <Avatar avatar={s.avatar} size={big && s.position === 1 ? 'lg' : 'md'} />
                <span className={`max-w-28 truncate font-bold ${big ? 'text-xl' : ''}`}>
                  {s.name}
                </span>
              </motion.div>
              <motion.div
                className={`flex w-24 origin-bottom flex-col items-center justify-start rounded-t-2xl pt-3 md:w-32 ${big ? step.h : step.hSm} ${step.bg} ${step.text} ${step.glow}`}
                initial={{ scaleY: reduce ? 1 : 0, opacity: reduce ? 0 : 1 }}
                animate={{ scaleY: 1, opacity: 1 }}
                transition={{ delay, duration: 0.55, ease: [0.23, 1, 0.32, 1] }}
              >
                <span className="font-display text-4xl font-extrabold">{s.position}</span>
                <span className="font-display text-xl font-bold tabular-nums">
                  {s.score} {copy.game.pts}
                </span>
              </motion.div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
