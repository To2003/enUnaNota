/** Stable error codes sent in the `error` event. Messages follow the copy-rioplatense skill. */
export const ERROR_MESSAGES = {
  BAD_PAYLOAD: 'Algo mandaste mal, recargá',
  ROOM_NOT_FOUND: 'No encontramos esa sala, fijate el código',
  ROOM_FULL: 'La sala está llena (máximo 12)',
  GAME_IN_PROGRESS:
    'La partida ya arrancó. Si estabas jugando, entrá con el mismo apodo que usaste.',
  NOT_IN_ROOM: 'No estás en ninguna sala',
  NOT_HOST: 'Eso lo puede hacer solo quien armó la partida',
  WRONG_PHASE: 'Ahora no se puede hacer eso',
  NOT_ENOUGH_PLAYERS: 'Hace falta al menos un jugador conectado para arrancar',
  NO_FRESH_TRACKS: 'Ya salieron todos los temas. Sumá más o mezclá todo de nuevo.',
  NO_TRACKS: 'No hay canciones para jugar, sumá algunas',
  NO_SCREEN: 'Falta la Pantalla: abrila en la compu o la tele',
  NOT_YOUR_TURN: 'No te toca responder',
  NOT_ELIGIBLE: 'En esta no votás vos',
  NO_JUDGE: 'Elegí quién es el juez (tiene que estar conectado y jugar alguien más)',
  NOT_JUDGE: 'Esto lo decide el juez',
  TYPING_DISABLED: 'En esta partida no se escribe, tarareala',
  HUMMING_DISABLED: 'En esta partida no vale tararear',
  RATE_LIMITED: 'Pará un poco, che',
  KICKED: 'Te sacaron de esta partida',
  REPLACED: 'Abriste la partida en otra pestaña',
  BAD_NAME: 'Che, elegí otro apodo',
  NAME_TAKEN:
    'Ya hay alguien conectado con ese apodo. Si sos vos, esperá unos segundos y probá de nuevo.',
  RESOLVE_FAILED: 'No pudimos buscar esas canciones, probá de nuevo',
  SERVER_RESTARTED: 'Se reinició el server, armá otra partida',
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

export function errorPayload(code: ErrorCode): { code: ErrorCode; message: string } {
  return { code, message: ERROR_MESSAGES[code] };
}
