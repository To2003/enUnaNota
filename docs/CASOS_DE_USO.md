# Casos de uso — LaSaco

## Actores

| Actor | Descripción |
|---|---|
| **Invitado** | Entra sin mail. Tiene perfil (apodo + avatar) gracias a una sesión anónima de Supabase. Sus stats se guardan y no se pierden si después se registra. |
| **Usuario registrado** | Vinculó mail (magic link) o Google. Puede tener amigos y aparecer en rankings con nombre fijo. |
| **Admin de grupo** | Creador del grupo o promovido. Gestiona miembros, canciones y configuración. |
| **Anfitrión (host)** | Quien crea la partida. Controla el flujo (empezar, saltear, pausar, expulsar). |
| **Pantalla** | Dispositivo que muestra la partida y reproduce el audio en Modo Pantalla (compu/tele). No juega. |
| **Jugador** | Cualquier participante de una partida, con su pulsador. |
| **Sistema** | Server de juego + Supabase + resolver de música. |

## Índice

| ID | Caso de uso | Actor principal | Hito |
|---|---|---|---|
| CU-01 | Entrar como invitado | Invitado | M5 (M4 sin persistencia) |
| CU-02 | Registrarse / vincular mail o Google | Invitado | M5 |
| CU-03 | Editar perfil | Usuario | M5 |
| CU-04 | Crear grupo | Usuario | M5 |
| CU-05 | Invitar al grupo (link / QR) | Miembro | M5 |
| CU-06 | Unirse a un grupo por link | Usuario | M5 |
| CU-07 | Gestionar miembros | Admin | M5 |
| CU-08 | Agregar canción por link de Spotify o Deezer | Miembro | M2/M5 |
| CU-09 | Importar canciones en lote | Miembro | M2/M5 |
| CU-10 | Buscar y agregar canción por nombre | Miembro | M5 |
| CU-11 | Quitar / deshabilitar canción | Miembro / Admin | M5 |
| CU-12 | Crear partida | Anfitrión | M4 |
| CU-13 | Unirse a partida (código / QR / link) | Jugador | M4 |
| CU-14 | Activar sonido del dispositivo | Pantalla / Jugador | M4 |
| CU-15 | Escuchar el fragmento | Jugador | M4 |
| CU-16 | Tocar el pulsador | Jugador | M4 |
| CU-17 | Responder escribiendo | Jugador | M4 |
| CU-18 | Declarar "La tarareo" | Jugador | M4 |
| CU-19 | Votar (tarareo o respuesta dudosa) | Jugador | M4 |
| CU-20 | Extender el fragmento | Sistema / Anfitrión | M4 |
| CU-21 | Revelar canción y ver puntajes | Sistema | M4 |
| CU-22 | Controlar la partida (pausar, saltear, expulsar) | Anfitrión | M4 |
| CU-23 | Reconectarse a una partida | Jugador | M3 |
| CU-24 | Terminar partida y guardar resultados | Sistema | M6 |
| CU-25 | Ver tabla de posiciones del grupo | Miembro | M6 |
| CU-26 | Ver estadísticas personales | Usuario | M6 |
| CU-27 | Agregar amigo / responder solicitud | Usuario | M7 |
| CU-28 | Ver perfil de un amigo y comparar | Usuario | M7 |
| CU-29 | Invitar amigos a una partida | Usuario | M7 |
| CU-30 | Partida rápida sin grupo | Invitado | M4 |
| CU-31 | Jugar en Modo Remoto (audio en todos) | Jugador | M7 |
| CU-32 | Jugar con un pack rápido | Anfitrión | M8 |

---

## Casos detallados (los críticos)

### CU-01 — Entrar como invitado
- **Pre:** ninguna.
- **Flujo principal:**
  1. El usuario abre la web (o un link de invitación).
  2. El sistema crea una sesión anónima en Supabase si no existe.
  3. Pide **apodo** (2–20 caracteres) y deja elegir avatar (emoji + color).
  4. Crea `profiles` con `is_guest = true` y lo lleva a destino (home, grupo o sala).
