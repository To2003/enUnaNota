# CLAUDE.md — LaSaco

Juego web multijugador estilo "En una nota" (adiviná la canción con un pulsador). **La fuente de verdad es `SPEC.md`**; casos de uso en `docs/CASOS_DE_USO.md`; contexto y decisiones en `docs/ANALISIS.md`.

## Cómo trabajamos
- Un **hito a la vez** (SPEC §17). Antes de codear un hito: plan corto con tareas y criterios de aceptación, y esperá mi OK.
- Al terminar cada hito: tests verdes, `pnpm lint && pnpm typecheck && pnpm test`, resumen de lo hecho y el checklist de aceptación tildado. **Frená ahí** hasta que lo revise.
- Si algo del SPEC no cierra o hay que cambiar una decisión: proponé el cambio y, si lo acepto, escribí un ADR en `docs/adr/NNN-titulo.md` y actualizá el SPEC.
- Commits chicos con Conventional Commits en inglés (`feat(engine): add voting phase`). Una rama por hito: `m1-engine`, `m2-music`, etc.

## Stack
- Monorepo **pnpm workspaces**: `apps/web` (Next.js App Router + TS + Tailwind, Vercel), `apps/server` (Node 22 + Fastify + Socket.IO, Render), `packages/shared` (motor, matching, protocolo zod, tipos).
- **Supabase**: auth anónima + email/Google, Postgres con RLS, migraciones en `supabase/migrations`.
- Audio: **Deezer API pública vía nuestro server** + **Web Audio API** en el cliente.
- Tests: Vitest (unit/integración), Playwright (E2E multi-contexto).

## Comandos
```bash
pnpm install
pnpm dev               # web :3000 + server :4000 en paralelo
pnpm -F web dev
pnpm -F server dev
MUSIC_FIXTURES=1 pnpm dev   # sin red: catálogo de 24 temas falsos + audio generado
pnpm -F server fixtures:record  # regraba fixtures reales de Deezer/Spotify (necesita red)
pnpm -F server fixtures:record --embeds  # solo las páginas embebidas de playlist/álbum (ADR-013)
pnpm test              # vitest en todo el monorepo
pnpm -F shared test --coverage
pnpm e2e               # playwright: Pantalla + 3 jugadores (levanta server con fixtures)
E2E_SHOTS=/tmp/shots pnpm e2e  # además guarda capturas de cada momento
E2E_LINKS="<links>" pnpm e2e    # misma partida con temas reales (server sin fixtures ya levantado)
pnpm lint && pnpm typecheck
supabase start         # Supabase local (Docker)
supabase db reset      # aplica migrations + seed
```
(Si cambiás o agregás comandos, actualizá esta sección.)

## Reglas duras (no negociables)
1. **Nunca usar la Spotify Web API, Web Playback SDK ni el iFrame API de Spotify para reproducir.** De Spotify solo leemos metadatos públicos del link (oEmbed + OpenGraph, y para playlists/álbumes la página pública del reproductor embebido `open.spotify.com/embed/…`). Ver ADR-001/002/013.
2. **Nunca guardar URLs de preview de Deezer en la DB**: expiran. Se piden frescas por `deezer_id`.
3. **Todas las llamadas a Deezer pasan por `apps/server`** (no hay CORS y hay rate limit de 50 req/5 s).
4. **El título/artista de la canción en juego jamás viaja al cliente antes de `round:reveal`.** El audio se pide por `audioToken` opaco.
5. **`packages/shared/src/engine` es puro**: nada de `Date.now()`, timers, red ni `Math.random()` sin inyectar. Recibe `now` y `rng` como parámetros.
6. **Server autoritativo**: el cliente nunca decide puntos, ganador de toque ni validez de respuesta.
7. Todo payload de socket se valida con el schema **zod** de `packages/shared/src/protocol` antes de tocar el motor.
8. `SUPABASE_SERVICE_ROLE_KEY` solo en `apps/server`. Nunca en `apps/web` ni en variables `NEXT_PUBLIC_*`.
9. Todo texto visible para el usuario va en **español rioplatense informal con voseo** (ver skill `copy-rioplatense`). Código, nombres de variables y commits en inglés.
10. Sin servicios que pidan tarjeta de crédito.

## Convenciones de código
- TS `strict`, sin `any` (usar `unknown` + zod). Imports absolutos `@lasaco/shared`.
- Eventos de socket: `dominio:acción` en minúscula (`buzz`, `vote:cast`, `round:reveal`).
- Componentes React en `components/{ui,game,group}`; hooks de juego en `apps/web/lib/game/use*.ts`.
- Estado del juego en el cliente: un store (Zustand) alimentado solo por eventos del server.
- Mobile-first; probar siempre la vista jugador en viewport de iPhone.

## Variables de entorno
```
# apps/web
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_GAME_SERVER_URL=http://localhost:4000
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
# apps/server
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_JWT_SECRET=
ALLOWED_ORIGINS=http://localhost:3000
PORT=4000
ROOM_SECRET=            # firma los hostToken: rearmar salas tras un reinicio (ADR-012)
```

## Skills del proyecto (`.claude/skills/`)
- `game-engine` — reglas del juego y cómo extender el motor puro.
- `realtime-protocol` — cómo agregar/modificar un evento de socket de punta a punta.
- `music-resolver` — resolver Spotify→Deezer, proxy de audio, matching.
- `copy-rioplatense` — tono y textos de la UI.
- `multi-device-qa` — cómo probar con varios dispositivos/contextos y audio.
