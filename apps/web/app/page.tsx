'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { copy } from '@/lib/copy/es-AR';
import { ServerStatus } from '@/components/ui/ServerStatus';
import { Button } from '@/components/ui/Button';

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const clean = code
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 6);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-6 pb-8 pt-10 md:pt-20">
      <div className="grid flex-1 items-center gap-12 md:grid-cols-[1.2fr_1fr]">
        <section className="flex flex-col gap-6">
          <h1 className="font-display text-7xl font-extrabold leading-[0.85] tracking-tight md:text-9xl">
            La<span className="text-rosa">Saco</span>
          </h1>
          <p className="font-display text-3xl font-bold leading-tight md:text-4xl">
            {copy.app.tagline}
          </p>
          <p className="max-w-md text-lg text-niebla">{copy.home.how}</p>
        </section>

        <section className="flex flex-col gap-8 rounded-[2rem] bg-noche-2/80 p-6 md:p-8">
          <div className="flex flex-col gap-3">
            <Link
              href="/p/new"
              className="inline-flex min-h-16 items-center justify-center rounded-2xl bg-violeta px-6 font-display text-2xl font-bold text-white shadow-[0_6px_0_#4c1d95] transition hover:bg-[#8b4cf5] active:translate-y-[3px] active:shadow-[0_3px_0_#4c1d95]"
            >
              {copy.home.create}
            </Link>
            <p className="text-niebla">{copy.home.createHint}</p>
          </div>

          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (clean.length === 6) router.push(`/p/${clean}`);
            }}
          >
            <label htmlFor="code" className="font-display text-xl font-bold">
              {copy.home.joinTitle}
            </label>
            <div className="flex gap-2">
              <input
                id="code"
                value={clean}
                onChange={(e) => setCode(e.target.value)}
                placeholder={copy.home.codePlaceholder}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                inputMode="text"
                className="min-h-14 w-full min-w-0 rounded-2xl border-2 border-violeta/40 bg-noche px-4 font-display text-2xl font-bold tracking-[0.25em] uppercase outline-none placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:normal-case focus:border-violeta-claro"
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={clean.length !== 6}
                className="min-h-14"
              >
                {copy.home.join}
              </Button>
            </div>
          </form>
        </section>
      </div>
      <ServerStatus className="mt-10" />
    </main>
  );
}
