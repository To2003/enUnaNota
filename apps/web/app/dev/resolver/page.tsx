import { ResolverPanel } from '@/components/music/ResolverPanel';

export const metadata = { title: 'Resolver (dev) — LaSaco' };

export default function DevResolverPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-10">
      <h1 className="font-display text-3xl font-extrabold">Probador de links</h1>
      <p className="text-niebla">
        Página de desarrollo: pegá links de Spotify o Deezer y fijate cómo los resuelve el server y
        cómo suena el preview.
      </p>
      <ResolverPanel />
    </main>
  );
}
