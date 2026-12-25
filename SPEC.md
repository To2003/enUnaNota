# SPEC — LaSaco (nombre de trabajo)

Juego web multijugador estilo **"En una nota"**: suena un fragmento de una canción, el primero que toca el pulsador la dice o la tararea, y el grupo valida. Para celu y compu, con grupos persistentes, pool de canciones propio, stats, tablas de posiciones y amigos.

- Análisis y decisiones de alto nivel: `docs/ANALISIS.md`
- Casos de uso (CU-xx): `docs/CASOS_DE_USO.md`
- Este documento es la **fuente de verdad** técnica. Si algo del código contradice el SPEC, se corrige el código o se actualiza el SPEC con un ADR (§18).

---

## 1. Objetivos

1. Que una partida en la previa arranque en **< 60 segundos** desde que alguien abre el link.
2. Que el pulsador se sienta **justo** aunque los celus tengan distinto ping.
3. Que el grupo tenga **memoria**: canciones de ustedes, historial y tabla.
4. **Costo $0**: Vercel Hobby + Render free + Supabase free + Deezer API pública. Nada que pida tarjeta.

### No objetivos (por ahora)
- Reproducir canciones completas.
- Grabar o analizar audio del micrófono.
- Monetización, publicidad, app nativa en stores (es PWA instalable).

---

## 2. Glosario

| Término | Significado |
|---|---|
| **Grupo** | Comunidad persistente (ej. "Los del vóley"). Tiene miembros, pool de canciones y tabla. |
| **Pool / Ensalada** | Canciones cargadas en un grupo. |
| **Partida / Sala** | Sesión en vivo con código de 6 letras. Puede salir de un grupo o ser rápida. |
| **Ronda** | Una canción dentro de la partida. |
| **Fragmento** | Tramo de audio que suena (nivel 1 = ~1 s). |
| **Nivel** | Escalón de extensión del fragmento: 1s → 2s → 4s → 8s. |
| **Pulsador** | Botón "¡YO!" del jugador. |
| **Pantalla** | Dispositivo que muestra la partida y reproduce el audio (Modo Pantalla). |
| **Tarareo** | Responder cantando en voz alta; lo valida el voto del grupo. |
| **Bloqueado** | Jugador que no puede pulsar en la ronda actual (erró, subió la canción, o spameó). |

---

## 3. Reglas del juego

### 3.1 Flujo de una ronda
1. Se elige la próxima canción del pool (aleatorio sin repetición, priorizando las menos jugadas en el grupo).
2. Suena el **fragmento nivel 1**.
3. El pulsador se habilita **cuando empieza a sonar** el fragmento.
4. Si alguien toca → el audio se corta en todos y el ganador del toque responde (**escribiendo** o **"La tarareo"**).
5. Correcta → suma puntos y se revela. Incorrecta → el jugador queda bloqueado en esta ronda, se repite el fragmento del nivel actual y se reabre el pulsador para los demás. Tarareo aprobado → se muestra la canción y el grupo confirma que era esa; si dice que no, quien tarareó pierde 1 punto y se juega la misma ronda con otra canción, sin él (ADR-014).
8. En el reveal, cada jugador toca **"Seguimos"**; cuando lo tocaron todos los conectados (o el host toca "Siguiente") se pasa a la tabla y a la próxima (ADR-014).
6. Si nadie toca durante `extendAfterMs` (5 s) tras terminar el fragmento → sube de nivel.
7. Pasado el último nivel + `giveUpAfterMs` (8 s) sin aciertos → "Nadie la sacó", se revela sin puntos.

### 3.2 Configuración de partida (`MatchSettings`)

| Clave | Tipo | Default | Rango |
|---|---|---|---|
| `mode` | `'screen' \| 'remote'` | `'screen'` | — |
| `songCount` | int | 10 | 3–50 |
| `snippetLevelsMs` | int[] | `[1000, 2000, 4000, 8000]` | 1–6 niveles, 300–15000 ms |
| `progressiveSnippets` | bool | true | si false, solo nivel 1 y se repite |
| `pointsByLevel` | int[] | `[3, 2, 1, 1]` | mismo largo que niveles |
| `speedBonus` | bool | false | +1 si acierta en < 1.5 s desde que arrancó el fragmento |
| `wrongPenalty` | int | 0 | 0–2 (se resta, mínimo 0 total) |
| `ownSongsLocked` | bool | true | quien subió la canción no puede pulsar |
| `answerTimeMs` | int | 15000 | 5000–30000 |
| `voteTimeMs` | int | 12000 | 5000–30000 |
| `extendAfterMs` | int | 5000 | 2000–15000 |
| `giveUpAfterMs` | int | 8000 | 3000–20000 |
| `allowTyping` | bool | true | — |
| `allowHumming` | bool | true | al menos uno de los dos en true |
| `revealMs` | int | 6000 | 3000–15000 (sin uso desde ADR-014: el reveal espera el "Seguimos" de todos) |
| `judgeMode` | `'none'\|'rotate'\|'fixed'` | `none` (la pantalla de "Armar partida" propone `rotate`) | juez del tarareo (ADR-015) |
| `judgeId` | string \| null | null | juez fijo, elegido en el lobby (`host:judge`); no juega |

### 3.3 Puntaje
- Acierto: `pointsByLevel[nivelActual]` (+1 si `speedBonus` y reacción < 1500 ms).
- Error: `-wrongPenalty` (el total nunca baja de 0).
- Tarareo aprobado y confirmado: mismos puntos que escrita.
- Tarareo rechazado en la confirmación: **-1** fijo (el total nunca baja de 0), ADR-014.
- Con juez (ADR-015): tarareo rechazado por el grupo o por el juez: **-1** fijo; respuesta dudosa rechazada por el juez: `-wrongPenalty`.
- Empates al final: gana el de **menor reacción promedio en aciertos**; si persiste, comparten puesto.

### 3.4 Bloqueos
- `ownSongsLocked` → el `added_by` del track está bloqueado esa ronda. **Si todos los jugadores conectados quedarían bloqueados** (ej. partida de 1 jugador real), se ignora el bloqueo.
- Erró en esta ronda → bloqueado.
- Anti-spam: 3 toques **antes** de que arranque el fragmento → bloqueado esa ronda.