- **Alternativos:**
  - 3a. Apodo con malas palabras de la lista negra → "Che, elegí otro apodo".
  - 2a. Supabase caído → igual puede jugar una partida rápida (CU-30) sin persistencia; se avisa "Esta partida no va a sumar stats".
- **Post:** existe perfil invitado con `user_id` estable en ese navegador.

### CU-02 — Registrarse / vincular mail o Google
- **Pre:** sesión invitado activa.
- **Flujo principal:**
  1. Desde perfil toca "Guardar mi cuenta".
  2. Elige **Google** o **mail** (magic link).
  3. El sistema **vincula la identidad al mismo `user_id`** (no crea usuario nuevo).
  4. Marca `is_guest = false` y le pide un `username` único (para amigos).
- **Alternativos:**
  - 3a. Ese mail/Google ya tiene cuenta → ofrece "Entrar con esa cuenta" y avisa que las stats del invitado **se fusionan** (job de merge: reasigna `match_players`, `group_members`, `group_tracks.added_by`).
- **Post:** cuenta permanente, stats intactas.

### CU-08 — Agregar canción por link
- **Pre:** miembro del grupo (o anfitrión de partida rápida).
- **Flujo principal:**
  1. Pega un link `open.spotify.com/track/...` o `deezer.com/track/...`.
  2. El sistema resuelve metadatos (Spotify: oEmbed + OpenGraph; Deezer: API).
  3. Busca el match en Deezer y calcula confianza.
  4. Si la confianza ≥ 0.85 → agrega directo y muestra la tarjeta (tapa, título, artista) con "▶ escuchar preview".
  5. Guarda en `tracks` (caché global) y `group_tracks`.
- **Alternativos:**
  - 4a. Confianza < 0.85 → muestra **"¿Es esta?"** con hasta 3 candidatos; el usuario elige o cancela.
  - 4b. El track no tiene preview en Deezer → "Esta no la podemos hacer sonar 😕" y no se agrega.
  - 1a. Pega un link de **playlist o álbum de Spotify** → se importa entero (deriva a CU-09, ADR-013). Si no se puede leer (privada, Spotify cambió la página) → "No pudimos leer esa playlist. Fijate que sea pública; si sigue fallando, en la app de compu: Ctrl+A, Ctrl+C y pegá acá".
  - 5a. Ya estaba en el pool → "Ya está en la ensalada (la subió Juan)".
- **Post:** canción jugable en el pool.

### CU-09 — Importar canciones en lote
- **Flujo principal:**
  1. Pega un texto con muchos links (uno por línea) **o** un link de playlist de Deezer, o de playlist/álbum de Spotify (ADR-013).
  2. El sistema los encola y resuelve de a tandas respetando el rate limit de Deezer (50 req / 5 s).
  3. Muestra progreso ("23/40") y un resumen: agregadas / dudosas / sin preview / repetidas.
  4. Las dudosas quedan en una bandeja "Revisar" para confirmar con CU-08 4a.
- **Reglas:** máximo 200 canciones por importación; máximo 1000 por grupo.

### CU-12 — Crear partida
- **Pre:** perfil (invitado sirve). Si es de grupo, ser miembro.
- **Flujo principal:**
  1. Elige origen: **grupo** (usa su pool), **pegar links** (CU-30) o **pack** (CU-32).
  2. Elige **modo**: Pantalla (default) o Remoto.
  3. Configura (con defaults): cantidad de canciones (10), duración del fragmento (1 nota ≈ 1 s), extensiones (1s→2s→4s→8s, on), "tu canción no la podés tocar" (on), penalidad por error (off), tiempo para responder (15 s), tiempo de voto (12 s), puntaje por velocidad (off).
  4. El sistema crea la sala en el server de juego con **código de 6 letras** y muestra QR + link.
  5. Lobby: ve quién entra en vivo; con al menos 1 jugador conectado habilita "Arrancar" (ADR-011).
- **Alternativos:**
  - 3a. El pool tiene menos canciones que las pedidas → ajusta al máximo disponible y avisa.
  - 4a. Server dormido (Render) → pantalla "Despertando el server…" con reintentos.

