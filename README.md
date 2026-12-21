# LaSaco — kit de arranque

Juego web estilo **"En una nota"**: suena un pedacito de una canción, el primero que toca **¡YO!** la dice o la tararea y el grupo vota. Grupos con su propia ensalada de canciones, tabla de posiciones, stats y amigos.

## Qué hay en este kit

| Archivo | Para qué |
|---|---|
| `docs/ANALISIS.md` | Análisis de la idea, competencia, por qué Deezer y no Spotify, riesgos, MVP vs V1 vs V2, stack |
| `docs/CASOS_DE_USO.md` | Actores y 32 casos de uso (los críticos con flujo completo) |
| `SPEC.md` | Spec técnico: reglas, máquina de estados, modelo de datos SQL + RLS, audio y sync, pulsador justo, matching, protocolo de eventos, UX/copy, testing, hitos M0–M8 con criterios de aceptación, ADRs |
| `CLAUDE.md` | Memoria del proyecto para Claude Code (stack, comandos, reglas duras, convenciones) |
| `.claude/skills/` | 5 skills propias: `game-engine`, `realtime-protocol`, `music-resolver`, `copy-rioplatense`, `multi-device-qa` |
| `SETUP_CLAUDE_CODE.md` | Plugins, MCPs, cuentas y permisos a configurar |
| `KICKOFF.md` | El prompt para arrancar y los prompts de cada hito |

## Cómo arrancar
1. Creá el repo vacío `To2003/lasaco` y copiá todo este kit en la raíz (incluida la carpeta oculta `.claude/`).
2. Seguí `SETUP_CLAUDE_CODE.md`.
3. Abrí Claude Code en la carpeta, poné modo plan y pegá el prompt de `KICKOFF.md`.
4. **Después de M4, jugalo con amigos** antes de meterte con cuentas y rankings.
