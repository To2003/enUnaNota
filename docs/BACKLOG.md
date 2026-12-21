# Backlog post beta test

Ideas y pendientes que salieron del beta test y quedan para después.

## Importar playlists sin pasos manuales
Hoy un link de **playlist de Spotify** no se puede usar: la regla 1 (ADR-001/002) prohíbe la
Spotify Web API, y la página pública de la playlist solo trae los primeros 30 temas. La única vía
para el usuario es copiar los temas desde la app de escritorio (Ctrl+A, Ctrl+C), y eso da fiaca.
Las playlists de **Deezer** sí funcionan enteras.

Opciones para evaluar (cada una necesita su ADR):
- Leer la lista completa desde la página pública del reproductor embebido de Spotify
  (`open.spotify.com/embed/playlist/<id>`). Es pública y no usa la API ni reproduce nada, pero hay
  que revisar si encaja en ADR-002 y en los términos de Spotify.
- Packs curados por nosotros (la ruta `/packs` ya existe, vacía).
- Guía en la UI para exportar una playlist de Spotify a Deezer con herramientas externas.
