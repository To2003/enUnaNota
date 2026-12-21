# Análisis de la idea — "LaSaco" (nombre de trabajo)

> Juego web (celu + compu) inspirado en el trend **"En una nota"**: suena un pedacito de una canción, el primero que toca el pulsador tiene que decir cuál es (o cantarla/tararearla) y el grupo valida.

---

## 1. Veredicto rápido

**Está buenísima y es viable**, con una condición: el audio no puede salir de Spotify. La parte difícil no es el juego (la lógica es chica), sino tres cosas técnicas: **de dónde sale el audio**, **que el pulsador sea justo** y **que suene a tiempo en varios dispositivos**. Las tres tienen solución gratis y están resueltas en el SPEC.

Lo que la diferencia de lo que ya existe: **grupos persistentes con su propio pool de canciones** ("la ensalada de tu grupo"), **tabla de posiciones histórica**, **estadísticas** y **amigos**. Los clones actuales son de una sola partida y con catálogo fijo.

---

## 2. Cómo es el juego original (para tener la misma base)

1. Suena ~1 segundo de una canción tapada y se corta.
2. El primero que grita/toca **"¡YO!"** tiene que seguir cantándola o decir cuál es.
3. Se revela la canción y **el grupo decide si la pegó**.

Ese "el grupo decide" es exactamente tu botón **"La tarareo"** con votación. Lo respetamos como mecánica central.

## 3. Competencia (lo que ya hay)

| Sitio | Qué hace | Qué le falta (nuestra oportunidad) |
|---|---|---|
| enunanota.com.ar | Catálogo propio de ~1000 canciones en 16 géneros, pulsadores en los celus | No podés traer tus canciones, sin cuentas ni historial |
| enunanota.juanalmada.com | Salas con código de 6 letras, sin registro, primeros segundos + pulsador | Sin grupos, sin stats, sin rankings |
| juegoenunanota.com | El que armaron en el stream | Pensado para el show, no para tu grupo |

**Posicionamiento:** "El *En una nota* de tu grupo: subí las canciones de ustedes, jugá en la previa y quedá en la tabla".

> El nombre "En una nota" ya lo usan varios sitios; conviene uno propio. Ideas: **LaSaco** ("¿la sacás en una nota?"), **Sacala**, **¡Yo!**, **Al Toque**. Uso *LaSaco* como nombre de trabajo; cambiarlo es buscar/reemplazar.

---

## 4. El problema del audio (decisión clave)

### Por qué Spotify NO
- Desde **feb/mar 2026** el modo desarrollo de la Web API **exige Premium al dueño de la app, permite solo 5 usuarios** y recortó endpoints.
- **Obtener los ítems de una playlist solo funciona con playlists del propio usuario**; de las ajenas devuelve solo metadatos.
- Los **previews de 30s** se cortaron para apps nuevas en nov 2024.
- La cuota extendida es solo para organizaciones. O sea: **una app pública con Spotify como fuente de audio es inviable**.
- El player embebido (iFrame) es para mostrar, y su `play()` programático es poco confiable (autoplay bloqueado, bugs reportados). No sirve para cortar 1 segundo exacto.

### Lo que SÍ hacemos
| Rol | Fuente | Por qué |
|---|---|---|
| **Cargar canciones** | Links de Spotify (lo que la gente ya tiene a mano) | Sacamos título/artista del link público (oEmbed + metadatos OpenGraph, como hace WhatsApp al previsualizar) |
| **Audio del juego** | **Deezer API pública** | Gratis, sin key, sin login, búsqueda + playlists + **preview MP3 de 30s** |
| **Playlists** | Links de playlists de **Deezer** directos + "pegá la lista de links de Spotify" | En Spotify de compu: abrís la playlist → Ctrl+A → Ctrl+C → pegás y te llegan todos los links de tracks |

