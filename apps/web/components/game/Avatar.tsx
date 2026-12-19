import type { Avatar as AvatarT } from '@lasaco/shared';

const sizes = {
  sm: 'size-9 text-lg',
  md: 'size-12 text-2xl',
  lg: 'size-20 text-4xl',
  xl: 'size-44 text-8xl',
};

export function Avatar({
  avatar,
  size = 'md',
  dim = false,
}: {
  avatar: AvatarT;
  size?: keyof typeof sizes;
  dim?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full ${sizes[size]} ${dim ? 'opacity-40 grayscale' : ''}`}
      style={{ background: avatar.color, boxShadow: `0 0 0 3px ${avatar.color}40` }}
    >
      {avatar.emoji}
    </span>
  );
}

export const AVATAR_EMOJIS = [
  '🎵',
  '🎸',
  '🎤',
  '🥁',
  '🎧',
  '🎺',
  '🪩',
  '🔥',
  '🦄',
  '🐸',
  '👽',
  '🌶️',
  '🍕',
  '🧉',
  '⚽',
  '💀',
];
export const AVATAR_COLORS = [
  '#7C3AED',
  '#EC4899',
  '#F59E0B',
  '#10B981',
  '#0EA5E9',
  '#F43F5E',
  '#84CC16',
  '#6366F1',
];
