'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { copy } from '@/lib/copy/es-AR';
import { ServerStatus } from '@/components/ui/ServerStatus';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { SnippetDemo } from '@/components/ui/SnippetDemo';

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const clean = code
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 6);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-6 pb-6 pt-10 md:pt-16">
      <div className="grid flex-1 items-center gap-12 md:grid-cols-[1.25fr_1fr] md:gap-16">
        <section className="rise flex flex-col gap-7">
          <h1>
            <Logo big />
          </h1>
          <p className="font-display text-3xl font-bold leading-tight text-balance md:text-5xl">
            {copy.app.tagline}
          </p>
          <p className="max-w-md text-lg leading-relaxed text-niebla">{copy.home.how}</p>
          <SnippetDemo />
        </section>

        <section
          className="surface-raised rise flex flex-col gap-8 rounded-[2rem] p-6 md:p-8"
          style={{ animationDelay: '80ms' }}
        >
          <div className="flex flex-col gap-3">
            <Link
              href="/p/new"
              className="pressable inline-flex min-h-16 items-center justify-center rounded-2xl bg-[linear-gradient(180deg,#8b4cf5,#7c3aed)] px-6 font-display text-2xl font-bold text-white shadow-[0_6px_0_#4c1d95,0_18px_36px_-14px_rgb(124_58_237/0.9)] active:translate-y-[3px] active:shadow-[0_3px_0_#4c1d95] [@media(hover:hover)]:hover:brightness-110"
            >
              {copy.home.create}
            </Link>
            <p className="text-niebla">{copy.home.createHint}</p>
          </div>

          <div className="h-px bg-white/8" aria-hidden />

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
                className="surface-sunken min-h-14 w-full min-w-0 rounded-2xl px-4 font-display text-2xl font-bold tracking-[0.25em] uppercase outline-none transition-colors placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:normal-case focus:border-violeta-claro"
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
      <ServerStatus className="mt-10 self-center md:self-start" />
    </main>
  );
}
