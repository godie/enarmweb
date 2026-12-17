import { expect } from './fixtures.js';

// En móvil, Chromium expande innerWidth al ancho del contenido que desborda;
// por eso se compara contra el viewport visual y el innerWidth.
export async function expectNoHorizontalOverflow(page) {
  await page.evaluate(async () => {
    if (document.fonts?.ready) await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    visualWidth: Math.round(window.visualViewport?.width ?? window.innerWidth),
  }));
  const maxAllowed = Math.min(metrics.innerWidth, metrics.visualWidth);
  expect(
    metrics.scrollWidth,
    `scroll horizontal: scrollWidth=${metrics.scrollWidth} > viewport=${maxAllowed} (innerWidth=${metrics.innerWidth}, visualWidth=${metrics.visualWidth})`
  ).toBeLessThanOrEqual(maxAllowed + 1);
  return metrics;
}

// GET autenticado usando el token de la sesión del jugador en localStorage.
export async function apiGet(page, path) {
  return page.evaluate(async (apiPath) => {
    const token = localStorage.getItem('token');
    const res = await fetch(`https://enarmapi.godieboy.com${apiPath}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }, path);
}

export async function getPlayerInfo(page) {
  return page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('userInfo') || '{}');
    } catch {
      return {};
    }
  });
}
