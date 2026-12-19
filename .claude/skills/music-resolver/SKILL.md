---
name: music-resolver
description: Resolver de canciones de LaSaco (links de Spotify/Deezer → track de Deezer con preview), proxy de audio, rate limit y matching de títulos. Usar al tocar carga de canciones, importación, audio o validación de respuestas escritas.
---

# Música: resolver, audio y matching

Referencias: SPEC §8 (audio), §10 (matching), ADR-001/002, CU-08..10.

## Prohibido
- Spotify Web API, Web Playback SDK, iFrame API de Spotify para reproducir. **Solo** `open.spotify.com/oembed` + meta OpenGraph de la página pública del track.
- Guardar URLs `preview` de Deezer en DB o en caché > 10 min (expiran).
- Llamar a `api.deezer.com` desde el navegador.

## Flujo
1. `parseInput(text)` → lista de `{kind: 'spotify_track'|'deezer_track'|'deezer_playlist'|'search', id|query}`. Soportar `intl-xx/`, `?si=`, `spotify:track:`, `link.deezer.com` (seguir redirect), múltiples líneas, duplicados.
2. Spotify → `{title, artist?, thumbnail}` (oEmbed, luego OG con timeout 4 s).
3. Deezer search `track:"…" artist:"…"` limit 5 → puntuar (título 0.6, artista 0.3, duración 0.1) → descartar sin `preview`.
4. `confidence ≥ 0.85` → `ok`; si no → `ambiguous` con top 3; sin preview → `no_preview`.
5. Confirmar → upsert `tracks` (con `title_norm`) y `group_tracks` usando service role.

## Rate limit y caché
- Una única instancia de `bottleneck` para Deezer: `reservoir 50 / 5000 ms`, `maxConcurrent 5`. Reintento con backoff si Deezer responde `{"error":{"code":4}}` (quota).
- Caché en memoria (LRU) de búsquedas 1 h y de metadatos Spotify 24 h. `tracks` en DB funciona como caché permanente por `spotify_id`/`deezer_id`.

## Proxy de audio
- `audioToken` aleatorio (≥ 128 bits), 1 uso por dispositivo, TTL 90 s, mapeado a `deezer_id`.
- `GET /audio/:token` → `GET api.deezer.com/track/{id}` fresco → stream del MP3 con `content-type: audio/mpeg` y `cache-control: no-store`.

## Matching
- `normalizeTitle` y umbrales exactamente como SPEC §10. Cambiar umbrales requiere ADR.
- Cada bug de matching reportado → se agrega como caso a la tabla de tests antes de arreglarlo.

## Tests
- Fixtures JSON reales en `apps/server/test/fixtures/{spotify,deezer}/` (grabados una vez, sin red en CI).
- Tabla de `parseInput` con todos los formatos de link.
