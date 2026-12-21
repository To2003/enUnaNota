# ADR-010 — Volver a la sala sin duplicarse

**Estado:** aceptada (beta test, 2026-12-21)

## Contexto
En la primera partida real pasaron dos cosas:
1. Un jugador salió y volvió a entrar, y apareció **duplicado** (el viejo quedó gris en la lista).
2. A otro se le cortó a mitad de partida y **no pudo volver** (`GAME_IN_PROGRESS`).

La causa es la misma: el `playerToken` vivía en `sessionStorage` (SPEC §11.3). Se pierde al cerrar
la pestaña, cuando el celu mata la pestaña en segundo plano o cuando el link se abre en otro
navegador (por ejemplo el navegador interno de la cámara al escanear el QR). Sin token, el server
lo trata como alguien nuevo.

## Decisión
1. **Token en `localStorage`** (por código de sala). Sobrevive a cerrar la pestaña. Otra pestaña del
   mismo navegador retoma el mismo jugador (la anterior recibe `REPLACED`); para probar con varias
   pestañas en una sola compu hay que usar ventanas de incógnito o navegadores distintos.
2. **Volver por apodo.** Si `room:join` llega sin token válido y con un `displayName` igual al de un
   jugador activo de la sala (sin distinguir mayúsculas, tildes ni espacios):
   - si ese jugador está **desconectado**, se le devuelve el lugar con su puntaje y un token nuevo
     (el viejo deja de servir). Funciona en el lobby y a mitad de partida;
   - si está **conectado**, se rechaza con `NAME_TAKEN` ("Ya hay alguien conectado con ese apodo…").
     Así dos personas con el mismo apodo no se pisan; si es la misma persona con el celu
     bloqueado, en unos segundos el server detecta la desconexión y puede volver.
3. Un apodo nuevo con la partida empezada sigue rechazándose (`GAME_IN_PROGRESS`), con un mensaje
   que explica que se entra con el mismo apodo.
4. El host puede **sacar jugadores desde la Pantalla** en el lobby (antes solo desde el celu del host).

## Consecuencias
- Cualquiera que sepa el apodo de un jugador desconectado puede ocupar su lugar. Entre amigos en una
  previa es aceptable; con cuentas (M5+) el usuario logueado se identifica por su `user_id`.
- Echar a alguien bloquea su token, no su apodo: si el host saca a un "fantasma" duplicado, la
  persona real puede seguir entrando.
