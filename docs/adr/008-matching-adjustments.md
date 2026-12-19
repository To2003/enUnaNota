# ADR-008 — Ajustes al matching de respuestas escritas

- **Estado:** aceptado (M1). Revisable: cambia umbrales efectivos.
- **Contexto:** SPEC §10.2 define `score = max(jaroWinkler, tokenSetRatio)`. Con la tabla de casos reales aparecieron tres problemas:
  1. Jaro-Winkler sobre el string entero premia demasiado un prefijo compartido: «corazon partido» vs «Corazón Espinado» daba **correcta** (0,88).
  2. `tokenSetRatio` devuelve 1 cuando la respuesta es un subconjunto del título: «ella» para «Ella No Es Tuya» o «gente» para «Mi Gente» daban **correcta**.
  3. La regla «≤ 3 caracteres → siempre < 0,60» hace imposible acertar títulos cortos («Tú», «Yo»).
- **Decisión:**
  1. Jaro-Winkler **por tokens**: cada palabra del título se compara con la palabra más parecida de la respuesta y se promedia ponderando por largo. Coincidencias de palabra < 0,70 cuentan como 0 (dos palabras cualquiera ya dan ~0,5). Con un solo token de cada lado es el JW clásico.
  2. **Cobertura mínima**: si la respuesta normalizada mide menos del 70 % del título (o alias) normalizado, el score se topa en 0,84 → como mucho **dudosa** y decide el grupo.
  3. ≤ 3 caracteres sigue topado en 0,59, **salvo coincidencia exacta** con el título o un alias.
- **Consecuencias:** las respuestas parciales van a votación en vez de aprobarse solas; los títulos parecidos pero distintos ya no pasan como correctos. Umbrales 0,85 / 0,60 sin cambios. Casos en `packages/shared/src/matching/matching.test.ts`.
