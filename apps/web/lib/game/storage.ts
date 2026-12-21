'use client';
import type { Avatar } from '@lasaco/shared';

const ss = () => (typeof window === 'undefined' ? null : window.sessionStorage);
const ls = () => (typeof window === 'undefined' ? null : window.localStorage);

export const storage = {
  // localStorage (not sessionStorage): closing the tab or the phone killing it must not turn
  // the player into a new one (ADR-010). Another tab of the same browser takes the place over.
  playerToken: (code: string) =>
    ls()?.getItem(`lasaco:player:${code}`) ?? ss()?.getItem(`lasaco:player:${code}`) ?? undefined,
  setPlayerToken: (code: string, token: string) => ls()?.setItem(`lasaco:player:${code}`, token),
  clearPlayerToken: (code: string) => {
    ls()?.removeItem(`lasaco:player:${code}`);
    ss()?.removeItem(`lasaco:player:${code}`);
  },
  hostToken: (code: string) =>
    ss()?.getItem(`lasaco:host:${code}`) ?? ls()?.getItem(`lasaco:host:${code}`) ?? undefined,
  setHostToken: (code: string, token: string) => {
    ss()?.setItem(`lasaco:host:${code}`, token);
    // The host may open the Screen in another tab: keep it for this browser.
    ls()?.setItem(`lasaco:host:${code}`, token);
  },
  profile: (): { name: string; avatar: Avatar } | null => {
    try {
      const raw = ls()?.getItem('lasaco:profile');
      return raw ? (JSON.parse(raw) as { name: string; avatar: Avatar }) : null;
    } catch {
      return null;
    }
  },
  setProfile: (p: { name: string; avatar: Avatar }) =>
    ls()?.setItem('lasaco:profile', JSON.stringify(p)),
};