---

## 4. Modos y vistas por rol

### 4.1 Modo Pantalla (default, tipo Kahoot)
- **Pantalla** (`/p/[code]/screen`): QR + código en lobby; durante el juego muestra visualizador de audio, quién tocó, timer, votos en vivo, reveal, tabla. **Solo ella reproduce audio.**
- **Jugador** (`/p/[code]`): pulsador gigante, input de respuesta, botón tarareo, botones de voto, su puntaje y posición.
- El host puede ser a la vez la Pantalla (desde compu) o un jugador con permisos de host desde su celu.

### 4.2 Modo Remoto (cada uno en su casa)
- No hay Pantalla. Cada jugador ve **vista combinada** (estado del juego + su pulsador) y **el audio suena en todos** sincronizado (§8.4).
- Recomendado con llamada (Discord/WhatsApp) para el tarareo; la app lo sugiere en el lobby.

### 4.3 Rutas (Next.js App Router)

| Ruta | Descripción |
|---|---|
| `/` | Home: "Jugar ya" (partida rápida), "Unirme con código", mis grupos |
| `/onboarding` | Apodo + avatar (CU-01) |
| `/g/new` | Crear grupo |
| `/g/[groupId]` | Grupo: tabs **Jugar**, **Canciones**, **Tabla**, **Miembros**, **Ajustes** |
| `/join/[inviteCode]` | Aceptar invitación a grupo |
| `/p/new` | Configurar partida (desde grupo, links o pack) |
| `/p/[code]` | Vista jugador (o combinada en remoto) |
| `/p/[code]/screen` | Vista Pantalla |
| `/u/[username]` | Perfil público de usuario / amigo |
| `/me` | Mi perfil, stats, cuenta, amigos |
| `/como-se-juega` | Tutorial |

---

## 5. Arquitectura

```
                 ┌────────────────────────────┐
                 │  apps/web (Next.js, Vercel)│
  Celus / Compus │  UI, auth UI, CRUD grupos  │
  ─────────────► │  route handlers /api/*     │──────┐
        │        └────────────────────────────┘      │ supabase-js (anon key + RLS)
        │ Socket.IO (wss)                            ▼
        │        ┌────────────────────────────┐   ┌──────────────────────┐
        └──────► │ apps/server (Node, Render) │──►│ Supabase             │
                 │ salas en memoria, motor    │   │ Auth (anónima/email/ │
                 │ de juego autoritativo,     │   │ Google), Postgres,   │
                 │ resolver música, proxy     │   │ RLS, Realtime (notifs│
                 │ de audio                   │   └──────────────────────┘
                 └─────────────┬──────────────┘     service role (solo server)
                               │ HTTPS
                               ▼
                 api.deezer.com  ·  open.spotify.com/oembed (+ OpenGraph)
```

### 5.1 Monorepo

```
lasaco/
├─ apps/
│  ├─ web/                 # Next.js 15+, TS, Tailwind, App Router
│  │  ├─ app/ ...          # rutas §4.3
│  │  ├─ components/       # ui/, game/, group/
│  │  ├─ lib/              # supabase client, socket client, audio engine
│  │  └─ public/sfx/       # sonidos propios (buzz, correcto, error, tick)
│  └─ server/              # Node 22+, TS, Socket.IO, Fastify (HTTP)
│     ├─ src/rooms/        # RoomManager, Room (envoltorio del motor)
│     ├─ src/music/        # resolver Spotify/Deezer, cache, proxy audio
│     ├─ src/time/         # clock sync, latencia
│     ├─ src/persistence/  # escritura de resultados a Supabase
│     └─ src/http/         # /health, /audio/:token, /resolve
├─ packages/
│  └─ shared/
│     ├─ src/engine/       # máquina de estados PURA (sin IO) + scoring + votos
│     ├─ src/matching/     # normalización + similitud de títulos
│     ├─ src/protocol/     # eventos Socket.IO: tipos + schemas zod
│     └─ src/types/        # MatchSettings, PublicRoomState, etc.
├─ supabase/
│  ├─ migrations/          # SQL versionado
│  └─ seed.sql
├─ docs/ (ANALISIS.md, CASOS_DE_USO.md, adr/)
├─ SPEC.md · CLAUDE.md · KICKOFF.md
└─ .claude/skills/         # skills del proyecto
```

### 5.2 Principios
- **El motor de juego (`packages/shared/engine`) es puro**: recibe `(state, action, now)` y devuelve `{state, effects[]}`. Sin timers, sin red, sin `Date.now()` adentro. El server ejecuta los efectos (programar timers, emitir eventos, persistir). Esto permite testear todo el juego con tests unitarios y relojes falsos.
- **Server autoritativo**: el cliente nunca decide puntos, ganador de toque ni validez de respuesta.
- **El título de la canción no viaja al cliente hasta el reveal.**
- Validar **todo** input de socket con zod antes de pasarlo al motor.

---

## 6. Modelo de datos (Supabase / Postgres)