**Trade-off honesto:** los previews de Deezer suelen ser un tramo de la canción (muchas veces el estribillo), **no siempre el arranque**. Para el juego funciona igual (y hasta mejor: el estribillo es lo que la gente reconoce), pero no es "las primeras notas del tema". Si en v2 querés el arranque exacto, la vía es sumar **YouTube** como fuente (IFrame Player con `seekTo(0)`), con su propia complejidad.

**Riesgo legal (no soy abogado):** usar previews de Deezer en un juego gratis, con atribución y link a Deezer, está dentro del uso esperado de su API pública. **Si algún día lo monetizás**, ahí sí hay que revisar licencias en serio.

---

## 5. Los otros dos problemas técnicos

### Pulsador justo
El que tiene mejor wifi no debería ganar siempre. Solución (en SPEC §9):
- El **servidor es la única autoridad** (el celu nunca "decide" que ganó).
- Medimos el ping de cada jugador y **compensamos la latencia** (hasta 150 ms).
- Abrimos una **ventana de 150 ms** después del primer toque y gana el menor tiempo compensado.

### Audio sincronizado
- **Modo Pantalla (tipo Kahoot):** suena solo en la compu/tele. Sync trivial. **Es el modo principal del MVP.**
- **Modo Remoto (cada uno en su casa, por Discord/llamada):** sincronizamos relojes estilo NTP y el server manda "reproducí en el instante T". Con **Web Audio API** el corte de 1 segundo es exacto. Va en un hito posterior.
- iOS/Safari bloquea audio hasta que el usuario toca algo → pantalla obligatoria "Tocá para activar el sonido" al entrar.

---

## 6. Ideas que suman (las metí en el SPEC como opcionales)

- **"Tu canción no la podés tocar":** el que subió la canción al pool no puede pulsarla (la conoce). Mecánica social buenísima. Configurable.
- **Dificultad progresiva tipo Heardle:** 1 nota → 2s → 4s → 8s; cada extensión vale menos puntos.
- **"¿Vale?" automático:** si escribís "despacito remix" y el sistema duda, en vez de rechazar pasa a votación del grupo.
- **Packs rápidos:** "Cumbia", "Rock nacional", "Previa" armados desde playlists públicas de Deezer, para jugar sin cargar nada.
- **v2 — "¿Quién la subió?":** ronda bonus donde además de la canción adivinás quién del grupo la agregó.
- **Temporadas mensuales** en la tabla del grupo (así el que entra tarde tiene chances).

---

## 7. Alcance: MVP vs después

**MVP (jugable en la previa):** invitado sin registro → crear sala → pegar links → Modo Pantalla con pulsadores → escribir o "La tarareo" con voto → puntaje.

**V1 completa (tu pedido entero):** cuentas (email/Google) + upgrade de invitado, grupos con link de invitación, pool de canciones por grupo, historial, stats, tabla de posiciones, amigos, Modo Remoto.

**V2:** YouTube como fuente, "¿Quién la subió?", temporadas, logros/medallas, modo torneo/equipos.

---

## 8. Stack recomendado (alineado con lo que ya usás)

| Capa | Elección | Motivo |
|---|---|---|
| Web | **Next.js (App Router) + TypeScript + Tailwind** en **Vercel Hobby** | Lo que ya usás |
| Tiempo real | **Node + Socket.IO** en **Render free** | Mismo esquema que tu Catan; server autoritativo por sala |
| Cuentas y datos | **Supabase** (Auth anónima + email/Google, Postgres, RLS) | Login anónimo = "perfil sin registro" que después se vincula a un mail sin perder stats |
| Audio | Deezer API (vía nuestro server) + Web Audio API | Gratis y preciso |
| Monorepo | pnpm workspaces: `apps/web`, `apps/server`, `packages/shared` | La lógica del juego y los tipos de eventos se comparten |

**Ojo con Render free:** se duerme a los ~15 min sin uso (primer arranque ~30–60 s). Mitigación: pantalla "Despertando el server…" + ping externo gratis cada 10 min durante horarios de juego. Alternativa sin sueño y sin tarjeta: Cloudflare Workers + Durable Objects (queda como ADR en el SPEC si Render molesta).
