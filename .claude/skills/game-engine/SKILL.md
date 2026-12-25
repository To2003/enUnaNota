---
name: game-engine
description: Reglas del juego LaSaco y cómo modificar el motor puro de packages/shared/src/engine (fases, scoring, bloqueos, votos). Usar al tocar lógica de partida, puntajes, timers o la máquina de estados.
---

# Motor de juego (puro)

Referencias: SPEC §3 (reglas), §7 (máquina de estados), CU-15..21 en `docs/CASOS_DE_USO.md`.

## Contrato
```ts
type Reduce = (state: EngineState, action: EngineAction, ctx: { now: number; rng: () => number })
  => { state: EngineState; effects: Effect[] };
```
- `EngineAction`: acciones de jugadores (`BUZZ`, `ANSWER_TYPED`, `ANSWER_HUM`, `VOTE`, `READY`, `HOST_*`) y de tiempo (`TIMER_FIRED { id }`, `AUDIO_LOADED`).
- `Effect`: `schedule {id, inMs}`, `cancel {id}`, `broadcast {event, payload, to?}`, `play {level, startAt}`, `stop`, `persist {result}`.
- El server es el único que convierte efectos en timers/red. **El motor no conoce Socket.IO.**

## Reglas para cambiar el motor
1. **Primero el test** (Vitest, reloj falso: `now` se pasa a mano). Un test por transición nueva y por caso borde.
2. No usar `Date.now()`, `setTimeout`, `Math.random()` ni IO adentro de `engine/`.
3. Toda transición nueva se agrega al diagrama de SPEC §7 en el mismo PR.
4. Los ids de timers son fijos por fase: `intro`, `snippet_end`, `extend`, `give_up`, `buzz_window`, `answer`, `vote`, `scoreboard`. `REVEAL` no tiene timer: espera el `READY` de todos los conectados o `NEXT` del host (ADR-014). Al salir de una fase, **cancelar** sus timers.
5. `PAUSED` guarda `remainingMs` de cada timer activo y los reprograma al reanudar.
6. El estado privado (track con título) nunca se incluye en efectos `broadcast` salvo en `round:reveal` y en los votos que tienen que mostrar la respuesta (`doubtful`, `hum_confirm`), y en el efecto `judge_track`, que el server manda solo al socket del juez (ADR-015). Con juez, el voto dudoso no expone `answer`.

## Casos borde que siempre tienen que tener test
- Buzz simultáneo dentro de la ventana de 150 ms con distintas latencias.
- Todos los jugadores bloqueados → reveal sin ganador.
- `ownSongsLocked` con un solo jugador elegible → se ignora el bloqueo.
- Voto con 1, 2 y 7 elegibles; empate; nadie vota; un votante se desconecta durante el voto.
- Respuesta dudosa aprobada (método `typed_vote`) y rechazada.
- Tarareo confirmado, rechazado en la confirmación (misma ronda con otra canción, -1, `hum_fake`) y sin canción de reemplazo (ADR-014).
- Juez (ADR-015): fijo/rotativo/quien subió la canción, Sí / No sé / No con empates, `JUDGING` sin tiempo, dudosa directo al juez, juez desconectado → host.
- "Seguimos" con alguien que se desconecta, con nadie conectado y durante la pausa.
- Extensión por todos los niveles y abandono.
- Jugador que se desconecta siendo el ganador del toque → se trata como timeout de respuesta.
- Penalidad que dejaría puntaje negativo → queda en 0.
- Empate final → desempata reacción promedio.
