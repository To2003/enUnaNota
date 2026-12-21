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
      className={`flex w-full flex-col items-center gap-5 text-center ${big ? 'md:flex-row md:text-left md:gap-12' : ''}`}
    >
      {reveal.track.cover ? (
        <img
          src={reveal.track.cover}
          alt=""
          className={`rounded-3xl object-cover shadow-[0_20px_60px_rgb(124_58_237/0.45)] ${big ? 'size-80' : 'size-44'}`}
        />
      ) : (
        <div
          className={`grid place-items-center rounded-3xl bg-noche-3 ${big ? 'size-80 text-9xl' : 'size-44 text-7xl'}`}
        >
          🎵
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-2">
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
      </div>
    </div>
  );
}
