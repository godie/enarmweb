# ENARM Web Application

Aplicación web para la preparación del ENARM (V2, Material Design 3): práctica de casos clínicos, simulacros, flashcards con repetición espaciada, mensajería directa, biblioteca clínica, ranking nacional, suscripción y panel de administración.

## Requisitos

- **Node.js 22.x** (recomendado; CI y deploy usan Node 22). Vite 7 requiere Node `20.19+` o `22.12+`.
- **npm** (gestor único del proyecto; no usar yarn/pnpm).
- Navegador moderno para la app y Chromium de Playwright para E2E.

## Instalación y ejecución local

```bash
npm install --legacy-peer-deps
npm start
```

La app queda disponible en `http://localhost:5173` (Vite). Para apuntar a otra API, copia `.env.example` a `.env.local` y define `VITE_API_BASE_URL` (por defecto en localhost se usa `http://localhost:3000`). Las variables `VITE_*` se revisan en `.env.example`; nunca subas `.env`/`.env.local` reales ni credenciales al repositorio.

PostHog es opcional y queda completamente deshabilitado si `VITE_POSTHOG_KEY` o `VITE_POSTHOG_HOST` están vacíos. El flag de especialistas se consulta en `GET /v2/features` y no depende de PostHog. La taxonomía de eventos explícitos y el checklist de privacidad están en [`docs/analytics-events.md`](docs/analytics-events.md).

Build de producción y verificación local:

```bash
npm run build
npm run lint
```

## Pruebas

### Unitarias e integración (Vitest)

```bash
npm test
```

- Runner: Vitest + jsdom + Testing Library (`setupFiles: ./src/test/setupTests.js`).
- Los tests viven junto al código (`*.test.jsx` / `*.test.js`) en `src/`.
- El setup intercepta warnings de consola bloqueantes (`act`, inputs controlados, props inválidas, keys, etc.) y el workflow de CI revisa la salida de tests para evitar regresiones.
- Para correr un archivo o patrón:

```bash
npx vitest run src/v2/__tests__/V2DirectMessaging.test.jsx
```

### E2E (Playwright)

```bash
npm run test:e2e
```

- Configuración: `e2e/playwright.config.js`; specs `e2e/specs/E2E-*.spec.js`; setup de sesión `e2e/setup/auth.setup.js`.
- Los tests corren contra el entorno configurado en `e2e/playwright.config.js` y usan credenciales de runtime desde `~/.config/enarm-e2e.env` (no se versionan credenciales ni valores reales).
- El guard de escritura de `e2e/helpers/fixtures.js` bloquea mutaciones a la API de producción; solo permite lecturas y login. No definas `E2E_ALLOW_PROD_WRITES=1` salvo para una prueba explícita de escritura autorizada.
- Hay pruebas adicionales de CSP/headers en `npm run test:csp` (`e2e/playwright.csp.config.js`).
- No guardes credenciales, tokens ni valores escritos en capturas, logs, trazas o reportes; las capturas de login deben evitar valores sensibles.

## Estructura V2

```
src/
  index.jsx                 Bootstrap: Router, error boundary, FeedbackProvider, AuthInterceptor
  routes/
    AppRoutes.jsx           Rutas públicas, jugador y admin (V2)
    PrivateRoute.jsx        Guard de administrador
  components/
    PlayerRoute.jsx         Guard de jugador autenticado
  modules/Auth.js           Token, userInfo y sesión en localStorage
  services/                 Servicios API compartidos (BaseService, AuthInterceptor, etc.)
  v2/
    layouts/
      V2App.jsx             Shell de jugador + navegación
      V2AdminApp.jsx        Shell de administración + sidebar responsive
    pages/                  Pantallas V2 (jugador y admin) y sus tests
    components/             Componentes V2 reutilizables (feedback, diálogos, nav, etc.)
    hooks/                  Hooks V2 (p. ej. useMySpecialties)
    services/feedbackBus.js Bus de snackbars/confirmaciones (FeedbackProvider)
    styles/v2-theme.css     Tokens MD3, componentes V2 y responsive
    utils/                  Utilidades V2 (errores, preferencias, cola de repaso, etc.)
  test/setupTests.js        Setup global de Vitest
```

- **Rutas:** `/dashboard`, `/practica`, `/simulacro/*`, `/leaderboard`, `/flashcards`, `/mensajes`, `/biblioteca`, `/perfil`, `/suscripcion`, etc.; admin en `/admin/*` (incluye `/admin/ia`).
- **Autenticación/sesión:** `AuthInterceptor` limpia sesión y redirige a `/login` ante un 401 de una petición protegida; el feedback de UI se centraliza en `V2FeedbackProvider`/`feedbackBus` y `V2ErrorBoundary` captura errores de render.
- **Estilos:** usa los tokens `--md-sys-color-*`, radios y sombras de `src/v2/styles/v2-theme.css`; no agregar frameworks CSS legacy.

## Despliegue automático

- **CI de tests:** `.github/workflows/node.js.yml` corre en pull requests y pushes a `master` con Node 22 (`npm ci --legacy-peer-deps`, `npm test` y chequeo de warnings de consola).
- **Deploy a producción (Apache):** `.github/workflows/deploy.yml` se dispara con cada push a `master`: corre tests, construye `dist/` con las variables del environment `producto` y lo publica por `rsync`/SSH en el servidor Apache, incluyendo `public/.htaccess` (fallback SPA a `index.html` y headers de seguridad/CSP).
- Los secretos de despliegue viven únicamente en los secrets/variables de GitHub Actions del environment `producto`; no se documentan ni se copian valores al repo.
- El `.htaccess` debe llegar al servidor: el workflow verifica su existencia y permisos tras el deploy.

## Convenciones de diseño (Stitch primero)

- Todo diseño nuevo o rediseño relevante se pide primero en **Stitch** y se aprueba antes de implementar en código (regla Stitch-first).
- Proyecto Stitch: `6526373873470249380` (enlazado en `.stitch.json`; el archivo solo contiene el ID de proyecto).
- Usar el lenguaje V2/MD3 aprobado: fondo mint claro, superficies con radio grande/sombra suave, tipografía Lexend, iconos Material, botones pill, foco visible y contraste AA; validar desktop (~1440) y móvil (~390).
- Guardar las referencias aprobadas (PNG/HTML) para la pantalla y sus estados (vacío, carga, error) antes de abrir la implementación; no incluir credenciales ni tokens de Stitch en el repo.
- Cualquier pantalla nueva debe incluir tests de comportamiento y, cuando aplique, evidencia visual/E2E de los estados implementados.
