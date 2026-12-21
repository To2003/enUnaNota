# ADR-013 — Importar playlists y álbumes de Spotify desde la página del reproductor embebido

**Estado:** aceptada (beta test, 2026-12-21). Modifica ADR-002 y la regla dura 1 de `CLAUDE.md`.

## Contexto
Los jugadores tienen sus playlists en Spotify. Hasta ahora un link de playlist se rechazaba
("Spotify no nos deja leer playlists"): la regla 1 solo permitía oEmbed + OpenGraph de la página
del track, y la página pública de la playlist trae apenas los primeros 30 temas. El atajo de copiar
los temas (Ctrl+A, Ctrl+C) solo existe en la app de escritorio: en el reproductor web y en el celu
no funciona. En el beta test la única forma de jugar con una playlist fue pedirle la lista a mano a
quien desarrolla, y eso no escala.

## Decisión
1. Para links de **playlist** y **álbum** (`open.spotify.com/(intl-xx/)?(embed/)?{playlist|album}/{id}`
   y `spotify:{playlist|album}:{id}`), el server lee la **página pública del reproductor embebido**
   `https://open.spotify.com/embed/{playlist|album}/{id}`. Esa página trae en su JSON
   `__NEXT_DATA__` la lista completa: id de cada track, título, artistas y duración.
2. Con esos datos se busca cada tema en Deezer igual que un link de track (mismo puntaje, mismo
   umbral de 0.85, mismo "¿Es esta?"). No hace falta pedir oEmbed ni la página de cada track.
3. **Sigue prohibido:** la Spotify Web API, el Web Playback SDK, el iFrame API, el login con
   Spotify y reproducir cualquier cosa de Spotify (la página trae URLs de preview de Spotify: no se
   usan). El audio sale siempre de Deezer (ADR-001).
4. Si la página no se puede leer (playlist privada, Spotify cambió el formato, timeout de 8 s), el
   link vuelve como `invalid / spotify_playlist` con un mensaje que explica qué hacer. Los links de
   **artista** se rechazan (`spotify_artist`).
5. Se resuelven hasta 6 temas en paralelo (la cola global de Deezer sigue limitando a 50 req / 5 s),
   y la creación de la sala trae los temas de Deezer también en paralelo. Máximo 200 temas por
   importación, como siempre (SPEC §8.1).

## Consecuencias
- Es una página pública que cualquiera abre sin cuenta, del mismo tipo que la de OpenGraph que ya
  leíamos; no es una API documentada, así que **puede cambiar sin aviso**. El parser devuelve `null`
  ante cualquier forma inesperada y hay un test con páginas reales grabadas
  (`test/fixtures/live/spotify-embed-*`); para regrabarlas: `pnpm -F server fixtures:record --embeds`.
- Hay que revisar los términos de Spotify antes de un lanzamiento público (M8).
- No verificamos si la página corta las playlists muy largas: las del beta test (69, 80 y 93 temas)
  vinieron completas.
