'use client';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { GAME_SERVER_URL } from '@/lib/env';

export function ServerStatus() {
  const [status, setStatus] = useState<'waking' | 'ok'>('waking');
  useEffect(() => {
    const socket = io(`${GAME_SERVER_URL}/game`, { transports: ['websocket'] });
    socket.on('connect', () => setStatus('ok'));
    socket.on('disconnect', () => setStatus('waking'));
    return () => {
      socket.close();
    };
  }, []);
  return (
    <p>
      {status === 'ok' ? 'conectado al server ✅' : 'Despertando el server, bancá unos segundos…'}
    </p>
  );
}