```sql
-- PERFILES ---------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  username     citext unique,               -- null mientras es invitado
  display_name text not null check (char_length(display_name) between 2 and 20),
  avatar_emoji text not null default '🎵',
  avatar_color text not null default '#7C3AED',
  is_guest     boolean not null default true,
  created_at   timestamptz not null default now()
);

-- AMIGOS -------------------------------------------------------------------
create type friendship_status as enum ('pending','accepted');
create table public.friendships (
  requester_id uuid not null references profiles(id) on delete cascade,
  addressee_id uuid not null references profiles(id) on delete cascade,
  status       friendship_status not null default 'pending',
  created_at   timestamptz not null default now(),
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- evitar duplicado invertido
create unique index friendships_pair_uq
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

-- GRUPOS -------------------------------------------------------------------
create type group_role as enum ('owner','admin','member');
create table public.groups (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 2 and 40),
  emoji        text not null default '🎶',
  owner_id     uuid not null references profiles(id),
  invite_code  text not null unique,         -- 10 chars url-safe, rotable
  settings     jsonb not null default '{}',  -- MatchSettings por defecto del grupo
  created_at   timestamptz not null default now()
);
create table public.group_members (
  group_id  uuid references groups(id) on delete cascade,
  user_id   uuid references profiles(id) on delete cascade,
  role      group_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- CATÁLOGO (caché global, NO guarda URL de preview porque expira) -----------
create table public.tracks (
  id          uuid primary key default gen_random_uuid(),
  deezer_id   bigint not null unique,
  spotify_id  text unique,
  title       text not null,
  title_norm  text not null,               -- normalizado para matching (§10)
  artist      text not null,
  album       text,
  cover_url   text,
  duration_s  int,
  isrc        text,
  aliases     text[] not null default '{}',-- títulos alternativos aceptados
  created_at  timestamptz not null default now()
);
create table public.group_tracks (
  group_id     uuid references groups(id) on delete cascade,
  track_id     uuid references tracks(id),
  added_by     uuid references profiles(id),
  added_at     timestamptz not null default now(),
  times_played int not null default 0,
  disabled     boolean not null default false,
  primary key (group_id, track_id)
);

-- PARTIDAS -----------------------------------------------------------------
create table public.matches (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid references groups(id) on delete set null,
  room_code   text not null,
  mode        text not null check (mode in ('screen','remote')),
  settings    jsonb not null,
  started_at  timestamptz not null,
  ended_at    timestamptz not null,
  winner_id   uuid references profiles(id)
);
create table public.match_players (
  match_id        uuid references matches(id) on delete cascade,
  user_id         uuid references profiles(id),
  display_name    text not null,             -- snapshot
  final_score     int not null,
  position        int not null,
  correct_typed   int not null default 0,
  correct_hum     int not null default 0,
  wrong           int not null default 0,
  avg_reaction_ms int,
  best_reaction_ms int,
  primary key (match_id, user_id)
);
create table public.match_rounds (
  id           uuid primary key default gen_random_uuid(),
  match_id     uuid references matches(id) on delete cascade,
  round_no     int not null,
  track_id     uuid references tracks(id),
  winner_id    uuid references profiles(id),
  method       text check (method in ('typed','typed_vote','hum','none')),
  level        int,
  reaction_ms  int,
  unique (match_id, round_no)
);

-- NOTIFICACIONES (invitaciones a partida, solicitudes de amistad) ----------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  kind       text not null check (kind in ('friend_request','match_invite','group_invite')),
  payload    jsonb not null,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
```

### 6.1 Vistas
- `group_leaderboard(group_id, user_id, points, matches, wins, correct, accuracy, avg_reaction_ms)` — agrega `match_players` de partidas del grupo. Variante `group_leaderboard_month` filtrando `started_at >= date_trunc('month', now())`.
- `user_stats(user_id, ...)` — totales personales, artista más acertado (join `match_rounds` → `tracks`), racha máxima (window function).

### 6.2 RLS (resumen)
- `profiles`: select público (solo columnas no sensibles); update solo `id = auth.uid()`.
- `groups` / `group_members` / `group_tracks`: select/insert solo miembros (`exists` en `group_members`); borrar miembros/canciones ajenas solo `owner/admin`. Unirse por invite: RPC `join_group(invite_code)` `security definer`.
- `tracks`: select para autenticados; **insert solo service role** (lo hace el server tras resolver).
- `matches`, `match_players`, `match_rounds`: select si sos jugador o miembro del grupo; **insert solo service role**. Escritura vía RPC `save_match(payload jsonb)` transaccional.
- `friendships`: select si sos parte; insert como requester; update (aceptar) solo addressee.
- `notifications`: solo el dueño.
- Índices: `group_tracks(group_id)`, `match_players(user_id)`, `matches(group_id, started_at desc)`, `match_rounds(match_id)`.

### 6.3 Invitado → registrado
- Auth anónima de Supabase al primer ingreso (con **Cloudflare Turnstile** como captcha para frenar abuso).
- Vincular: `linkIdentity({ provider: 'google' })` o `updateUser({ email })` + confirmación. Mismo `auth.uid()` → no se pierde nada.
- Si la identidad ya existía en otra cuenta: RPC `merge_guest_into(target_user)` (service role) que reasigna filas y borra el invitado.
- Invitados inactivos > 90 días sin partidas: job de limpieza (pg_cron).

---

## 7. Máquina de estados de la partida

```
LOBBY ──start──► ROUND_INTRO ──► SNIPPET_PLAYING ──fin fragmento──► BUZZ_WAIT
                     ▲                 │  ▲                           │   │
                     │            buzz │  │ reanudar (error/rechazo)  │   │ timeout extendAfterMs
                     │                 ▼  │                           │   ▼
                     │            BUZZ_RESOLVING (ventana 150ms)◄─buzz┘  ¿hay más niveles?
                     │                 │                                  ├─sí─► SNIPPET_PLAYING (nivel+1)
                     │                 ▼                                  └─no─► (giveUpAfterMs) REVEAL (sin ganador)
                     │             ANSWERING ──typed──► (match ≥.85) ─────────► REVEAL
                     │               │   │            (0.60–0.85) ─► VOTING
                     │               │   └─hum──────────────────────► VOTING
                     │               └─timeout / <0.60 ─► (bloquear) SNIPPET_PLAYING (mismo nivel)
                     │                                   VOTING ─aprobado (dudosa)─► REVEAL
                     │                                          ─aprobado (tarareo)─► VOTING hum_confirm (se muestra la canción)
                     │                                          ─rechazado (tarareo)─► (bloquear) SNIPPET_PLAYING
                     │                                          ─rechazado (dudosa)──► REVEAL sin puntos
                     │                                   VOTING hum_confirm ─sí─► REVEAL
                     │                     con juez: VOTING ─No sé / empate / sin votos─► JUDGING (sin tiempo)
                     │                               ANSWERING ─dudosa──────────────────► JUDGING
                     │                               JUDGING ─juez Sí─► REVEAL   ─juez No─► (bloquear) SNIPPET_PLAYING
                     ├──── misma ronda, otra canción ◄───────────────────────── ─no─ (-1, bloqueado)
                     │                                   REVEAL ──todos "Seguimos" / host:next──► SCOREBOARD
                     └───────────── quedan rondas ◄──────────── SCOREBOARD ──última──► GAME_OVER
PAUSED: cualquier fase ↔ PAUSED (solo host; congela timers guardando el remanente)
GAME_OVER ──rematch──► LOBBY (mismos jugadores y temas, puntos en cero; ADR-011)
```

