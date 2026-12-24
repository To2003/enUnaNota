import type { PublicTrack } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';

/** The song in play shown during a vote (doubtful answer or hum confirmation). */
export function TrackCard({ track, big = false }: { track: PublicTrack; big?: boolean }) {
  return (
    <figure
      className={`flex items-center gap-4 rounded-3xl bg-noche-2/80 text-left ${big ? 'p-5 gap-6' : 'p-3'}`}
    >
      {track.cover ? (
        <img
          src={track.cover}
          alt=""
          className={`shrink-0 rounded-2xl object-cover ${big ? 'size-32' : 'size-16'}`}
        />
      ) : (
        <div
          className={`grid shrink-0 place-items-center rounded-2xl bg-noche-3 ${big ? 'size-32 text-6xl' : 'size-16 text-3xl'}`}
        >
          🎵
        </div>
      )}
      <figcaption className="min-w-0">
        <p className={`text-niebla ${big ? 'text-xl' : 'text-sm'}`}>{copy.game.answerWas}</p>
        <p className={`truncate font-display font-extrabold ${big ? 'text-5xl' : 'text-2xl'}`}>
          {track.title}
        </p>
        <p className={`truncate text-niebla ${big ? 'text-2xl' : ''}`}>{track.artist}</p>
      </figcaption>
    </figure>
  );
}
