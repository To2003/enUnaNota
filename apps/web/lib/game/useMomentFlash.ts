'use client';
import { useEffect, useState } from 'react';
import { useGame, type Moment } from './store';

/** The latest server moment, shown for `ms` and then cleared (UI only, no game state). */
export function useMomentFlash(ms = 2500): (Moment & { id: number }) | null {
  const moment = useGame((s) => s.moment);
  const [visible, setVisible] = useState<(Moment & { id: number }) | null>(null);
  useEffect(() => {
    if (!moment) return;
    setVisible(moment);
    const id = setTimeout(() => setVisible((v) => (v?.id === moment.id ? null : v)), ms);
    return () => clearTimeout(id);
  }, [moment, ms]);
  return visible;
}