- Si todos los conectados no bloqueados = 0 → salta directo a REVEAL sin ganador.
- **Voto por respuesta dudosa:** para poder juzgar, se muestra lo escrito **y la respuesta real**. Por eso, si se rechaza, la canción "se quemó": va a REVEAL **sin puntos** (no vuelve a SNIPPET_PLAYING). El rechazo de un **tarareo** sí vuelve a SNIPPET_PLAYING, porque la respuesta no se mostró.
- **Confirmación del tarareo (ADR-014):** un tarareo aprobado abre un segundo voto (`hum_confirm`) con la canción a la vista y sonando. Sí (o empate al vencer) → puntos y REVEAL. No → -1 para quien tarareó, la canción se quema y la misma ronda se juega con otra canción de la ensalada, con él bloqueado (`hum_fake`). Sin canciones de reemplazo → REVEAL sin ganador.
- **Juez del tarareo (ADR-015):** con `judgeMode` ≠ `none`, cada ronda tiene un juez (bloqueado para tocar) que ve y escucha la canción en su celu. El voto es Sí / No sé / No: Sí o No ganan solo con más votos que cada otra opción; si no, pasa a `JUDGING` y decide el juez sin límite de tiempo. Tarareo rechazado → -1, bloqueado y la misma canción sigue. Las dudosas van directo al juez. No hay `hum_confirm` ni reemplazo de canción. Juez desconectado → decide el host (nunca sobre su propia respuesta).
- **"Seguimos" (ADR-014):** REVEAL no tiene timer; pasa a SCOREBOARD cuando todos los jugadores conectados mandaron `round:ready` (los desconectados no cuentan) o con `host:next`.
- `ROUND_INTRO` (2.5 s): "Canción 4 de 10", precarga de audio en dispositivos que reproducen.
- Casos borde resueltos (toques tempranos, votación sin votantes, pausa, expulsados, etc.): ver ADR-009.
- El motor emite efectos tipo: `{type:'schedule', id:'extend', inMs:5000}`, `{type:'cancel', id:'answer'}`, `{type:'broadcast', event, payload}`, `{type:'play', level, startAtServerMs}`, `{type:'persist'}`.

### 7.1 Estado público vs privado
- `PublicRoomState` (lo que se emite): fase, ronda N/M, nivel, jugadores (id, nombre, avatar, puntos, conectado, bloqueado), buzzWinnerId, deadlines (en hora de server), conteo de votos (sin quién votó qué hasta cerrar), en REVEAL el track y `readyIds` (quiénes tocaron "Seguimos").
- `PrivateRoomState` (solo server): track actual con título, cola de tracks, tokens de audio, respuestas.

---

## 8. Audio

### 8.1 Resolver de canciones (`apps/server/src/music`)

**Entrada aceptada:**
- `https://open.spotify.com/(intl-xx/)?track/{id}` (con o sin `?si=`)
- `spotify:track:{id}`
- `https://www.deezer.com/(xx/)?track/{id}`, `https://link.deezer.com/...` (seguir redirect)
- `https://www.deezer.com/(xx/)?playlist/{id}` (importación)
- `https://open.spotify.com/(intl-xx/)?{playlist|album}/{id}` y `spotify:{playlist|album}:{id}` (importación, ADR-013). Los links de artista no se aceptan.
- Texto con varias líneas de cualquiera de los anteriores
- Búsqueda libre "título artista" (CU-10)

**Spotify → metadatos (sin Web API):**
1. `GET https://open.spotify.com/oembed?url={trackUrl}` → `title`, `thumbnail_url`.
2. `GET` de la página pública del track y leer `<meta property="og:title">` / `og:description` (incluye artista) — solo metadatos de preview, como cualquier unfurler de links. Timeout 4 s; si falla, se sigue solo con el título.
3. Cachear por `spotify_id` en `tracks`.

**Spotify playlist / álbum → lista de temas (sin Web API, ADR-013):** `GET https://open.spotify.com/embed/{playlist|album}/{id}` (timeout 8 s) y leer `trackList` del JSON `__NEXT_DATA__`: id, título, artistas y duración de cada tema. Cada uno se busca en Deezer como un link de track (hasta 6 en paralelo, dentro del rate limit). Si la página no se puede leer → `invalid / spotify_playlist`.

**Match en Deezer:**
1. `GET https://api.deezer.com/search?q=track:"{title}" artist:"{artist}"&limit=5` (si no hay artista: `q={title}`).
2. Puntuar candidatos: similitud de título normalizado (§10) × 0.6 + similitud de artista × 0.3 + bonus 0.1 si duración ±5 s del dato de Spotify (si lo hay). Descartar candidatos sin `preview`.
3. `confidence ≥ 0.85` → aceptar. Menor → devolver top 3 para "¿Es esta?".

**Reglas Deezer:**
- No hay CORS en `api.deezer.com`: **todas las llamadas van por el server**.
- Rate limit: **50 req / 5 s** → cola con token bucket (p-limit / bottleneck) compartida por proceso.
- Las URLs de `preview` **expiran** (firmadas): nunca se guardan en DB; se pide `GET /track/{deezer_id}` fresco en `ROUND_INTRO`.
- Atribución: en el reveal mostrar "Preview vía Deezer" con link al track.

### 8.2 Proxy de audio (anti-trampa + CORS)
- En `ROUND_INTRO` el server genera `audioToken` (random, 1 uso por dispositivo, TTL 90 s) mapeado al `deezer_id`.
- Cliente pide `GET {SERVER}/audio/{audioToken}` → el server busca preview fresca y **streamea el MP3** (opcional: cachear en memoria LRU 50 MB por 10 min).
- El cliente nunca ve el id de Deezer ni el título antes del reveal.

