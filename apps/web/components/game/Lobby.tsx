'use client';
import { useState } from 'react';
import type { PublicRoomState, TrackCandidate } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { ResolverPanel } from '@/components/music/ResolverPanel';
import { Button } from '@/components/ui/Button';
import { Avatar } from './Avatar';

export function PlayerList({
  snapshot,
  meId,
  onKick,
}: {
  snapshot: PublicRoomState;
  meId?: string | null;
  onKick?: (id: string, name: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {snapshot.players.map((p, i) => (
        <li
          key={p.id}
          className={`rise flex items-center gap-3 rounded-2xl px-3 py-2 ${
            p.id === meId ? 'surface-raised' : 'surface'
          }`}
          style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
        >
          <Avatar avatar={p.avatar} size="sm" dim={!p.connected} />
          <span className="min-w-0 flex-1 truncate font-bold">
            {p.name}
            {p.id === meId && (
              <span className="ml-2 font-normal text-violeta-claro">({copy.game.you})</span>
            )}
          </span>
          {onKick && p.id !== meId && (
            <button
              type="button"
              onClick={() => onKick(p.id, p.name)}
              className="pressable min-h-9 rounded-lg px-2 py-1 text-sm text-niebla hover:bg-rojo/20 hover:text-rojo"
            >
              {copy.host.kick}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** "Sumá tus temas" (CU-04): songs a player adds are locked for them during the match. */
export function AddSongs({
  onAdd,
}: {
  onAdd: (ids: number[]) => Promise<{ ok: boolean; message?: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [tracks, setTracks] = useState<TrackCandidate[]>([]);
  const [added, setAdded] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  if (!open)
    return (
      <div className="flex flex-col gap-1">
        <Button variant="secondary" className="min-h-14" onClick={() => setOpen(true)}>
          <span aria-hidden>🎶</span> {copy.lobby.addSongs}
        </Button>
        {added > 0 && <p className="text-center text-lima">{copy.lobby.added(added)}</p>}
      </div>
    );

  return (
    <section className="surface rise flex flex-col gap-3 rounded-3xl p-4">
      <h2 className="font-display text-xl font-bold">{copy.lobby.addSongs}</h2>
      <p className="text-sm text-niebla">{copy.lobby.addSongsHint}</p>
      <ResolverPanel key={resetKey} compact onChange={setTracks} />
      {error && <p className="text-rojo">{error}</p>}
      {added > 0 && <p className="text-lima">{copy.lobby.added(added)}</p>}
      <Button
        disabled={!tracks.length || busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await onAdd(tracks.slice(0, 50).map((t) => t.deezerId));
          setBusy(false);
          if (!res.ok) return setError(res.message ?? copy.errors.generic);
          setAdded((n) => n + Math.min(50, tracks.length));
          setTracks([]);
          setResetKey((k) => k + 1);
        }}
      >
        {copy.lobby.add}
      </Button>
    </section>
  );
}

export function ScreenLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const url =
    typeof window === 'undefined'
      ? `/p/${code}/screen`
      : `${window.location.origin}/p/${code}/screen`;
  return (
    <div className="surface flex flex-col gap-2 rounded-2xl p-3">
      <span className="text-sm text-niebla">{copy.lobby.screenLink}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate text-sm">{url}</code>
        <Button
          variant="secondary"
          className="min-h-10 text-base"
          onClick={() => {
            void navigator.clipboard?.writeText(url).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? copy.lobby.copied : copy.lobby.copy}
        </Button>
      </div>
    </div>
  );
}
