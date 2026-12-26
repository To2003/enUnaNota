'use client';
import { useEffect, useState } from 'react';
import { copy } from '@/lib/copy/es-AR';
import { getSocket } from '@/lib/game/socket';

/** Render's free tier sleeps: tell people the first connection can take a while. */
export function ServerStatus({ className = '' }: { className?: string }) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const { socket } = getSocket();
    const on = () => setOk(true);
    const off = () => setOk(false);
    setOk(socket.connected);
    socket.on('connect', on);
    socket.on('disconnect', off);
    return () => {
      socket.off('connect', on);
      socket.off('disconnect', off);
    };
  }, []);
  return (
    <p
      className={`flex items-center gap-2 text-sm text-niebla/80 ${className}`}
      aria-live="polite"
    >
      <span
        className={`size-2 rounded-full ${ok ? 'bg-lima/80' : 'animate-pulse bg-rosa'}`}
        aria-hidden
      />
      {ok ? <span className="sr-only">{copy.server.ok}</span> : copy.server.waking}
    </p>
  );
}