### 8.3 Motor de audio en el cliente (`apps/web/lib/audio`)
- **Web Audio API**: `fetch(audioUrl)` → `decodeAudioData` → `AudioBuffer` precargado en `ROUND_INTRO`.
- Reproducir nivel N: `source = ctx.createBufferSource(); source.start(when, offsetSec, levelMs/1000)` → corte exacto.
- Offset dentro del preview: `0` por defecto (configurable v2).
- Fade-out de 40 ms al final para evitar "click" (GainNode).
- **Desbloqueo de audio**: overlay obligatorio "Tocá para activar el sonido 🔊" → `ctx.resume()` + reproducir buffer silencioso. Sin esto, iOS no suena.
- Indicador "Sonido ✅" en lobby; el host ve qué dispositivos lo tienen activo.

### 8.4 Sincronización (Modo Remoto)
- **Clock sync** (al conectar y cada 30 s): cliente manda `time:ping {t0}` × 5, server responde `{t0, ts}`, cliente registra `t1`. `rtt = t1 - t0`, `offset = ts - (t0 + t1)/2`. Se usa el offset de la muestra con **menor RTT**. Se guarda `serverNow() = Date.now() + offset`.
- El server emite `snippet:play { level, startAt: serverNow + 1200 }` (1200 ms de margen).
- Cliente: `delaySec = (startAt - serverNow()) / 1000`, `source.start(ctx.currentTime + max(0, delaySec))`. Si `delaySec < -0.15` (llegó tarde) → arranca igual pero recortando el offset para terminar a la misma hora.
- Objetivo: desfase entre dispositivos < 80 ms en wifi normal.
- En Modo Pantalla se usa el mismo mecanismo pero solo la Pantalla reproduce (margen 400 ms).

---

## 9. Pulsador justo

1. Cada socket mantiene `latencyMs` = EWMA(rtt/2) de los pings (α = 0.3), **tope 150 ms**.
2. Al llegar `buzz`: `arrival = serverNow()`; `compensated = arrival - latencyMs[player]`.
3. Si es el primer buzz válido de la fase → estado `BUZZ_RESOLVING` y timer de **150 ms**.
4. Durante la ventana se aceptan más buzzes. Al cerrar, gana el **menor `compensated`**; empate exacto → menor `arrival`.
5. Se registra `reactionMs = compensated - snippetStartServerMs` (para stats).
6. Validaciones: fase correcta, jugador no bloqueado, `clientSeq` creciente (descarta duplicados), rate limit 5 buzzes/s por socket.
7. Feedback inmediato **optimista** en el celu (vibración + animación), pero el "ganaste el toque" solo aparece con `buzz:won` del server.

---

## 10. Matching de respuestas escritas (`packages/shared/matching`)

### 10.1 Normalización `normalizeTitle(s)`
1. `toLowerCase()`, `normalize('NFD')` y quitar diacríticos.
2. Quitar contenido entre `()` y `[]` (feat., remix, live, remaster, versión...).
3. Cortar en ` - ` y quedarse con la parte izquierda (ej. "Canción - Remastered 2011").
4. Quitar `feat.`, `ft.`, `featuring` y lo que sigue.
5. `&` → `y`; quitar puntuación; colapsar espacios.
6. Quitar artículos iniciales: `el, la, los, las, the, a, an`.

### 10.2 Similitud
- `score = max(jaroWinkler(a, b), tokenSetRatio(a, b))` contra `title_norm` y cada `aliases[]`.
- Respuesta de ≤ 3 caracteres → siempre `< 0.60`.
- Si el jugador escribe **título + artista** ("despacito luis fonsi") → probar también quitando tokens que coincidan con el artista normalizado.
- Umbrales: **≥ 0.85 correcta**, **0.60–0.85 dudosa → voto**, **< 0.60 incorrecta**.
- Ajustes de ADR-008: Jaro-Winkler **por tokens** (no sobre el string entero), **cobertura mínima** del 70 % del título para poder ser "correcta" (si no, tope 0.84 → voto), y respuestas ≤ 3 caracteres válidas solo si coinciden exacto.
- Tests de tabla obligatorios con ≥ 40 casos reales en español (acentos, "Tusa" vs "tusa remix", "La Bachata" vs "bachata", typos de celu).

---

## 11. Protocolo realtime (Socket.IO)

Namespace `/game`. Todos los payloads definidos en `packages/shared/protocol` con **zod**; nombres `dominio:acción`. Handshake con `auth: { accessToken?, playerToken?, roomCode }`.

### 11.1 Cliente → Server

| Evento | Payload | Fase válida | Notas |
|---|---|---|---|
| `room:create` | `{ settings, source: {type:'group',groupId} \| {type:'links',text} \| {type:'pack',packId} }` | — | Requiere accessToken. Ack `{ code, hostToken }` |
| `room:join` | `{ code, displayName, avatar, role: 'player'\|'screen' }` | LOBBY (o cualquiera para reconexión) | Ack `{ playerToken, snapshot }` |
| `room:leave` | `{}` | cualquiera | |
| `audio:ready` | `{ unlocked: boolean }` | LOBBY | Marca dispositivo con sonido |
| `audio:loaded` | `{ round }` | ROUND_INTRO | El server espera a la Pantalla (o 80% de jugadores en remoto) o máx 4 s |
| `time:ping` | `{ t0 }` | cualquiera | Ack `{ t0, ts }` |
| `host:start` | `{ skipPlayed? }` | LOBBY | ≥ 1 jugador conectado; `skipPlayed` deja afuera los temas que ya sonaron en la sala (ADR-011) |
| `host:rematch` | `{}` | GAME_OVER | Revancha: vuelve al LOBBY con los mismos jugadores y temas, puntos en cero (ADR-011) |
| `host:pause` / `host:resume` | `{}` | cualquiera / PAUSED | |
| `host:skip` | `{}` | ronda activa | Revela sin puntos |
| `host:kick` | `{ playerId }` | cualquiera | |
| `host:next` | `{}` | REVEAL/SCOREBOARD | Adelanta |
| `buzz` | `{ clientSeq }` | SNIPPET_PLAYING, BUZZ_WAIT, BUZZ_RESOLVING | |
| `answer:typed` | `{ text }` (1–80 chars) | ANSWERING (solo ganador) | |
| `answer:hum` | `{}` | ANSWERING (solo ganador) | |
| `vote:cast` | `{ value: 'yes'\|'no'\|'unsure' }` | VOTING (elegibles) | Cambiable hasta cerrar; `unsure` ("No sé") solo con juez (ADR-015) |
| `host:judge` | `{ mode: 'none'\|'rotate'\|'fixed', playerId? }` | LOBBY | Modo de juez y juez fijo (ADR-015) |
| `judge:verdict` | `{ value: 'yes'\|'no' }` | JUDGING (juez; host si el juez se desconectó) | Veredicto del juez (ADR-015) |
| `round:ready` | `{}` | REVEAL (jugadores) | "Seguimos": cuando lo mandan todos los conectados, pasa a la tabla (ADR-014) |
| `room:add_tracks` | `{ deezerIds }` | LOBBY (jugadores) | M4: cada jugador suma sus temas; quedan a su nombre (`ownSongsLocked`). Máx. 50 por jugador |

