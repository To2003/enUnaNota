---
name: copy-rioplatense
description: Tono y textos de la UI de LaSaco en español rioplatense informal (voseo, "che", humor de previa). Usar al escribir cualquier texto visible: botones, errores, toasts, tutorial, mails, metadatos.
---

# Copy rioplatense

## Voz
- **Voseo siempre**: "tocá", "elegí", "pegá", "sos", "tenés". Nunca "toca/elige/tú/usted".
- Tono de amigos en la previa: corto, canchero, con humor, sin ser ofensivo. Emojis con moderación (máx 1 por mensaje).
- Expresiones válidas: "che", "dale", "bancá", "ni ahí", "la pegó", "bien ahí", "al toque", "posta", "re". Evitar insultos en la UI por defecto.
- Errores: decir qué pasó y qué hacer, sin culpar. "No pudimos leer ese link, ¿es de Spotify o Deezer?".
- Números y horarios en formato argentino (24 h, coma decimal si aplica).

## Textos base (usar estos, no inventar sinónimos)
- Pulsador: **¡YO!**
- Tarareo: **La tarareo 🎤**
- Votos: **👍 La pegó** / **👎 Ni ahí**
- Acierto en nivel 1: **¡La sacó en una nota!**
- Nadie: **Nadie la sacó 💀**
- Server dormido: **Despertando el server, bancá unos segundos…**
- Audio: **Tocá para activar el sonido 🔊**
- Pool: "la ensalada del grupo"

## Dónde viven
- Todos los strings en `apps/web/lib/copy/es-AR.ts` (objeto tipado), no hardcodeados en componentes. Mensajes de error del server con `code` estable y texto en ese mismo estilo.