### CU-16 — Tocar el pulsador
- **Pre:** fase `BUZZ_OPEN` (o durante el fragmento); el jugador no está bloqueado en esta canción.
- **Flujo principal:**
  1. Toca el botón gigante **¡YO!** (o barra espaciadora en compu).
  2. El cliente vibra (si puede) y manda `buzz` con su `clientSeq`.
  3. El server registra hora de llegada, aplica compensación de latencia y abre ventana de 150 ms.
  4. Al cerrar la ventana elige al ganador y pausa el audio en todos.
  5. Pantalla: "**¡Tocó Juli!**" con su avatar. Ganador: pasa a CU-17/CU-18. Resto: "Esperá…".
- **Alternativos:**
  - 1a. Jugador bloqueado (ya erró esta canción o la subió él) → botón gris con motivo.
  - 3a. Toque antes de que arranque el fragmento → se ignora (anti-spam: si toca 3 veces antes de tiempo, queda bloqueado esa canción).

### CU-17 — Responder escribiendo
- **Flujo principal:**
  1. Le aparece un input con cuenta regresiva (15 s).
  2. Escribe el nombre de la canción y envía.
  3. El server compara con el matching difuso (SPEC §10):
     - **≥ 0.85** → correcta: suma punto, CU-21.
     - **0.60–0.85** → dudosa: pasa a votación "¿Vale?" (CU-19) mostrando lo que escribió vs la respuesta. Como la respuesta ya se vio, si el voto la rechaza la canción se quema y se revela sin puntos.
     - **< 0.60** → incorrecta: queda bloqueado en esta canción; se reanuda el fragmento y se reabre el pulsador para los demás.
- **Alternativos:**
  - 1a. Se acaba el tiempo → cuenta como incorrecta.
  - 2a. Toca "La tarareo" en vez de escribir → CU-18.

### CU-18 — Declarar "La tarareo"
- **Flujo principal:**
  1. El ganador toca **"La tarareo / La canto"**.
  2. Pantalla y celus: "Juli dice que la tararea 🎤 — ¡que la cante!". Timer de 12 s.
  3. Juli la canta en voz alta (o por la llamada en Modo Remoto). La app **no graba audio**.
  4. Se abre la votación para todos menos Juli (CU-19). **La respuesta NO se muestra antes de votar** (votan si suena a algo coherente con lo que sonó).
  5. Si el voto aprueba, **aparece la canción y suena**: "¿Era esta la que tarareó Juli?". Los mismos votantes confirman (CU-19; si vence el tiempo con empate o sin votos, se aprueba). ADR-014.
  6. **Con juez (ADR-015):** no hay confirmación. Los votantes (todos menos Juli y el juez) eligen Sí / No sé / No. Si no gana claro Sí o No, "El juez está escuchando… 🎧": el juez escucha la canción en su celu, sin apuro, y dice Sí o No. No → Juli pierde 1 punto, queda bloqueada y la misma canción sigue para el resto.
- **Post:** confirmada → suma los puntos y se revela. Rechazada en el primer voto → Juli queda bloqueada y se reabre el pulsador. Rechazada en la confirmación → "¡Era cualquiera!": Juli pierde 1 punto, la canción se quema y **se juega la misma ronda con otra canción**, con Juli bloqueada. Si no quedan canciones de reemplazo, "Nadie la sacó".

### CU-19 — Votar
- **Pre:** hay una votación abierta (tarareo o respuesta dudosa).
- **Flujo principal:**
  1. Cada votante elegible ve 👍 "La pegó" / 👎 "Ni ahí".
  2. Elegibles = jugadores conectados menos el que respondió.
  3. Se cierra cuando: 👍 > mitad de elegibles, o 👎 ≥ mitad de elegibles, o vence el timer.
  4. Al vencer: gana 👍 si 👍 > 👎; **empate o nadie votó = rechazada**.
- **Con juez (ADR-015):** aparece una tercera opción 🤷 "No sé". Sí o No ganan solo con más votos que cada otra opción; "No sé" ganando, cualquier empate o nadie votando → decide el juez. Las respuestas dudosas van directo al juez (el resto no ve la respuesta).
- **Post:** si aprueba → suma punto (método `hum` o `typed_vote`). Si rechaza un **tarareo** → queda bloqueado y se reabre el pulsador. Si rechaza una **dudosa** → la canción se quema y se revela sin puntos.

