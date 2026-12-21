# Fixtures de música

Respuestas de Deezer y Spotify para que los tests corran **sin red**.

- `deezer/` y `spotify/`: escritas a mano copiando la forma de las respuestas reales, para
  cubrir casos borde (sin preview, cuota excedida, formatos viejos de página).
- `live/`: **respuestas reales** grabadas el 2026-12-19 con `pnpm -F server fixtures:record`
  (las páginas de Spotify recortadas al `<head>`, que es lo único que leemos). Las URLs de
  preview que aparecen ahí ya expiraron: son solo datos de test, nunca se guardan en la DB.
- `live/spotify-embed-*`: páginas del reproductor embebido de una playlist y un álbum (ADR-013),
  grabadas el 2026-12-21 con `pnpm -F server fixtures:record --embeds`, recortadas al script
  `__NEXT_DATA__`.

En un entorno con proxy, Node no lo usa solo: correr con `NODE_USE_ENV_PROXY=1`.

Chequeo de aceptación de M2 contra los servicios reales:

```bash
pnpm -F server exec tsx scripts/check-spotify-links.ts <id o link de Spotify> ...
```