`room:create` acepta `restore: { code, hostToken }` para rearmar con el mismo código una sala perdida en un reinicio del server (ADR-012). Acepta además `source: {type:'tracks', deezerIds}` (lo usa la partida rápida después de confirmar los "¿Es esta?" en `/resolve`). `room:join` lleva `playerToken?` y `hostToken?` en el payload (en vez del handshake).

### 11.2 Server → Cliente

| Evento | Payload |
|---|---|
| `room:snapshot` | `PublicRoomState` completo (al unirse/reconectar) |
| `room:players` | lista de jugadores actualizada |
| `room:phase` | `{ phase, round, totalRounds, level, deadlineAt? }` |
| `round:intro` | `{ round, totalRounds, audioUrl? }` (`audioUrl` solo a quienes reproducen) |
| `snippet:play` | `{ level, durationMs, startAt }` (solo a quienes reproducen) |
| `snippet:stop` | `{ at }` |
| `buzz:open` | `{ lockedPlayerIds }` |
| `buzz:won` | `{ playerId, reactionMs }` |
| `answer:typed_result` | `{ playerId, verdict: 'correct'\|'wrong'\|'doubtful', text }` |
| `vote:open` | `{ kind: 'hum'\|'doubtful'\|'hum_confirm', subjectId, eligibleIds, deadlineAt, typedText?, answer? }` (`typedText` solo en `doubtful`; `answer` en `doubtful` y `hum_confirm`, ADR-014) |
| `vote:update` | `{ yes, no, unsure, eligible }` |
| `vote:result` | `{ approved, yes, no, unsure, kind, subjectId, decidedBy: 'group'\|'judge' }` |
| `judge:track` | `{ round, track, audioUrl? }` — **solo al socket del juez** de la ronda (ADR-015) |
| `round:reveal` | `{ track: {title, artist, cover, deezerUrl}, addedBy?, winnerId?, method, pointsAwarded, scores }` |
| `game:over` | `{ podium, scores, matchId? }` |
| `error` | `{ code, message }` (mensajes en rioplatense) |
| `time:probe` | `{ ts }` con ack: el server mide el RTT de cada socket para la compensación del pulsador (ADR-009) |

`room:snapshot` se manda después de **cada** cambio de estado (ADR-009). `snippet:play` lleva también `round` y `offsetMs`; `level: null` es la reproducción del reveal.

### 11.3 Reconexión
- `playerToken` (opaco, en `localStorage` por sala; ADR-010) → al reconectar `room:join` con el mismo token recupera el lugar.
- Sin token, el mismo apodo de un jugador **desconectado** recupera su lugar y su puntaje, también a mitad de partida; si el apodo está conectado → `NAME_TAKEN` (ADR-010).
- Salas viven en memoria; si el server se reinicia, la partida en curso se pierde (aceptado en free tier hasta M5/M6).
- **Reinicio del server** (las salas viven en memoria): el `hostToken` es un HMAC del código con `ROOM_SECRET`, así que el host puede rearmar la sala con el mismo código y los mismos temas; el resto de los dispositivos reintenta y vuelve a entrar solo por apodo (ADR-012).
- Sala sin conexiones por 10 min → se destruye.

---

## 12. API HTTP

### Server de juego (Fastify)
| Método | Ruta | Uso |
|---|---|---|
| GET | `/health` | Healthcheck + para el ping que evita que Render se duerma |
| POST | `/resolve` | `{ input: string }` (link, lista o búsqueda) → `{ items: ResolvedItem[] }` con `status: 'ok'\|'ambiguous'\|'no_preview'\|'invalid'\|'not_found'` (y `reason` en `invalid`). Requiere accessToken. Rate limit 30/min por usuario |
| POST | `/resolve/confirm` | `{ deezerId, spotifyId?, groupId? }` → upsert en `tracks` (+ `group_tracks`) con service role |
| POST | `/resolve/preview` | `{ deezerId }` → `{ audioUrl }` con token de un uso, para "▶ escuchar" al cargar canciones (quien la carga ya sabe cuál es) |
| GET | `/audio/:token` | Stream del preview (§8.2) |
| GET | `/packs` | Packs rápidos (lista estática de playlists de Deezer en config) |

### Web (Next.js route handlers / server actions)
- CRUD de grupos, miembros, canciones del pool (vía supabase-js con RLS; no necesita el server de juego salvo para resolver).
- `/auth/callback` para magic link / OAuth.

---

## 13. UX, visual y copy

