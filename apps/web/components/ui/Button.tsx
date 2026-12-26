import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const styles: Record<Variant, string> = {
  primary:
    'bg-[linear-gradient(180deg,#8b4cf5,#7c3aed)] text-white shadow-[0_5px_0_#4c1d95,0_14px_30px_-12px_rgb(124_58_237/0.8)] active:translate-y-[3px] active:shadow-[0_2px_0_#4c1d95] [@media(hover:hover)]:hover:brightness-110',
  secondary:
    'surface-raised text-humo [@media(hover:hover)]:hover:border-violeta-claro/60',
  ghost: 'text-niebla [@media(hover:hover)]:hover:text-humo underline-offset-4 hover:underline',
  danger: 'bg-rojo/15 text-rojo border-2 border-rojo/40 [@media(hover:hover)]:hover:bg-rojo/25',
};

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-12 items-center justify-center gap-2 pressable rounded-2xl px-5 font-display text-lg font-bold disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
    />
  );
}
