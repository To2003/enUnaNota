# Deploy (M0)

Todo en planes gratis, sin tarjeta.

## Server de juego → Render
1. En Render: **New → Blueprint** y elegí este repo (lee `render.yaml`), o **New → Web Service** con:
   - Root directory: (vacío, raíz del repo)
   - Build: `corepack enable && pnpm install --frozen-lockfile && pnpm -F server build`
   - Start: `pnpm -F server start`
   - Health check: `/health`
2. Variables: `ALLOWED_ORIGINS=https://<tu-app>.vercel.app` (separá con comas si querés sumar `http://localhost:3000`). `NODE_VERSION=22`. `ROOM_SECRET=<cualquier texto largo al azar>` (permite rearmar la sala con el mismo código si el server se reinicia, ADR-012; no lo cambies con partidas en curso).
   - **Branch: `main`.** Cada deploy reinicia el server y corta las partidas en curso: que solo despliegue al mergear.
3. Probá `https://<server>.onrender.com/health` → `{"ok":true,...}`.

## Web → Vercel
1. **Add New → Project**, importá el repo y poné **Root Directory = `apps/web`** (Vercel detecta pnpm y el workspace).
2. Variable: `NEXT_PUBLIC_GAME_SERVER_URL=https://<server>.onrender.com`.
3. Abrí la web: tiene que decir **conectado al server ✅**.

## Keep-alive
Render free se duerme a los ~15 min. Configurá cron-job.org con `GET https://<server>.onrender.com/health` cada 10 min en horario de juego.
