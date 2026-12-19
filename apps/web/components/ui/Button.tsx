import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const styles: Record<Variant, string> = {
  primary:
    'bg-violeta text-white shadow-[0_5px_0_#4c1d95] active:translate-y-[3px] active:shadow-[0_2px_0_#4c1d95] hover:bg-[#8b4cf5]',
  secondary: 'bg-noche-3 text-humo border-2 border-violeta/40 hover:border-violeta-claro',
  ghost: 'text-niebla hover:text-humo underline-offset-4 hover:underline',
  danger: 'bg-rojo/15 text-rojo border-2 border-rojo/40 hover:bg-rojo/25',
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
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 font-display text-lg font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
    />
  );
}
