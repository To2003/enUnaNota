# ADR-009 — Aclaraciones del motor (M1–M4)

Huecos del SPEC que hubo que decidir para implementar. Todos están cubiertos por tests en `packages/shared/src/engine`.

| Tema | Decisión |
|---|---|
| Toque "antes de tiempo" | Cuenta como temprano un toque en `ROUND_INTRO` o en `SNIPPET_PLAYING` cuyo tiempo compensado es anterior a `startAt` (el audio todavía no suena por el margen de 400 ms). 3 tempranos → bloqueado `spam`. |
| Corte de audio al tocar | El audio se corta con el **primer** toque válido (no al cerrar la ventana de 150 ms), para que se sienta inmediato. |
| Ganador del toque desconectado al cerrar la ventana | Se trata como respuesta incorrecta (bloqueo + se repite el nivel). |
| Votación sin votantes elegibles | Si no queda nadie que pueda votar (al abrir o porque se desconectaron todos), se **aprueba**: no hay quién la objete. |
| Votante que se desconecta | Sale del padrón y su voto se descarta; se reevalúan los umbrales. |
| Dudosa rechazada | Además de quemar la canción (REVEAL sin puntos), cuenta como error: suma `wrong` en stats y aplica `wrongPenalty`. |
| `progressiveSnippets = false` | Se repite el nivel 1 tantas veces como niveles haya; siempre vale `pointsByLevel[0]`. |
| `SCOREBOARD` | Dura 4 s (constante `scoreboardMs`) o hasta `host:next`. |
| Pausa durante el fragmento | Al reanudar se vuelve a tocar el nivel actual desde el principio. En el resto de fases se restauran los timers con su remanente. |
| Pausa durante `ROUND_INTRO` | Si el audio carga mientras está pausado se recuerda, pero no arranca hasta reanudar. |
| Expulsado / se fue durante la partida | Desaparece de la tabla y del podio; no puede volver a esa sala. |
| Latencia del pulsador | La mide el **server** con `time:probe` (S→C con ack), no la reporta el cliente: así no se puede mentir el ping. El cliente sigue usando `time:ping` para sincronizar su reloj (§8.4). |
| Canciones de partida rápida (M4) | Las que pega el host al crear la sala no tienen `addedBy` (no bloquean a nadie). Las que suma cada jugador desde el lobby (`room:add_tracks`) quedan a su nombre y le aplican `ownSongsLocked`. |
| `room:snapshot` | Se emite después de **cada** cambio de estado (no solo al unirse). Los eventos puntuales (`buzz:won`, `vote:open`, …) se mantienen para animaciones y sonidos. |
