'use client';
import { useState } from 'react';
import type { Avatar as AvatarT } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { storage } from '@/lib/game/storage';
import { Button } from '@/components/ui/Button';
import { AVATAR_COLORS, AVATAR_EMOJIS, Avatar } from './Avatar';

export function JoinForm({
  code,
  busy,
  error,
  onJoin,
}: {
  code: string;
  busy: boolean;
  error: string | null;
  onJoin: (p: { displayName: string; avatar: AvatarT }) => void;
}) {
  const [profile] = useState(() => storage.profile());
  const [name, setName] = useState(profile?.name ?? '');
  const [avatar, setAvatar] = useState<AvatarT>(
    profile?.avatar ?? {
      emoji: AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)] ?? '🎵',
      color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)] ?? '#7C3AED',
    },
  );
  const valid = name.trim().length >= 2 && name.trim().length <= 20;

  return (
    <form
      className="flex w-full max-w-md flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || busy) return;
        const p = { displayName: name.trim(), avatar };
        storage.setProfile({ name: p.displayName, avatar });
        onJoin(p);
      }}
    >
      <div className="flex items-center gap-4">
        <Avatar avatar={avatar} size="lg" />
        <div>
          <h1 className="font-display text-3xl font-extrabold leading-tight">{copy.join.title}</h1>
          <p className="font-display text-lg tracking-[0.2em] text-niebla">{code}</p>
        </div>
      </div>

      <label className="flex flex-col gap-2">
        <span className="font-bold">{copy.join.name}</span>
        <input
          autoFocus
          value={name}
          maxLength={20}
          onChange={(e) => setName(e.target.value)}
          placeholder={copy.join.namePlaceholder}
          className="min-h-14 rounded-2xl border-2 border-violeta/40 bg-noche-2 px-4 text-xl outline-none focus:border-violeta-claro"
          autoComplete="nickname"
        />
      </label>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-bold">{copy.join.avatar}</legend>
        <div className="grid grid-cols-8 gap-2">
          {AVATAR_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-pressed={avatar.emoji === emoji}
              onClick={() => setAvatar((a) => ({ ...a, emoji }))}
              className={`grid aspect-square place-items-center rounded-xl text-2xl transition ${
                avatar.emoji === emoji
                  ? 'bg-violeta/40 ring-2 ring-violeta-claro'
                  : 'bg-noche-2 hover:bg-noche-3'
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          {AVATAR_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Color ${color}`}
              aria-pressed={avatar.color === color}
              onClick={() => setAvatar((a) => ({ ...a, color }))}
              className={`size-10 rounded-full transition ${avatar.color === color ? 'ring-4 ring-humo' : ''}`}
              style={{ background: color }}
            />
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-xl bg-rojo/15 px-4 py-3 text-rojo">
          {error}
        </p>
      )}
      <Button type="submit" disabled={!valid || busy} className="min-h-14 text-xl">
        {copy.join.submit}
      </Button>
    </form>
  );
}
