'use client';
import { motion, useReducedMotion } from 'motion/react';
import type { PublicPlayer, PublicReveal } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { Avatar } from './Avatar';

/** `level` is the 0-based snippet level where the round was solved. */
export function revealHeadline(reveal: PublicReveal, players: PublicPlayer[], level: number) {
  const winner = players.find((p) => p.id === reveal.winnerId);
  if (!winner) return { title: copy.game.nobody, sub: null, winner: null };
  const how =
    reveal.method === 'hum'
      ? ` ${copy.game.byHum}`
      : reveal.method === 'typed_vote'
        ? ` ${copy.game.byVote}`
        : '';
  return {
    title: level === 0 ? copy.game.oneNote : copy.game.nice,
    sub: `${copy.game.gotIt(winner.name)}${how}, ${copy.game.points(reveal.pointsAwarded)}`,
    winner,
  };
}

export function RevealCard({
  reveal,
  players,
  level,
  big = false,
}: {
  reveal: PublicReveal;
  players: PublicPlayer[];
  level: number;
  big?: boolean;
}) {
  const head = revealHeadline(reveal, players, level);
  const addedBy = players.find((p) => p.id === reveal.addedBy);
  return (
    <div
      className={`flex w-full flex-col items-center gap-5 text-center ${big ? 'md:flex-row md:gap-20 md:text-left' : ''}`}
    >
      <Record cover={reveal.track.cover} big={big} />
      <motion.div
        className="flex min-w-0 flex-col gap-2"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.25, ease: [0.23, 1, 0.32, 1] }}
      >
        <p
          className={`font-display font-extrabold ${head.winner ? 'text-lima' : 'text-rosa'} ${big ? 'text-4xl' : 'text-2xl'}`}
        >
          {head.title}
        </p>
        <h2 className={`font-display font-extrabold leading-none ${big ? 'text-7xl' : 'text-4xl'}`}>
          {reveal.track.title}
        </h2>
        <p className={`text-niebla ${big ? 'text-3xl' : 'text-xl'}`}>{reveal.track.artist}</p>
        {head.winner && (
          <p
            className={`mt-2 flex items-center justify-center gap-3 ${big ? 'text-2xl md:justify-start' : ''}`}
          >
            <Avatar avatar={head.winner.avatar} size={big ? 'md' : 'sm'} />
            {head.sub}
          </p>
        )}
        {addedBy && <p className="text-niebla">{copy.game.addedBy(addedBy.name)}</p>}
        {reveal.track.deezerUrl && (
          <a
            href={reveal.track.deezerUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm text-niebla underline-offset-4 hover:underline"
          >
            {copy.game.attribution}
          </a>
        )}
      </motion.div>
    </div>
  );
}

/**
 * The cover comes out like a record from its sleeve: the sleeve settles in and the vinyl slides
 * out to the side and keeps spinning while the preview plays.
 */
function Record({ cover, big }: { cover: string | null | undefined; big: boolean }) {
  const reduce = useReducedMotion();
  const size = big ? 'size-80' : 'size-32';
  return (
    <div className={`relative shrink-0 ${size} ${big ? 'md:mr-28' : 'mr-14'}`}>
      <motion.div
        aria-hidden
        className={`vinyl absolute inset-[4%] rounded-full ${reduce ? '' : 'vinyl-spin'}`}
        initial={{ x: '0%' }}
        animate={{ x: '42%' }}
        transition={{ duration: reduce ? 0 : 0.8, delay: 0.15, ease: [0.23, 1, 0.32, 1] }}
      >
        <span className="absolute inset-[34%] overflow-hidden rounded-full bg-rosa">
          {cover && <img src={cover} alt="" className="size-full object-cover opacity-90" />}
        </span>
        <span className="absolute inset-[48%] rounded-full bg-noche" />
      </motion.div>
      <motion.div
        className={`relative ${size} overflow-hidden rounded-3xl shadow-[0_24px_60px_-12px_rgb(124_58_237/0.55)]`}
        initial={{ opacity: 0, scale: 0.92, rotate: -4 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: 'spring', duration: 0.6, bounce: 0.25 }}
      >
        {cover ? (
          <img src={cover} alt="" className="size-full object-cover" />
        ) : (
          <div
            className={`grid size-full place-items-center bg-[linear-gradient(135deg,var(--color-noche-3),#3b1d6e)] ${big ? 'text-9xl' : 'text-6xl'}`}
          >
            🎵
          </div>
        )}
      </motion.div>
    </div>
  );
}
