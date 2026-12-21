import { devices, expect, test, type Browser, type Page } from '@playwright/test';

const SHOTS = process.env.E2E_SHOTS; // folder for screenshots (optional, design review)
// E2E_LINKS (space separated) runs the same match against a real server with real songs.
const links = process.env.E2E_LINKS?.split(/\s+/).filter(Boolean) ?? [
  ...[900001, 900002, 900003, 900004, 900005].map((id) => `https://www.deezer.com/track/${id}`),
];

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  // Background tabs throttle requestAnimationFrame: bring the page forward so Motion settles.
  await page.bringToFront();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

const consoleErrors: string[] = [];
function watchConsole(page: Page, who: string) {
  page.on('console', (m) => {
    // With real songs, album covers come straight from Deezer's image CDN; a sandbox may block it.
    if (process.env.E2E_LINKS && m.text().startsWith('Failed to load resource')) return;
    if (m.type() === 'error') consoleErrors.push(`[${who}] ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`[${who}] ${e.message}`));
}

async function newPlayer(browser: Browser, code: string, name: string, mobile = false) {
  const ctx = await browser.newContext(
    mobile
      ? { ...devices['iPhone 13'], defaultBrowserType: undefined }
      : { viewport: { width: 420, height: 860 } },
  );
  const page = await ctx.newPage();
  watchConsole(page, name);
  await page.goto(`/p/${code}`);
  const enter = page.getByRole('button', { name: 'Entrar a la sala' });
  await expect(async () => {
    await page.getByLabel('Tu apodo').fill(name);
    await expect(enter).toBeEnabled({ timeout: 1000 });
  }).toPass();
  await enter.click();
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  return page;
}

const buzzer = (p: Page) => p.getByRole('button', { name: '¡YO!' });

async function buzzWhenReady(p: Page) {
  await expect(buzzer(p)).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
  await buzzer(p).dispatchEvent('pointerdown');
}

test('screen + 3 players play a full match (hum, vote, wrong answer, skip)', async ({
  browser,
}) => {
  // --- Host creates the match on the computer that will be the Screen (CU-01, CU-02)
  const screenCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const screen = await screenCtx.newPage();
  watchConsole(screen, 'screen');
  await screen.goto('/');
  await shot(screen, '01-home');
  await screen.getByRole('link', { name: 'Armar partida' }).click();
  const search = screen.getByRole('button', { name: 'Buscar canciones' });
  // In dev the page may hydrate after the first fill: retry until React sees the text.
  await expect(async () => {
    await screen.getByRole('textbox').first().fill(links.join('\n'));
    await expect(search).toBeEnabled({ timeout: 1000 });
  }).toPass();
  await search.click();
  await expect(screen.getByText(`${links.length} canciones listas`)).toBeVisible();
  await screen.getByRole('slider').fill('3');
  await shot(screen, '02-new');
  await screen.getByRole('button', { name: 'Crear sala' }).click();
  await screen.waitForURL(/\/p\/[A-Z]{6}\/screen$/);
  const code = screen.url().match(/\/p\/([A-Z]{6})\/screen/)?.[1] ?? '';
  await screen.getByRole('button', { name: /Tocá para activar el sonido/ }).click();

  // --- Players join (CU-05), one of them on an iPhone viewport
  const juli = await newPlayer(browser, code, 'Juli', true);
  const tomi = await newPlayer(browser, code, 'Tomi');
  let caro = await newPlayer(browser, code, 'Caro');
  await expect(screen.getByText('3 jugadores')).toBeVisible();
  // Caro closes everything and comes back from a fresh browser: same player, no duplicate.
  await caro.context().close();
  caro = await newPlayer(browser, code, 'Caro');
  await expect(screen.getByText('3 jugadores')).toBeVisible();
  await expect(screen.getByText(`${links.length} canciones en la ensalada`)).toBeVisible();
  await shot(screen, '03-screen-lobby');
  await shot(juli, '04-player-lobby');

  await screen.getByRole('button', { name: 'Arrancar' }).click();

  // --- Round 1: Juli buzzes and hums, the others approve (CU-10, CU-12)
  await expect(buzzer(juli)).toBeVisible({ timeout: 20_000 });
  await shot(juli, '05-player-buzzer');
  await buzzWhenReady(juli);
  await expect(screen.getByText('¡Tocó Juli!')).toBeVisible();
  await shot(screen, '06-screen-buzz');
  await shot(juli, '07-player-answer');
  await juli.getByRole('button', { name: 'La tarareo 🎤' }).click();
  await expect(tomi.getByRole('button', { name: '👍 La pegó' })).toBeVisible();
  await shot(tomi, '08-player-vote');
  await tomi.getByRole('button', { name: '👍 La pegó' }).click();
  await shot(screen, '09-screen-vote');
  await caro.getByRole('button', { name: '👍 La pegó' }).click();
  await expect(screen.getByText(/La sacó Juli/)).toBeVisible();
  await shot(screen, '10-screen-reveal');
  await shot(juli, '11-player-reveal');
  await expect(screen.getByRole('heading', { name: 'Tabla' })).toBeVisible({ timeout: 15_000 });
  await shot(screen, '12-screen-scoreboard');

  // --- Round 2: Tomi answers wrong and gets locked, Caro hums and wins (CU-11)
  await buzzWhenReady(tomi);
  const input = tomi.getByLabel('¿Cómo se llama?');
  await input.fill('zzz cualquiera');
  await input.press('Enter');
  await expect(screen.getByText(/Tomi puso «zzz cualquiera» y no es/)).toBeVisible();
  await expect(tomi.getByText('Ya erraste esta, aguantá 🙃')).toBeVisible();
  await shot(tomi, '13-player-locked');
  await buzzWhenReady(caro);
  await caro.getByRole('button', { name: 'La tarareo 🎤' }).click();
  await juli.getByRole('button', { name: '👍 La pegó' }).click();
  await tomi.getByRole('button', { name: '👍 La pegó' }).click();
  await expect(screen.getByRole('heading', { name: 'Tabla' })).toBeVisible({ timeout: 30_000 });

  // --- Round 3: the host skips it from the Screen (CU-15)
  await expect(screen.getByRole('button', { name: 'Saltear canción' })).toBeVisible({
    timeout: 20_000,
  });
  await screen.getByRole('button', { name: 'Saltear canción' }).click();
  await expect(screen.getByText('Nadie la sacó 💀')).toBeVisible();

  // --- Game over: podium everywhere (CU-17)
  await expect(screen.getByText('¡Terminó!')).toBeVisible({ timeout: 20_000 });
  await expect(juli.getByText('¡Terminó!')).toBeVisible();
  await screen.waitForTimeout(1500);
  await shot(screen, '14-screen-podium');
  await shot(juli, '15-player-podium');
  await expect(juli.getByText('Si hay revancha, arranca acá mismo.')).toBeVisible();

  // --- Rematch in the same room, only with the songs that did not play (ADR-011)
  await screen.getByRole('button', { name: 'Revancha' }).click();
  await expect(screen.getByText('Revancha: ¿con qué temas?')).toBeVisible();
  await expect(screen.getByText('3 jugadores')).toBeVisible();
  const fresh = screen.getByRole('button', {
    name: `Los que no salieron (quedan ${links.length - 3})`,
  });
  await expect(fresh).toBeEnabled();
  await expect(screen.getByRole('button', { name: 'Mezclar todo de nuevo' })).toBeEnabled();
  await expect(juli.getByText('Esperando que arranque la partida…')).toBeVisible();
  await shot(screen, '16-screen-rematch-lobby');
  await fresh.click();
  await expect(buzzer(juli)).toBeVisible({ timeout: 20_000 });
  await expect(screen.getByText(`Canción 1 de ${Math.min(3, links.length - 3)}`)).toBeVisible({
    timeout: 20_000,
  });
  expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
});
