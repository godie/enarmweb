# HTTP Security Headers Rollout & Rollback Guide

`enarmweb` emits HTTP security headers in both Apache (`public/.htaccess`, deployed via `.github/workflows/deploy.yml` into `dist/.htaccess`) and Nginx (`nginx.conf`, used by `Dockerfile`).

## Content-Security-Policy (CSP)

### Allowlisted Origins
- **Cloudflare R2 images (Active Storage redirect)**:
  - `enarmapi` serves private-bucket Active Storage attachments via `rails_blob_url` on `https://enarmapi.godieboy.com`, which responds with HTTP `302` to a presigned URL on `https://<account_id>.r2.cloudflarestorage.com/<bucket>/<key>` (`force_path_style: true`).
  - `img-src` includes both `https://enarmapi.godieboy.com` and `https://*.r2.cloudflarestorage.com` so the browser allows both the initial API request and the redirect target without committing account-specific IDs to the repository.
- **Google Tag Manager & Google Analytics 4 (per Google CSP guidance)**:
  - `script-src`: `https://*.googletagmanager.com`
  - `img-src`: `https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com`
  - `connect-src`: `https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com`
  - `frame-src`: `https://*.googletagmanager.com`
  - Note: Including `https://analytics.google.com` alongside `https://*.analytics.google.com` covers both bare and regional GA4 collection endpoints (since CSP wildcards only match subdomains). `https://*.g.doubleclick.net` and `https://www.google.com` cover GA4 Google Signals endpoints without opening wildcard `*.google.com`. If country-specific Google Signals TLDs (e.g. `https://www.google.com.mx`) appear during Report-Only/staging validation, add those exact origins before switching to enforcement.
- **PostHog (optional product analytics)**:
  - `script-src` and `connect-src`: `https://*.posthog.com` (covers US/EU ingestion and asset hosts without wildcards outside the PostHog domain).
  - Only loaded/initialized when `VITE_POSTHOG_KEY` and `VITE_POSTHOG_HOST` are configured and runtime/E2E guards allow it; autocapture and session recording are disabled. If a custom/self-hosted host is chosen later, replace this allowlist with that exact origin before enabling it in production.
- **Google OAuth (Google Identity Services)**:
  - `script-src`, `style-src`, `connect-src`, `frame-src`: `https://accounts.google.com`
- **Stripe Checkout**:
  - `connect-src`: `https://enarmapi.godieboy.com` (session creation)
  - Top-level navigation to `https://checkout.stripe.com` via `window.location.href` is unaffected by `form-action 'self'` and `frame-src`.
  - `img-src`: `https://upload.wikimedia.org` (Visa badge on checkout).

### Staging Validation Checklist (Before Enforcing in Production)
Before enforcing `Content-Security-Policy` in production, validate on a staging build (optionally switching `Content-Security-Policy` to `Content-Security-Policy-Report-Only` first to observe DevTools console / violation reports without blocking):
1. **Analytics**: Confirm `gtm.js` loads, `window.dataLayer` initializes, and GA4 hits (`*.google-analytics.com`, `analytics.google.com`, `*.analytics.google.com`, and Google Signals endpoints such as `stats.g.doubleclick.net` / `www.google.com`) succeed with zero CSP violations. If PostHog is configured, confirm its flags/capture requests to `*.posthog.com` succeed with zero CSP violations.
2. **OAuth**: Complete a Google Sign-In flow on `/login` and `/signup` (`accounts.google.com/gsi/client`) with zero CSP violations.
3. **Checkout**: Load `/suscripcion` (plans + Visa badge), create a Stripe checkout session via `enarmapi.godieboy.com`, and confirm redirect to `checkout.stripe.com`.
4. **R2 Images**: Load clinical case images, `/imagenes` (Image Bank), and achievement icons backed by Cloudflare R2 and confirm each `302` redirect renders (`naturalWidth > 0`) with zero CSP violations.

### CSP Rollback
If an unexpected third-party integration is blocked after deployment:
1. Change `Content-Security-Policy` to `Content-Security-Policy-Report-Only` in `public/.htaccess` (and `nginx.conf` if used) to immediately stop enforcement while keeping violation visibility, **or** remove the CSP header line completely.
2. Rebuild and redeploy (`dist/.htaccess` is regenerated from `public/.htaccess`).

## Strict-Transport-Security (HSTS)

### Staged Rollout
`public/.htaccess` starts with a conservative, HTTPS-only HSTS header (`env=HTTPS` ensures it is never sent over plain HTTP):

```apache
Header always set Strict-Transport-Security "max-age=300" env=HTTPS
```

`nginx.conf` omits HSTS because it listens on plain HTTP (`localhost:80`).

Recommended ramp-up schedule:
1. **Stage 1 (current)**: `max-age=300` (5 minutes), **without** `includeSubDomains`. Confirm `https://enarm.godieboy.com` works cleanly with valid TLS and no mixed-content issues.
2. **Stage 2**: Increase `max-age` incrementally: `86400` (1 day) -> `2592000` (30 days) -> `31536000` (1 year).
3. **Stage 3 (optional `includeSubDomains`)**: Audit **every** subdomain under `enarm.godieboy.com` (and confirm no HTTP-only hosts are affected) before appending `; includeSubDomains`.

### HSTS Rollback
> **Important:** Simply deleting the `Strict-Transport-Security` header does **not** clear HSTS for browsers that have already cached a non-zero `max-age`. Those browsers will continue forcing HTTPS until the cached `max-age` expires.

To actively roll back HSTS:
1. Replace the directive in `public/.htaccess` with `max-age=0` over HTTPS:
   ```apache
   Header always set Strict-Transport-Security "max-age=0" env=HTTPS
   ```
2. Build and deploy so returning HTTPS clients receive `max-age=0` and immediately clear the cached HSTS policy.
3. Keep `max-age=0` deployed until active clients have refreshed (or the previous `max-age` window has elapsed), then remove the directive if reverting permanently.

## Automated Regression Tests
- Unit & config parity tests: `npm test` (`src/test/securityHeaders.test.js`)
- Offline browser CSP & synthetic API -> R2 redirect regression test: `npm run test:csp` (`e2e/csp-image-redirect.spec.js`)
