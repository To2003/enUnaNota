# ADR-012 — Rearmar la sala después de un reinicio del server

**Estado:** aceptada (beta test, 2026-12-21)

## Contexto
Las salas viven solo en la memoria del server (SPEC §5). Cuando Render reinicia el proceso (un
deploy, el plan free que se duerme o un crash) se pierden todas: la Pantalla y los celus se
reconectan a un server que no conoce el código y la partida muere con "No encontramos esa sala".
Volver a jugar obligaba a armar otra sala, reimportar los temas y que todos entraran a otro código.
Persistir las salas en la base queda para M5/M6.

## Decisión
1. **`hostToken` firmado.** Deja de ser aleatorio: es `HMAC-SHA256(ROOM_SECRET, "host:" + código)`.
   `ROOM_SECRET` es una variable de entorno del server, así que sobrevive a los reinicios y el
   server puede reconocer al host de un código que ya no tiene en memoria. Sin `ROOM_SECRET` se usa
   uno aleatorio por proceso (sirve igual mientras no se reinicie; en producción se loguea un aviso).
2. **`room:create { restore: { code, hostToken } }`.** Si el token es válido para ese código:
   - si la sala no existe, se crea **con ese mismo código**;
   - si sigue viva, se responde con la sala existente (no se duplica).
   Con un token inválido o sin secreto compartido se crea con un código nuevo, como siempre.
3. **La receta queda en el navegador del host.** Al crear la sala, la web guarda en `localStorage`
   los `deezerIds` y los ajustes (`lasaco:recipe:CODE`). No hace falta mandarle nada nuevo al
   cliente: son los mismos ids que el host ya tenía.
4. **Estado `lost` en el cliente.** Si un `room:join` responde `ROOM_NOT_FOUND` en una sala donde el
   dispositivo ya estaba (o tiene token de jugador o de host), no se da por muerta:
   - el host ve "Se reinició el server…" y el botón **"Rearmar la sala con los mismos N temas"**;
   - los demás ven "Bancá…" y reintentan cada 3 s. Cuando la sala vuelve con el mismo código,
     entran solos con su apodo y avatar (el token viejo ya no existe: vuelven por nombre, ADR-010).
   Si el server no tenía `ROOM_SECRET` y la sala renace con otro código, el host navega al código
   nuevo y los jugadores tienen que entrar a mano.

## Consecuencias
- Se pierde la partida en curso (puntos, ronda, temas que ya salieron y los que sumaron los
  jugadores en el lobby); se recupera la sala, la gente y la ensalada del host.
- Quien tenga el `hostToken` de un código puede rearmarlo: es el mismo poder que ya tenía sobre la
  sala viva. Nadie sin ese token puede quedarse con un código perdido.
- Rotar `ROOM_SECRET` invalida los `hostToken` de las salas vivas: hacerlo solo sin partidas en
  curso.
