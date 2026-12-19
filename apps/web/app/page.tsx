import { ServerStatus } from '@/components/ui/ServerStatus';

export default function Home() {
  return (
    <main className="p-8">
      <h1 className="text-4xl font-bold">Hola, LaSaco</h1>
      <ServerStatus />
    </main>
  );
}
