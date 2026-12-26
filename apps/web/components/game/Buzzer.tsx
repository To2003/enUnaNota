'use client';
import { useState } from 'react';
import { copy } from '@/lib/copy/es-AR';

export type BuzzerState = 'ready' | 'waiting' | 'locked' | 'pressed' | 'won';

/** The ¡YO! arcade button (SPEC §13.1). Optimistic feedback; "ganaste" only from the server. */
export function Buzzer({
  state,
  reason,
  onPress,
}: {
  state: BuzzerState;
  reason?: string;
  onPress: () => void;
}) {
  const [flash, setFlash] = useState(false);
  const [ripple, setRipple] = useState(0);
  const disabled = state !== 'ready';
  function press() {
    if (disabled) return;
    navigator.vibrate?.(40);
    setFlash(true);
    setRipple((n) => n + 1);
    setTimeout(() => setFlash(false), 160);
    onPress();
  }
  return (
    <div className="flex flex-col items-center gap-8">
      <div className="buzzer-wrap relative" data-state={state}>
        <span className="buzzer-ring" aria-hidden />
        {ripple > 0 && <span key={ripple} className="buzzer-ripple" aria-hidden />}
        <button
          type="button"
          className="buzzer grid place-items-center"
          data-state={state}
          data-pressed={flash || state === 'pressed' ? 'true' : 'false'}
          disabled={disabled && state !== 'won' && state !== 'pressed'}
          aria-disabled={disabled}
          onPointerDown={(e) => {
            e.preventDefault();
            press();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') press();
          }}
          aria-label={state === 'locked' ? (reason ?? copy.game.buzz) : copy.game.buzz}
        >
          <span
            className="buzzer-label font-display font-extrabold tracking-tight text-white drop-shadow-[0_4px_0_rgb(0_0_0/0.25)]"
            style={{ fontSize: 'min(20vw, 6.5rem)', fontStretch: '75%' }}
          >
            {state === 'locked' ? '🔒' : copy.game.buzz}
          </span>
        </button>
      </div>
      <p className="min-h-7 max-w-xs text-center text-lg text-niebla" aria-live="polite">
        {state === 'locked'
          ? reason
          : state === 'waiting'
            ? copy.game.listening
            : state === 'won'
              ? copy.game.youWon
              : ''}
      </p>
    </div>
  );
}
