'use client';
import { useEffect, useState } from 'react';
import { getSocket } from './socket';

/** Server time, refreshed every `everyMs` (for countdowns and enabling the buzzer). */
export function useServerNow(everyMs = 100): number {
  const [now, setNow] = useState(() => getSocket().clock.serverNow());
  useEffect(() => {
    const id = setInterval(() => setNow(getSocket().clock.serverNow()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
