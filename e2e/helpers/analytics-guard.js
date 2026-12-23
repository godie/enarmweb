const POSTHOG_URL_PATTERN = '**/*posthog.com/**';

// Defensa en runtime para Playwright contra producción: la app debe ignorar
// PostHog aunque el bundle tenga la key configurada, y cualquier petición al
// host de PostHog se aborta como segunda capa.
export async function installAnalyticsGuard(page) {
  await page.addInitScript(() => {
    window.__ENARM_DISABLE_ANALYTICS__ = true;
    try {
      window.localStorage.setItem('enarm_analytics_opt_out', '1');
    } catch {
      // Si el almacenamiento no está disponible, la bandera en window basta.
    }
  });
  await page.route(POSTHOG_URL_PATTERN, (route) => route.abort());
}
