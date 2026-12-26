'use client';
import { MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';

/** With prefers-reduced-motion, Motion keeps fades but drops movement and layout animations. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
