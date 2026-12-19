---
name: realtime-protocol
description: Cómo agregar o modificar un evento Socket.IO de LaSaco de punta a punta (schema zod compartido, handler del server, hook del cliente, tests). Usar al tocar comunicación en tiempo real, salas, reconexión, sync de reloj o pulsador.
---

# Protocolo realtime

Referencias: SPEC §11 (catálogo de eventos), §8.4 (clock sync), §9 (pulsador justo).

## Checklist para un evento nuevo (en este orden)
1. **Schema** en `packages/shared/src/protocol/events.ts`: payload con zod + tipo inferido. Nombre `dominio:acción`.
2. Agregarlo a los mapas tipados `ClientToServerEvents` / `ServerToClientEvents` (Socket.IO tipado en ambos lados).
3. **Server** (`apps/server/src/rooms/handlers/*.ts`):
   - `schema.safeParse(payload)`; si falla → `socket.emit('error', { code: 'BAD_PAYLOAD', message: 'Algo mandaste mal, recargá' })`.
   - Verificar rol (host/screen/player) y que el socket pertenece a la sala.
   - Traducir a `EngineAction`, llamar al motor, ejecutar efectos con `runEffects(room, effects)`.
   - Nunca mutar el estado del motor fuera del reducer.
4. **Cliente** (`apps/web/lib/game/`): suscripción en el hook/store; el store solo cambia por eventos del server.
5. **Tests**: unit del schema + integración con `socket.io-client` (server real en puerto efímero).
6. Actualizar la tabla de SPEC §11.

## Reglas
- Emitir a la sala con `io.to(roomCode)`; a un subconjunto (ej. solo quien reproduce audio) con rooms secundarias `${code}:audio`.
- Toda hora que viaja es **hora de server** (`serverNow()`), nunca hora local del cliente.
- Acks con timeout de 5 s en el cliente (`socket.timeout(5000).emitWithAck`).
- Reconexión: el cliente reenvía `room:join` con `playerToken`; el server responde `room:snapshot`. No duplicar jugadores por reconexión.
- Rate limit por socket en eventos frecuentes (`buzz` 5/s, `time:ping` 10/s, `vote:cast` 5/s).
- Logs con `pino` incluyendo `roomCode` y `event`, nunca el texto de respuestas ni mails.

## Pulsador (resumen operativo)
- `latencyMs` por socket = EWMA(rtt/2), α 0.3, tope 150.
- `compensated = arrival - latencyMs`; ventana de 150 ms desde el primer buzz válido; gana menor `compensated`.