### CU-20 — Extender el fragmento
- **Flujo:** si nadie toca en 5 s desde que terminó el fragmento, el sistema reproduce el siguiente nivel (1s → 2s → 4s → 8s). Cada nivel baja el puntaje (3 → 2 → 1 → 1). Tras el último nivel + 8 s sin toques → "Nadie la sacó" → revela (CU-21) sin puntos.

### CU-21 — Revelar y puntuar
- **Flujo:** pantalla muestra tapa + título + artista + quién la subió + quién la sacó y cómo; suena el preview (hasta 15 s). Cada jugador toca **"Seguimos"** en el celu y la Pantalla muestra "Listos 2 de 4". Cuando lo tocaron todos los conectados (o el host toca "Siguiente"), se ve la tabla parcial y arranca la próxima (ADR-014).

### CU-23 — Reconectarse
- **Flujo:** si el socket se corta, el cliente reintenta con `roomCode + playerToken` (guardado en `localStorage`). Si perdió el token (otro navegador, borró datos), entra con el **mismo apodo** y recupera el lugar mientras ese jugador figure desconectado (ADR-010). El server lo reengancha a su lugar con su puntaje y le manda un `room:snapshot` con la fase actual. Si pasaron > 2 min se lo marca ausente (no cuenta para votos).
- **Alternativo (reinicio del server):** la sala ya no existe → el host ve "Rearmar la sala con los mismos N temas" y la recrea con el mismo código; los demás quedan esperando y vuelven a entrar solos con su apodo. Se pierde la partida en curso, no la sala ni la ensalada (ADR-012).

### CU-24 — Terminar partida y guardar
- **Flujo:** tras la última canción → podio animado → el server (con service role) inserta `matches`, `match_players`, `match_rounds` en una transacción (RPC) y actualiza `group_tracks.times_played`. Si falla, reintenta 3 veces y guarda en cola local del server.

### CU-24b — Revancha
- **Pre:** fase `GAME_OVER`; ser host.
- **Flujo:** el host toca **"Revancha"** → la sala vuelve al lobby con los mismos jugadores, la misma ensalada y los puntos en cero (sin volver a importar). Al arrancar elige **"Los que no salieron (quedan N)"** o **"Mezclar todo de nuevo"** (ADR-011).
- **Alternativos:** ya sonaron todos los temas → "Los que no salieron" queda deshabilitado hasta que alguien sume más; los que se fueron no vuelven y los desconectados pueden volver con su apodo.

### CU-25 — Tabla de posiciones del grupo
- **Flujo:** pestaña "Tabla" del grupo con filtros **Histórica / Este mes**. Columnas: posición, jugador, puntos, partidas, victorias, % aciertos, tiempo de reacción promedio. Destacados: "Más rápido", "Rey del tarareo", "La que más subió".

### CU-26 — Estadísticas personales
- Partidas, victorias, canciones sacadas, % por método (escrita/tarareo), reacción media y récord, artista que más sacás, racha máxima, grupos.

### CU-27/28 — Amigos
- Buscar por `username` → enviar solicitud → el otro acepta/rechaza. Perfil de amigo: stats + comparación cara a cara (partidas juntos, quién ganó más). Solo usuarios registrados pueden tener amigos (los invitados ven "Guardá tu cuenta para sumar amigos").

### CU-29 — Invitar amigos a partida
- Desde el lobby, "Invitar amigos" → lista de amigos → les llega notificación in-app (Supabase Realtime) con link a la sala.

### CU-30 — Partida rápida sin grupo
- Anfitrión pega links o una playlist de Deezer en el momento → se crea sala efímera. Resultados se guardan en stats personales pero no en ningún grupo.

### CU-31 — Modo Remoto
- Igual que Modo Pantalla, pero el audio suena en cada dispositivo al mismo tiempo (sync de reloj, SPEC §8). Cada jugador ve su propia vista de juego. Recomendado jugar en llamada para el tarareo.

### CU-32 — Pack rápido
- Lista curada de playlists públicas de Deezer por género ("Cumbia", "Rock nacional", "Reggaetón viejo", "Previa"). Se elige una y se sortean N canciones.
