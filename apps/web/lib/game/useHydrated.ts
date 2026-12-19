'use client';
import { useSyncExternalStore } from 'react';

const noop = () => () => undefined;

/** false during SSR and the first client render, true afterwards. */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
