# ADR-014 — "Seguimos" entre rondas y confirmación del tarareo

**Estado:** aceptada (beta test, 2026-12-24)

## Contexto
Del beta test salieron dos pedidos:
1. El reveal duraba 6 s fijos (`revealMs`) y pasaba solo a la tabla. No daba tiempo a ver la
   canción ni a comentarla, y nadie decidía cuándo seguir.
2. Con el tarareo, el grupo vota sin ver la respuesta. Si el resto no conoce el tema, aprueba algo
   que no puede chequear. Hacía falta un segundo paso: ver qué canción era y confirmar.

## Decisión
1. **"Seguimos" (acción `READY`, evento `round:ready`).** El `REVEAL` ya no tiene timer. Cada
   jugador toca **"Seguimos"** en el celu. Cuando lo tocaron **todos los jugadores conectados**,
   pasa a `SCOREBOARD` (que sigue durando `scoreboardMs`) y después a la próxima ronda.
   - Los desconectados no cuentan: si se va alguien, se sigue con los que quedan. Con nadie
     conectado, el reveal espera.
   - El host puede seguir igual con **"Siguiente"** (`host:next`), por si alguien no responde.
   - El estado público expone `readyIds`. En pausa no se acepta `READY`, pero se conserva quién ya
     estaba listo.
   - Durante el reveal el preview suena hasta 15 s (`revealAudioMs`). `revealMs` queda en los
     ajustes por compatibilidad y ya no maneja ningún timer.
2. **Confirmación del tarareo (voto `hum_confirm`).** Si el primer voto aprueba el tarareo, no se
   suman puntos todavía: la canción **se muestra y suena** (`vote:open` con `answer`) y los mismos
   votantes (todos menos quien tarareó) votan si era esa. Mismas reglas de cierre que cualquier
   voto (CU-19), salvo una: si vence el tiempo con empate o sin votos, **se aprueba**, porque el
   tarareo ya había pasado un voto.
   - **Confirmado** → suma los puntos del tarareo (método `hum`) y va al reveal sin reiniciar el
     audio.
   - **Rechazado** → quien tarareó **pierde 1 punto** (`HUM_FAKE_PENALTY`, fijo, el total nunca baja
     de 0) y suma un error en sus stats. La canción **se quema** (todos la vieron) y **se juega la
     misma ronda con otra canción**: misma numeración (`Canción 2 de 10` sigue siendo la 2), y quien
     tarareó queda bloqueado en esa ronda (`lockedReason: 'hum_fake'`).
   - La canción de reemplazo sale de la ensalada entre las que no están en la cola ni quemadas,
     primero las que no sonaron en la sala y las menos jugadas. Si no queda ninguna, la ronda
     termina en "Nadie la sacó".
   - Las canciones quemadas quedan en `burned`. Cuentan como escuchadas para la revancha
     (ADR-011) y viajan en el efecto `game_over` junto con la cola.
   - `vote:result` ahora lleva `kind` y `subjectId`, para que la UI muestre "¡Era cualquiera!".

## Consecuencias
- La regla 4 del CLAUDE.md (el título no viaja antes de `round:reveal`) ya tenía una excepción para
  las respuestas dudosas (SPEC §7). La confirmación del tarareo usa la misma: se muestra la canción
  solo cuando el grupo tiene que juzgarla, y si se rechaza, esa canción sale de la partida.
- Al rearmar una ronda con otra canción, el server vuelve a pedir el audio de ese número de ronda
  (`round:intro` de nuevo) y espera la carga nueva antes de que suene.
- Una partida puede quedar esperando en el reveal si alguien conectado nunca toca "Seguimos". Para
  eso está "Siguiente" del host.
