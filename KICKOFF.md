# Prompt de arranque para Claude Code

Pegá esto en Claude Code, parado en la raíz del repo (con `SPEC.md`, `CLAUDE.md`, `docs/` y `.claude/` ya copiados). Arrancá en **modo plan** (Shift+Tab hasta "plan mode").

---

```
Vamos a construir LaSaco, un juego web multijugador estilo "En una nota" (suena un fragmento de una canción, el primero que toca el pulsador la dice o la tararea y el grupo valida).

Leé completos, en este orden: CLAUDE.md, SPEC.md, docs/CASOS_DE_USO.md y docs/ANALISIS.md. También mirá las skills de .claude/skills/. El SPEC es la fuente de verdad.

Reglas de trabajo:
- Trabajamos un hito por vez (SPEC §17). Hoy arrancamos con M0 y, si queda tiempo y lo apruebo, M1.
- Antes de escribir código armá un plan de M0 con tareas chicas, cada una con su criterio de "terminado", y esperá mi OK.
- Respetá las "Reglas duras" de CLAUDE.md. En particular: nada de Spotify Web API/SDK, el motor en packages/shared es puro, y el server es autoritativo.
- M1 va con TDD: primero los tests del motor y del matching, después la implementación.
- Al terminar cada hito: corré lint, typecheck y tests, mostrame el checklist de aceptación tildado y frená.
- Si algo del SPEC te parece mal o ambiguo, decímelo antes de decidir por tu cuenta; si cambiamos algo, escribí un ADR y actualizá el SPEC.
- Textos de la UI en rioplatense con voseo (skill copy-rioplatense); código y commits en inglés.

Antes del plan, haceme hasta 5 preguntas solo si hay algo que bloquee M0 (por ejemplo nombres de proyecto en Vercel/Render o versión de Node). Si no hace falta, pasá directo al plan.
```

---

## Prompts para los hitos siguientes (copiar cuando toque)

**M2:**
```
Arrancamos M2 (Música). Releé SPEC §8 y §10 y la skill music-resolver. Plan primero. Grabá fixtures reales de Spotify oEmbed/OG y Deezer una sola vez en test/fixtures y que los tests no usen red. Incluí la página /dev/resolver para que yo pruebe pegando links.
```

**M3:**
```
Arrancamos M3 (Tiempo real). Releé SPEC §8.4, §9 y §11 y la skill realtime-protocol. Plan primero. Quiero el test de integración con 4 clientes y latencias 20/80/150/300 ms antes de dar el hito por cerrado.
```

**M4 (primer jugable):**
```
Arrancamos M4: Modo Pantalla jugable sin cuentas. Releé SPEC §4.1, §8.3 y §13 y usá la skill frontend-design. Primero proponeme la dirección visual (paleta, tipografías, cómo se ve el pulsador y la Pantalla) con 2 alternativas y esperá que elija. Después plan y build.
```

**M5–M8:** mismo formato: "Arrancamos Mx. Releé SPEC §… Plan primero."
