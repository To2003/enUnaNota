'use client';
import { useEffect } from 'react';
import { GAME_SERVER_URL } from '@/lib/env';
import { getSocket } from '@/lib/game/socket';
import { audio } from './engine';

/** Screen side of the audio protocol: preload in ROUND_INTRO, play / stop on server orders. */
export function useScreenAudio(onLoaded: (round: number) => void) {
  useEffect(() => {
    const { socket, clock } = getSocket();
    const byRound = new Map<number, Promise<AudioBuffer>>();

    const onIntro = ({ round, audioUrl }: { round: number; audioUrl?: string }) => {
      if (!audioUrl) return;
      const p = audio.load(`${GAME_SERVER_URL}${audioUrl}`);
      byRound.set(round, p);
      for (const r of byRound.keys()) if (r < round - 1) byRound.delete(r);
      p.then(() => onLoaded(round)).catch(() => onLoaded(round));
    };
    const onPlay = (o: {
      round: number;
      level: number | null;
      durationMs: number;
      startAt: number;
      offsetMs: number;
    }) => {
      const p = byRound.get(o.round);
      if (!p) return;
      void p.then((buffer) => audio.play(buffer, o, clock.serverNow)).catch(() => undefined);
    };
    const onStop = () => audio.stop();

    socket.on('round:intro', onIntro);
    socket.on('snippet:play', onPlay);
    socket.on('snippet:stop', onStop);
    return () => {
      socket.off('round:intro', onIntro);
      socket.off('snippet:play', onPlay);
      socket.off('snippet:stop', onStop);
      audio.stop();
    };
  }, [onLoaded]);
}
