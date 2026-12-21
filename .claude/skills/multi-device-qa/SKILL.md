---
name: multi-device-qa
description: Cómo probar LaSaco con varios jugadores a la vez (Playwright multi-contexto, clientes socket simulados, latencia inyectada, audio en iOS). Usar al verificar un hito, escribir E2E o depurar bugs que solo pasan con varios dispositivos.
---

# QA multi-dispositivo

## Integración (sin navegador)
- Levantar el server en puerto efímero dentro del test; crear N `socket.io-client`.
- Inyectar latencia con un wrapper que demora `emit` y la recepción (`setTimeout` controlado por fake timers de Vitest).
- Escenario estándar: 1 host, 3 jugadores con 20/80/150 ms, 3 rondas cubriendo escrita, tarareo y nadie.

## E2E (Playwright)
- `browser.newContext()` por rol: `screen` (1280x720), `p1` (iPhone 14 device descriptor), `p2`, `p3` (Pixel 7).
- Mockear audio: `page.addInitScript` que reemplaza `AudioContext.decodeAudioData` y `start()` por stubs que emiten eventos — los tests no dependen de sonido real.
- Mockear Deezer/Spotify con `page.route` o levantando el server con `MUSIC_FIXTURES=1`.
- Assert de UI por texto rioplatense (`getByRole('button', { name: '¡YO!' })`).

## Manual antes de deploy (checklist)
- [ ] iPhone Safari: aparece "Tocá para activar el sonido" y después suena en la Pantalla/celu.
- [ ] Android Chrome: vibración al tocar.
- [ ] Compu: Espacio pulsa, Enter envía, 1/2 votan.
- [ ] Tele por HDMI: se lee la Pantalla a 3 m.
- [ ] Cortar wifi de un celu 10 s a mitad de ronda → vuelve con su puntaje.
- [ ] Render dormido → mensaje de despertar y entra solo.
- [ ] Modo Remoto: 3 dispositivos, el fragmento arranca "a la vez" (grabar con otro celu si hace falta).

## Herramientas
- Chrome DevTools MCP (si está instalado) para inspeccionar consola/red de cada pestaña y simular throttling.
