# ADR-011 — Revancha en la misma sala y sin mínimo de jugadores

**Estado:** aceptada (beta test, 2026-12-21)

## Contexto
Después de la primera partida real:
1. Para jugar otra había que **armar la sala de nuevo** y volver a importar las canciones, que con
   playlists largas tarda bastante. Además todos tenían que volver a entrar.
2. El mínimo de **2 jugadores** molestaba para probar solo, para jugar de a uno con la tele o para
   arrancar mientras el resto se va sumando.

## Decisión
1. **Revancha.** En `GAME_OVER` el host tiene el botón "Revancha" (`host:rematch`, acción del motor
   `REMATCH`). La sala vuelve al **LOBBY** con:
   - los mismos jugadores (los que se fueron o fueron echados no vuelven; los desconectados
     conservan su lugar para volver por token o apodo, ADR-010), con **puntos y stats en cero**;
   - la misma ensalada de canciones (`pool`), sin volver a importar nada;
   - el mismo código, QR, Pantalla y ajustes. Se puede sumar gente y temas como en cualquier lobby.
   El motor guarda en `played` los ids de las canciones que sonaron (las de `history`) en todas las
   partidas anteriores de la sala.
2. **¿Con qué temas?** Si ya sonó alguna canción en la sala, el "Arrancar" del lobby se divide en
   dos (`host:start { skipPlayed }`):
   - **"Los que no salieron (quedan N)"** (`skipPlayed: true`): la cola sale solo de las canciones
     que no sonaron todavía (incluye las que se sumen en el lobby). Si quedan menos que
     `songCount`, se juegan las que quedan. Si no queda ninguna → `NO_FRESH_TRACKS`.
   - **"Mezclar todo de nuevo"** (`skipPlayed: false`): la cola sale de toda la ensalada, como en
     la primera partida.
   El estado público expone `playedTrackCount` (cuántas canciones de la ensalada ya sonaron).
3. **Sin mínimo de jugadores.** `START` solo exige **1 jugador conectado** (`NOT_ENOUGH_PLAYERS` si
   no hay ninguno). Una partida de uno funciona con las reglas de siempre: su propia canción no se
   bloquea (no hay nadie más que pueda tocarla) y un voto sin votantes se aprueba (ADR-009).

## Consecuencias
- El historial de canciones de la sala vive solo en la memoria del server, igual que la sala.
  Con grupos (M5+), `times_played` del pool del grupo cumple el mismo papel entre salas.
- La persistencia de partidas (M6) va a guardar cada partida de la revancha como una partida aparte.
