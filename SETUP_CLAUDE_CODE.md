# Setup de Claude Code para LaSaco

Las **skills propias del proyecto** ya vienen en `.claude/skills/` (se cargan solas al abrir Claude Code en la carpeta del repo). Acá va lo externo que conviene sumar.

> Los comandos pueden haber cambiado de nombre; si alguno falla, abrí `/plugin` → *Discover* y buscalo por nombre.

## 1. Plugins / skills recomendados

| Para qué | Plugin | Cómo |
|---|---|---|
| Brainstorm, planes por tareas, TDD, verificación antes de decir "listo" | **Superpowers** (obra) | `/plugin marketplace add obra/superpowers-marketplace` → `/plugin install superpowers@superpowers-marketplace` |
| Spec → plan → build → test → review → ship por comandos | **agent-skills** (Addy Osmani) | `/plugin marketplace add addyosmani/agent-skills` → instalarlo desde `/plugin` |
| Que la UI no parezca "hecha por IA" | **frontend-design** (oficial de Anthropic) | `/plugin install frontend-design@claude-plugins-official` |
| Revisión de PRs | **code-review** (oficial) | `/plugin install code-review@claude-plugins-official` |

Uso sugerido por hito:
- Arranque de hito: `/agent-skills:plan` o la skill *writing-plans* de Superpowers sobre la sección del SPEC.
- Motor y matching (M1): skill *test-driven-development*.
- Vistas (M4, M8): *frontend-design* + la sección §13 del SPEC.
- Cierre de hito: *verification-before-completion* + `/code-review`.

## 2. MCP servers

| Para qué | Comando |
|---|---|
| Supabase (migraciones, consultas, logs, RLS) | `claude mcp add --transport http supabase https://mcp.supabase.com/mcp` |
| Probar en navegador real, consola y red | `claude mcp add chrome-devtools -- npx chrome-devtools-mcp@latest` |
| E2E / abrir varias pestañas como jugadores | `claude mcp add playwright -- npx @playwright/mcp@latest` |
| Docs actualizadas de librerías (Next, Socket.IO, Supabase) | `claude mcp add --transport http context7 https://mcp.context7.com/mcp` |

Con el MCP de Supabase, **usá un proyecto de desarrollo**, no el de producción, y preferí modo solo lectura cuando no esté migrando.

## 3. Cuentas que necesitás (todas gratis, sin tarjeta)
- GitHub (repo `To2003/lasaco`).
- Vercel Hobby (importar `apps/web`, root directory `apps/web`).
- Render (Web Service gratis apuntando a `apps/server`, build `pnpm install && pnpm -F server build`, start `pnpm -F server start`).
- Supabase (proyecto free; activar **Anonymous sign-ins**, Google provider y magic link; Turnstile en *Auth → Bot protection*).
- Cloudflare (solo para la site key de Turnstile).
- cron-job.org o similar: GET a `https://<server>.onrender.com/health` cada 10 min en horarios de juego.

## 4. Permisos recomendados (`.claude/settings.json`)
```json
{
  "permissions": {
    "allow": [
      "Bash(pnpm *)",
      "Bash(git status)", "Bash(git diff *)", "Bash(git add *)", "Bash(git commit *)",
      "Bash(supabase start)", "Bash(supabase db reset)", "Bash(supabase migration new *)"
    ],
    "deny": [
      "Bash(git push --force*)",
      "Bash(supabase db push*)",
      "Read(./**/.env*)"
    ]
  }
}
```
(`supabase db push` a producción lo hacés vos a mano.)