### 13.1 Dirección visual
- Vibe **"previa / boliche"**: fondo oscuro, acentos neón (violeta `#7C3AED`, rosa `#EC4899`, verde lima `#A3E635` para correcto, rojo `#F43F5E` para error).
- Tipografía display gruesa para el pulsador y los números (ej. *Space Grotesk* / *Bricolage Grotesque*), sans legible para el resto.
- **Pulsador**: círculo que ocupa ~70% del ancho del celu, con "¡YO!" enorme; estados: deshabilitado (gris + motivo), listo (pulsa suave), presionado (se hunde + vibración `navigator.vibrate(40)`), ganaste (explota en confeti), bloqueado (candado).
- Pantalla: visualizador de onda mientras suena, avatar gigante de quien tocó, contador de votos con barras animadas, tabla con reordenamiento animado (FLIP).
- Animaciones con **Motion** (framer-motion); respetar `prefers-reduced-motion`.
- SFX propios cortos (no de canciones): toque, correcto, error, tick de timer, podio.

### 13.2 Copy (rioplatense informal, voseo)
| Momento | Texto |
|---|---|
| Pulsador listo | **¡YO!** |
| Esperando | "Pará que suena…" |
| Bloqueado (erró) | "Ya erraste esta, aguantá 🙃" |
| Bloqueado (su canción) | "Esta la subiste vos, ni lo intentes" |
| Tocó otro | "¡Tocó {nombre}!" |
| Botón tarareo | "La tarareo 🎤" |
| Input | "¿Cómo se llama?" |
| Voto | "👍 La pegó" / "👎 Ni ahí" |
| Dudosa | "{nombre} puso «{texto}». ¿Vale?" |
| Nadie | "Nadie la sacó 💀" |
| Correcta | "¡La sacó en una nota!" (nivel 1) / "¡Bien ahí!" |
| Server dormido | "Despertando el server, bancá unos segundos…" |
| Audio | "Tocá para activar el sonido 🔊" |
| Invitado sin amigos | "Guardá tu cuenta para sumar amigos" |

### 13.3 Accesibilidad y dispositivos
- Mobile-first; probar en iPhone Safari y Android Chrome. Targets ≥ 48 px.
- Compu: **Espacio = pulsador**, **Enter = enviar**, **1/2 = votar**.
- Pantalla pensada para tele: tipografía grande, se ve bien a 3 m.
- PWA instalable (manifest + íconos), `wakeLock` durante la partida para que no se apague la pantalla.
- Contraste AA, foco visible, `aria-live` para anuncios ("Tocó Juli").

---

## 14. Requisitos no funcionales
- Latencia evento→pantalla < 200 ms p95 en wifi normal.
- Hasta **12 jugadores** por sala (más la Pantalla); hasta 50 salas simultáneas en el free tier.
- TTI de la vista jugador < 2.5 s en 4G (bundle del jugador liviano; la Pantalla puede pesar más).
- Logs estructurados (pino) en el server con `roomCode`, sin datos personales.
- Sin datos sensibles: solo apodo, avatar, mail (en Supabase Auth) y stats.

## 15. Seguridad y anti-trampa
- Título/artista nunca en el cliente antes del reveal; audio vía token opaco.
- Toda acción validada en el server (fase, rol, bloqueo, schema zod).
- `SUPABASE_SERVICE_ROLE_KEY` **solo** en `apps/server` (variables de Render). Nunca en `apps/web`.
- Verificar JWT de Supabase en el handshake del socket para acciones que tocan datos persistentes.
- Rate limits: `/resolve`, buzzes, `room:create` (5/min por usuario).
- Apodos y nombres de grupo: filtro de malas palabras básico (lista en rioplatense) + largo máximo.
- Votos: no se revela quién votó qué hasta cerrar (evita presión).
- CORS del server de juego restringido al dominio de Vercel (+ localhost en dev).

## 16. Testing
- **Unit (Vitest)**: motor de juego completo con reloj falso (todas las transiciones de §7, bloqueos, empates, votos con 2/3/7 jugadores, pausa), scoring, matching (tabla ≥ 40 casos), resolver con fixtures JSON de Deezer/Spotify (sin red).
- **Integración**: server Socket.IO real + N clientes `socket.io-client` simulando una partida entera, incluyendo buzzes simultáneos con latencias inyectadas.
- **E2E (Playwright)**: 1 contexto Pantalla + 3 contextos jugador (uno con viewport iPhone); flujo lobby → 3 rondas → podio. Audio mockeado.
- **Manual**: checklist multi-dispositivo real antes de cada deploy (iPhone, Android, compu, tele por HDMI).
- CI (GitHub Actions): lint + typecheck + unit + integración en cada PR.

---

## 17. Hitos

Trabajar **un hito a la vez**. Al cerrar cada uno: tests verdes, deploy de preview y checklist de aceptación tildado.

### M0 — Esqueleto
- Monorepo pnpm, TS estricto, ESLint + Prettier, Vitest, `packages/shared` importable desde web y server.
- `apps/web` Next.js + Tailwind con página "Hola" desplegada en Vercel.
- `apps/server` Fastify + Socket.IO con `/health` desplegado en Render.
- GitHub Actions con lint/typecheck/test.
- **Acepta:** abrir la web en producción muestra "conectado al server ✅" vía socket.

### M1 — Motor de juego puro (TDD)
- `engine` con todas las fases de §7, settings de §3.2, scoring §3.3, bloqueos §3.4, votos CU-19.
- `matching` §10 con su tabla de tests.
- **Acepta:** ≥ 90% cobertura en `engine` y `matching`; test que simula partida de 3 jugadores y 5 rondas con todos los caminos (escrita, dudosa→voto, tarareo aprobado/rechazado, nadie, extensión de niveles, pausa).

### M2 — Música
- Resolver §8.1 (links Spotify/Deezer, lista multilínea, playlist Deezer, búsqueda), cola con rate limit, proxy `/audio/:token` §8.2.
- Endpoints `/resolve` y `/resolve/confirm` (sin Supabase todavía: confirm devuelve el track).
- Página de prueba `/dev/resolver` para pegar links y escuchar el preview.
- **Acepta:** pegar 20 links reales de Spotify → ≥ 85% resueltos automáticos, resto en "¿Es esta?"; tests con fixtures sin red.

