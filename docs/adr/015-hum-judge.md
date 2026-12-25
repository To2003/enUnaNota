# ADR-015 — Juez del tarareo

**Estado:** aceptada (beta test, 2026-12-25)

## Contexto
Con la confirmación del tarareo de ADR-014 aparecieron dos problemas jugando:
1. El grupo vota sobre algo que muchas veces no conoce. Si Juli tararea bien "Flaca" y Tomi
   asegura que era otra, el grupo le cree a Tomi: Juli pierde un punto y queda afuera aunque
   la había sacado.
2. Mostrar la canción para confirmar la quema para todos, incluso para quien la sabía y no llegó
   a tocar.

Hace falta alguien que **sepa** qué está sonando y pueda escucharla sin que el resto se entere: un
juez.

## Decisión
1. **Ajuste `judgeMode`** (`none` | `rotate` | `fixed`) y `judgeId` (para `fixed`).
   - `none`: como hasta ahora (votos y confirmación de ADR-014).
   - `rotate` (lo que propone la pantalla de "Armar partida"): cada ronda juzga otro jugador, por
     orden de llegada. Si quien **subió la canción** está conectado, juzga esa ronda (ya la conoce
     y con `ownSongsLocked` tampoco la iba a poder tocar).
   - `fixed`: el host elige al juez **en el lobby**, entre los que entraron (`host:judge`), porque
     quien crea la sala suele ser la Pantalla. El juez fijo **no juega**: no toca nunca y no
     aparece en la tabla ni en el podio.
   - Hace falta al menos otro jugador conectado. Si no, la ronda va sin juez (en `fixed`, `host:start`
     responde `NO_JUDGE`).
2. **El juez de la ronda** queda bloqueado para tocar (`lockedReason: 'judge'`) y recibe por
   socket, **solo él**, `judge:track` con la canción y un `audioUrl` de un solo uso para
   escucharla en el celu cuando quiera. La UI la muestra tapada, con "Ver la canción" /
   "Esconder", y le pide auriculares. Si se reconecta a mitad de ronda, se le manda de nuevo.
   Es la única excepción a la regla 4 de CLAUDE.md: el título viaja antes del reveal, pero solo
   al socket del juez.
3. **Voto con juez: Sí / No sé / No** (`vote:cast` acepta `unsure` solo si hay juez). Votan
   todos menos quien respondió y el juez.
   - **Sí** gana solo si tiene más votos que cada una de las otras opciones (o más de la mitad de
     los votantes) → puntos y reveal.
   - **No** gana igual → quien tarareó queda bloqueado y **pierde 1 punto** (`HUM_FAKE_PENALTY`); la
     misma canción sigue para el resto (nadie la vio, no se quema).
   - Cualquier otro resultado (gana "No sé", empate de cualquier tipo, nadie votó a tiempo o no
     hay votantes) → fase **`JUDGING`**: **sin tiempo**, el juez escucha y dice Sí o No
     (`judge:verdict`). Mismo resultado que arriba.
4. **Respuestas dudosas** (0.60–0.85) con juez: van **directo** a `JUDGING`. El resto no ve lo
   escrito contra la respuesta, así que si el juez la rechaza cuenta como error normal (bloqueo,
   `wrongPenalty`) y la canción sigue sonando.
5. Con juez **no hay** confirmación `hum_confirm` ni ronda repetida con otra canción: la canción
   nunca se muestra a todos antes del reveal.
6. **Si el juez se desconecta** en `JUDGING`, decide el host desde su dispositivo, salvo que el
   juzgado sea el propio host. `JUDGING` se puede pausar y saltear como cualquier fase de ronda.
7. `vote:result` lleva `unsure` y `decidedBy: 'group' | 'judge'`; el estado público expone
   `judgeId` (de la ronda en curso) y `vote.unsure`.

## Consecuencias
- El juez de turno se pierde esa ronda. En `rotate` se reparte; en `fixed` es un rol de
  conductor.
- El juez puede hacer trampa (decir que sí a un amigo). Es un juego entre amigos: lo aceptamos;
  la Pantalla muestra quién decidió ("El juez dijo que sí").
- Hay que confiar en que el juez no muestre su celu. Por eso la canción arranca tapada.
- En `rotate` con quien subió la canción conectado, el que más canciones subió juzga más seguido.
