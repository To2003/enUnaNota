'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ResolvedItem, TrackCandidate } from '@lasaco/shared';
import { api } from '@/lib/api';
import { copy } from '@/lib/copy/es-AR';
import { Button } from '@/components/ui/Button';

interface Row extends ResolvedItem {
  key: string;
}

function reasonText(item: ResolvedItem): string | null {
  if (item.status === 'no_preview') return copy.resolver.noPreview;
  if (item.status === 'not_found') return copy.resolver.notFound;
  if (item.status !== 'invalid') return null;
  switch (item.reason) {
    case 'spotify_playlist':
      return copy.resolver.spotifyPlaylist;
    case 'spotify_artist':
      return copy.resolver.spotifyArtist;
    case 'fetch_failed':
      return copy.resolver.fetchFailed;
    case 'too_many':
      return copy.resolver.tooMany;
    default:
      return copy.resolver.unsupported;
  }
}

function usePreview() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  async function toggle(deezerId: number) {
    audio.current?.pause();
    if (playing === deezerId) return setPlaying(null);
    const url = await api.previewUrl(deezerId);
    const el = new Audio(url);
    audio.current = el;
    el.onended = () => setPlaying(null);
    setPlaying(deezerId);
    await el.play().catch(() => setPlaying(null));
  }
  return { playing, toggle };
}

function TrackLine({
  track,
  preview,
  action,
}: {
  track: TrackCandidate;
  preview: ReturnType<typeof usePreview>;
  action?: React.ReactNode;
}) {
  const isPlaying = preview.playing === track.deezerId;
  return (
    <div className="flex items-center gap-3">
      {track.cover ? (
        <img
          src={track.cover}
          alt=""
          className="size-11 shrink-0 rounded-lg object-cover shadow-[0_4px_12px_-4px_rgb(0_0_0/0.6)]"
        />
      ) : (
        <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-noche-3 text-xl">
          🎵
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{track.title}</p>
        <p className="truncate text-sm text-niebla">{track.artist}</p>
      </div>
      <button
        type="button"
        onClick={() => void preview.toggle(track.deezerId)}
        className="pressable grid min-h-11 min-w-11 place-items-center rounded-full text-sm text-violeta-claro hover:bg-noche-3"
        aria-label={`${isPlaying ? copy.resolver.stop : copy.resolver.play}: ${track.title}`}
      >
        {isPlaying ? '■' : '▶'}
      </button>
      {action}
    </div>
  );
}

/**
 * Paste links → resolve on the server → confirm ambiguous ones. Reports the playable tracks.
 * Used by /p/new, the lobby ("Sumá tus temas") and /dev/resolver.
 */
export function ResolverPanel({
  onChange,
  submitLabel = copy.resolver.submit,
  compact = false,
}: {
  onChange?: (tracks: TrackCandidate[]) => void;
  submitLabel?: string;
  compact?: boolean;
}) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preview = usePreview();

  const ready = useMemo(
    () => rows.filter((r) => r.status === 'ok' && r.track).map((r) => r.track as TrackCandidate),
    [rows],
  );
  const pending = rows.filter((r) => r.status === 'ambiguous').length;

  useEffect(() => {
    onChange?.(ready);
  }, [ready, onChange]);

  async function submit() {
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { items } = await api.resolve(text);
      setRows((prev) => {
        const known = new Set(prev.filter((r) => r.track).map((r) => r.track?.deezerId));
        const fresh = items
          .filter((i) => !(i.track && known.has(i.track.deezerId)))
          .map((i, n) => ({ ...i, key: `${Date.now()}-${n}` }));
        return [...prev, ...fresh];
      });
      setText('');
    } catch {
      setError(copy.resolver.error);
    } finally {
      setBusy(false);
    }
  }

  const update = (key: string, patch: Partial<Row> | null) =>
    setRows((prev) =>
      patch === null
        ? prev.filter((r) => r.key !== key)
        : prev.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    );

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-2">
        <span className="sr-only">{copy.resolver.label}</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={copy.resolver.placeholder}
          rows={compact ? 3 : 5}
          className="surface-sunken w-full rounded-2xl p-4 text-base leading-relaxed transition-colors placeholder:text-niebla/70 focus:border-violeta-claro focus:outline-none"
        />
      </label>
      <Button variant="secondary" onClick={() => void submit()} disabled={busy || !text.trim()}>
        {busy ? copy.resolver.working : submitLabel}
      </Button>
      {error && <p className="text-rojo">{error}</p>}

      {rows.length > 0 && (
        <div className="flex flex-col gap-1" aria-live="polite">
          <p className="text-sm text-niebla">
            {copy.resolver.ready(ready.length)}
            {pending > 0 && ` y ${copy.resolver.pending(pending)}`}
          </p>
          <ul className="surface-sunken flex max-h-[26rem] flex-col divide-y divide-white/6 overflow-y-auto overscroll-contain rounded-2xl">
            {rows.map((row) => (
              <li key={row.key} className="rise p-3">
                {row.status === 'ok' && row.track && (
                  <TrackLine
                    track={row.track}
                    preview={preview}
                    action={
                      <button
                        type="button"
                        onClick={() => update(row.key, null)}
                        className="min-h-11 rounded-xl px-3 text-sm text-niebla hover:text-rojo"
                      >
                        {copy.resolver.remove}
                      </button>
                    }
                  />
                )}
                {row.status === 'ambiguous' && (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm">
                      <span className="font-bold text-rosa">{copy.resolver.pick}</span>{' '}
                      <span className="text-niebla">
                        {row.hint
                          ? `${row.hint.title}${row.hint.artist ? ` (${row.hint.artist})` : ''}`
                          : row.input}
                      </span>
                    </p>
                    {row.candidates?.map((c) => (
                      <TrackLine
                        key={c.deezerId}
                        track={c}
                        preview={preview}
                        action={
                          <button
                            type="button"
                            onClick={() => update(row.key, { status: 'ok', track: c })}
                            className="min-h-11 rounded-xl bg-violeta/20 px-3 text-sm font-bold hover:bg-violeta/40"
                          >
                            Esta
                          </button>
                        }
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => update(row.key, null)}
                      className="self-start text-sm text-niebla underline-offset-4 hover:underline"
                    >
                      {copy.resolver.discard}
                    </button>
                  </div>
                )}
                {reasonText(row) && (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-niebla">
                        {row.track?.title ?? row.hint?.title ?? row.input}
                      </p>
                      <p className="text-sm text-rojo">{reasonText(row)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => update(row.key, null)}
                      className="min-h-11 shrink-0 rounded-xl px-3 text-sm text-niebla hover:text-humo"
                      aria-label={copy.resolver.remove}
                    >
                      ✕
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