### M3 — Tiempo real
- RoomManager, `room:create/join/leave`, presencia, reconexión §11.3, clock sync §8.4, latencia y pulsador justo §9, conexión del motor con timers reales.
- Página `/dev/room` cruda para probar con varias pestañas.
- **Acepta:** test de integración con 4 clientes y latencias inyectadas (20/80/150/300 ms) donde gana el que pulsó primero en tiempo real; reconectar a mitad de ronda conserva el puntaje.

### M4 — Primer jugable: Modo Pantalla (sin cuentas) ★
- Vistas Pantalla y Jugador completas (§4.1, §13), desbloqueo de audio, motor de audio Web Audio §8.3, partida rápida con links pegados (CU-30), controles de host (CU-22).
- **Acepta:** partida real de 10 canciones con 4 celus + compu sin errores; jugable en la previa de verdad. **Probarlo con amigos antes de seguir.**

### M5 — Cuentas, grupos y pool
- Supabase: migraciones §6, RLS, auth anónima + Turnstile, onboarding (CU-01), vincular cuenta (CU-02/03), grupos e invitaciones (CU-04..07), pool de canciones con resolver (CU-08..11), partida desde grupo.
- **Acepta:** invitado crea grupo, invita por link a 3 amigos, cargan 30 canciones, juegan; luego el invitado vincula Google y conserva todo.

### M6 — Historial, stats y tablas
- `save_match` RPC, vistas §6.1, pestaña Tabla (CU-25) con Histórica/Mes, `/me` con stats (CU-26), destacados.
- **Acepta:** después de 3 partidas en un grupo la tabla y las stats coinciden con un cálculo manual.

### M7 — Amigos y Modo Remoto
- Amigos (CU-27/28), invitaciones a partida con notificaciones Supabase Realtime (CU-29), Modo Remoto con audio sincronizado (CU-31).
- **Acepta:** 3 personas en casas distintas juegan por Discord con desfase de audio imperceptible (< 80 ms medido con logs).

### M8 — Pulido y lanzamiento
- Packs rápidos (CU-32), tutorial `/como-se-juega` (3 pantallas animadas), SFX, animaciones finales, PWA + wakeLock, accesibilidad, keep-alive del server, landing con OG image, auditoría de performance y seguridad.
- **Acepta:** Lighthouse ≥ 90 en Performance/Accesibilidad en la vista jugador; checklist §13.3 completo.

---

## 18. Decisiones (ADR resumidos)

| # | Decisión | Alternativas descartadas | Motivo |
|---|---|---|---|
| ADR-001 | Audio desde previews de **Deezer** | Spotify Web API / Web Playback SDK / iFrame | Spotify: Premium obligatorio, 5 usuarios en dev mode, sin playlists ajenas, sin previews; iFrame no permite cortar 1 s confiable |
| ADR-002 | Links de Spotify solo como **entrada** (oEmbed + OpenGraph; playlists/álbumes desde la página embebida, ADR-013) | No aceptar Spotify | Es lo que la gente tiene a mano |
| ADR-003 | Server **Socket.IO en Render** autoritativo | Supabase Realtime broadcast; Cloudflare Durable Objects | Mismo stack que proyectos previos; Supabase broadcast no es autoritativo. Si el sueño de Render molesta → migrar a Durable Objects (sin tarjeta) |
| ADR-004 | **Motor puro** en `packages/shared` | Lógica dentro de handlers | Testeable con reloj falso; reutilizable |
| ADR-005 | **Web Audio API** | `<audio>` HTML | Corte exacto de 1 s y start programado para sync |
| ADR-006 | **Auth anónima** de Supabase para invitados | Perfiles locales sin auth | Permite vincular cuenta después sin perder stats y usar RLS desde el día 1 |
| ADR-007 | App **no graba** el tarareo, lo valida el grupo | Reconocimiento de audio | Fiel al juego original, cero complejidad y cero privacidad comprometida |
| ADR-008 | Matching: JW por tokens + cobertura mínima | `max(JW, tokenSetRatio)` puro | Aprobaba títulos parciales y parecidos-pero-distintos (`docs/adr/008-matching-adjustments.md`) |
| ADR-009 | Aclaraciones del motor | — | Huecos del SPEC decididos en M1–M4 (`docs/adr/009-engine-clarifications.md`) |
| ADR-010 | Volver a la sala sin duplicarse | `sessionStorage` sin otra vía de vuelta | Token en `localStorage` + volver por apodo (`docs/adr/010-rejoin-by-name.md`) |
| ADR-011 | Revancha en la misma sala y sin mínimo de jugadores | Armar otra sala e importar de nuevo; mínimo 2 | Reimportar tarda; jugar de a uno sirve para probar y arrancar (`docs/adr/011-rematch-and-solo.md`) |
| ADR-012 | Rearmar la sala después de un reinicio del server | Persistir salas en la base (M5/M6); perder la sala | `hostToken` firmado con `ROOM_SECRET` + receta en el navegador del host (`docs/adr/012-rebuild-room-after-restart.md`) |
| ADR-013 | Playlists y álbumes de Spotify desde la página del reproductor embebido | Web API; pedir Ctrl+A/Ctrl+C (solo app de escritorio) | Importar pegando un link, sin login ni API (`docs/adr/013-spotify-playlists-from-embed-page.md`) |
| ADR-014 | "Seguimos" entre rondas y confirmación del tarareo | Reveal con timer fijo; tarareo validado a ciegas | Que el grupo decida cuándo seguir y pueda chequear el tarareo viendo la canción (`docs/adr/014-ready-to-continue-and-hum-confirmation.md`) |
| ADR-015 | Juez del tarareo | Confirmación del tarareo por el grupo (ADR-014) | El grupo no puede validar lo que no conoce y mostrar la canción la quema; un juez la escucha en privado y decide cuando el grupo duda (`docs/adr/015-hum-judge.md`) |

## 19. Preguntas abiertas / fuera de alcance
- Nombre final y dominio.
- ¿Equipos en vez de individual? (v2: modo equipos con un pulsador por equipo, como enunanota.com.ar).
- YouTube como fuente para tener el arranque exacto del tema (v2).
- "¿Quién la subió?" como ronda bonus (v2).
- Moderación de contenido de nombres de grupo más allá del filtro básico.
