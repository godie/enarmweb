import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

// Valid 1x1 green PNG (67 bytes)
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const API_HOST = 'enarmapi.godieboy.com';
const R2_HOST = 'account1234567890abcdef.r2.cloudflarestorage.com';
const BLOCKED_HOST = 'blocked-origin.example.test';
const GTM_HOST = 'www.googletagmanager.com';
const GA_REGION_HOST = 'region1.google-analytics.com';
const ANALYTICS_BARE_HOST = 'analytics.google.com';
const ANALYTICS_REGION_HOST = 'region1.analytics.google.com';
const DOUBLECLICK_STATS_HOST = 'stats.g.doubleclick.net';
const GOOGLE_SIGNALS_HOST = 'www.google.com';
const GSI_HOST = 'accounts.google.com';

const SYNTHETIC_HOSTS = new Set([
  API_HOST,
  R2_HOST,
  BLOCKED_HOST,
  GTM_HOST,
  GA_REGION_HOST,
  ANALYTICS_BARE_HOST,
  ANALYTICS_REGION_HOST,
  DOUBLECLICK_STATS_HOST,
  GOOGLE_SIGNALS_HOST,
  GSI_HOST,
]);

function extractHtaccessCsp() {
  const htaccess = fs.readFileSync(path.join(repoRoot, 'public/.htaccess'), 'utf8');
  const match = htaccess.match(
    /Header\s+always\s+set\s+Content-Security-Policy\s+"([^"]+)"/
  );
  if (!match) {
    throw new Error('Content-Security-Policy header not found in public/.htaccess');
  }
  return match[1];
}

function extractNginxCsps() {
  const nginxConf = fs.readFileSync(path.join(repoRoot, 'nginx.conf'), 'utf8');
  const matches = [
    ...nginxConf.matchAll(
      /add_header\s+Content-Security-Policy\s+"([^"]+)"\s+always;/g
    ),
  ];
  if (matches.length !== 3) {
    throw new Error(`Expected 3 CSP headers in nginx.conf, found ${matches.length}`);
  }
  return matches.map((m) => m[1]);
}

function createEphemeralCert() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enarmweb-csp-tls-'));
  const keyPath = path.join(tmpDir, 'key.pem');
  const certPath = path.join(tmpDir, 'cert.pem');
  const san = [...SYNTHETIC_HOSTS].map((h) => `DNS:${h}`).join(',');
  execFileSync('openssl', [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-keyout',
    keyPath,
    '-out',
    certPath,
    '-days',
    '1',
    '-subj',
    '/CN=localhost',
    '-addext',
    `subjectAltName=${san}`,
  ], { stdio: 'ignore' });
  return {
    tmpDir,
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };
}

function startHarness(cspValue) {
  const tls = createEphemeralCert();
  const hits = {
    apiR2Redirect: 0,
    r2Image: 0,
    apiBlockedRedirect: 0,
    blockedImage: 0,
  };

  // Local HTTP server serving the test page with the exact unmodified CSP header
  const appServer = http.createServer((req, res) => {
    if (req.url === '/harness.js') {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Content-Security-Policy': cspValue,
      });
      res.end(`
        window.__cspViolations = [];
        document.addEventListener('securitypolicyviolation', (e) => {
          window.__cspViolations.push({
            effectiveDirective: e.effectiveDirective,
            violatedDirective: e.violatedDirective,
            blockedURI: e.blockedURI,
          });
        });
      `);
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': cspValue,
    });
    res.end(`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <title>CSP Regression Harness</title>
          <script src="/harness.js"></script>
        </head>
        <body>
          <main id="app"></main>
        </body>
      </html>`);
  });

  // Local HTTPS server simulating API 302 redirects, Cloudflare R2, blocked host, and Google endpoints
  const httpsServer = https.createServer({ key: tls.key, cert: tls.cert }, (req, res) => {
    const host = String(req.headers.host || '').split(':')[0];
    const reqUrl = req.url || '/';

    if (host === API_HOST && reqUrl.startsWith('/rails/active_storage/blobs/redirect/synthetic-r2/')) {
      hits.apiR2Redirect += 1;
      res.writeHead(302, {
        Location: `https://${R2_HOST}/enarm-media/clinical-case.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=synthetic`,
      });
      res.end();
      return;
    }

    if (host === R2_HOST && reqUrl.startsWith('/enarm-media/clinical-case.png')) {
      hits.r2Image += 1;
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Length': TINY_PNG_BUFFER.length,
      });
      res.end(TINY_PNG_BUFFER);
      return;
    }

    if (host === API_HOST && reqUrl.startsWith('/rails/active_storage/blobs/redirect/synthetic-blocked/')) {
      hits.apiBlockedRedirect += 1;
      res.writeHead(302, {
        Location: `https://${BLOCKED_HOST}/evil.png`,
      });
      res.end();
      return;
    }

    if (host === BLOCKED_HOST) {
      hits.blockedImage += 1;
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Length': TINY_PNG_BUFFER.length,
      });
      res.end(TINY_PNG_BUFFER);
      return;
    }

    if (host === GTM_HOST && reqUrl.startsWith('/gtm.js')) {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end('window.__gtmLoaded = true;');
      return;
    }

    if (host === GSI_HOST && reqUrl.startsWith('/gsi/client')) {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end('window.__gsiLoaded = true;');
      return;
    }

    if (
      host === GA_REGION_HOST ||
      host === ANALYTICS_BARE_HOST ||
      host === ANALYTICS_REGION_HOST ||
      host === DOUBLECLICK_STATS_HOST ||
      host === GOOGLE_SIGNALS_HOST
    ) {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
      res.end();
      return;
    }

    res.writeHead(404);
    res.end('Not Found');
  });

  // Local HTTP CONNECT proxy routing synthetic HTTPS hostnames (port 443) to httpsServer
  const proxyServer = http.createServer((req, res) => {
    res.writeHead(405);
    res.end();
  });

  return new Promise((resolve) => {
    appServer.listen(0, '127.0.0.1', () => {
      const appPort = appServer.address().port;
      httpsServer.listen(0, '127.0.0.1', () => {
        const httpsPort = httpsServer.address().port;

        proxyServer.on('connect', (req, clientSocket, head) => {
          const [targetHost] = String(req.url || '').split(':');
          if (!SYNTHETIC_HOSTS.has(targetHost)) {
            clientSocket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
            clientSocket.destroy();
            return;
          }
          const upstream = net.connect(httpsPort, '127.0.0.1', () => {
            clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
            if (head && head.length) upstream.write(head);
            upstream.pipe(clientSocket);
            clientSocket.pipe(upstream);
          });
          upstream.on('error', () => clientSocket.destroy());
          clientSocket.on('error', () => upstream.destroy());
        });

        proxyServer.listen(0, '127.0.0.1', () => {
          const proxyPort = proxyServer.address().port;
          resolve({
            hits,
            baseUrl: `http://127.0.0.1:${appPort}`,
            proxyUrl: `http://127.0.0.1:${proxyPort}`,
            close: async () => {
              await new Promise((r) => proxyServer.close(r));
              await new Promise((r) => httpsServer.close(r));
              await new Promise((r) => appServer.close(r));
              fs.rmSync(tls.tmpDir, { recursive: true, force: true });
            },
          });
        });
      });
    });
  });
}

test.describe('CSP browser regression tests (Apache & Nginx parity)', () => {
  let harness;

  test.beforeAll(async () => {
    const cspValue = extractHtaccessCsp();
    const nginxCsps = extractNginxCsps();
    for (const nginxCsp of nginxCsps) {
      expect(nginxCsp).toBe(cspValue);
    }
    harness = await startHarness(cspValue);
  });

  test.afterAll(async () => {
    if (harness) {
      await harness.close();
    }
  });

  test('renders an image after a synthetic API 302 redirect to Cloudflare R2 without CSP violations', async ({ browser }) => {
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      proxy: { server: harness.proxyUrl, bypass: '127.0.0.1,localhost' },
    });
    const page = await context.newPage();

    try {
      await page.goto(harness.baseUrl, { waitUntil: 'domcontentloaded' });

      const apiImageUrl = `https://${API_HOST}/rails/active_storage/blobs/redirect/synthetic-r2/clinical-case.png`;
      const result = await page.evaluate((src) => {
        return new Promise((resolve) => {
          const img = document.createElement('img');
          img.alt = 'Synthetic R2 Clinical Case';
          img.onload = () =>
            resolve({
              loaded: true,
              complete: img.complete,
              naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight,
            });
          img.onerror = () =>
            resolve({
              loaded: false,
              complete: img.complete,
              naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight,
            });
          img.src = src;
          document.getElementById('app').appendChild(img);
        });
      }, apiImageUrl);

      const violations = await page.evaluate(() => window.__cspViolations);

      expect(harness.hits.apiR2Redirect).toBe(1);
      expect(harness.hits.r2Image).toBe(1);
      expect(violations).toEqual([]);
      expect(result.loaded).toBe(true);
      expect(result.complete).toBe(true);
      expect(result.naturalWidth).toBe(1);
      expect(result.naturalHeight).toBe(1);
    } finally {
      await context.close();
    }
  });

  test('blocks a synthetic API 302 redirect to an unapproved image origin under CSP (negative control)', async ({ browser }) => {
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      proxy: { server: harness.proxyUrl, bypass: '127.0.0.1,localhost' },
    });
    const page = await context.newPage();

    try {
      await page.goto(harness.baseUrl, { waitUntil: 'domcontentloaded' });

      const apiImageUrl = `https://${API_HOST}/rails/active_storage/blobs/redirect/synthetic-blocked/evil.png`;
      const result = await page.evaluate((src) => {
        return new Promise((resolve) => {
          const img = document.createElement('img');
          img.alt = 'Blocked Redirect Image';
          img.onload = () =>
            resolve({ loaded: true, naturalWidth: img.naturalWidth });
          img.onerror = () =>
            resolve({ loaded: false, naturalWidth: img.naturalWidth });
          img.src = src;
          document.getElementById('app').appendChild(img);
        });
      }, apiImageUrl);

      const violations = await page.evaluate(() => window.__cspViolations);

      expect(harness.hits.apiBlockedRedirect).toBe(1);
      expect(harness.hits.blockedImage).toBe(0);
      expect(result.loaded).toBe(false);
      expect(result.naturalWidth).toBe(0);
      expect(violations.length).toBeGreaterThanOrEqual(1);
      expect(violations.some((v) => v.effectiveDirective === 'img-src')).toBe(true);
    } finally {
      await context.close();
    }
  });

  test('allows Google Tag Manager, GA4 regional beacons, and Google Identity Services under CSP', async ({ browser }) => {
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      proxy: { server: harness.proxyUrl, bypass: '127.0.0.1,localhost' },
    });
    const page = await context.newPage();

    try {
      await page.goto(harness.baseUrl, { waitUntil: 'domcontentloaded' });

      const outcome = await page.evaluate(async () => {
        const loadScript = (src) =>
          new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = () => resolve(true);
            s.onerror = () => reject(new Error(`Failed to load ${src}`));
            document.head.appendChild(s);
          });

        await loadScript('https://www.googletagmanager.com/gtm.js?id=GTM-TEST');
        await loadScript('https://accounts.google.com/gsi/client');

        const gaRes = await fetch('https://region1.google-analytics.com/g/collect?v=2');
        const analyticsBareRes = await fetch('https://analytics.google.com/g/collect?v=2');
        const analyticsRes = await fetch('https://region1.analytics.google.com/g/collect?v=2');
        const doubleclickRes = await fetch('https://stats.g.doubleclick.net/g/collect?v=2');
        const googleSignalsRes = await fetch('https://www.google.com/ads/ga-audiences');

        return {
          gtmLoaded: Boolean(window.__gtmLoaded),
          gsiLoaded: Boolean(window.__gsiLoaded),
          gaStatus: gaRes.status,
          analyticsBareStatus: analyticsBareRes.status,
          analyticsStatus: analyticsRes.status,
          doubleclickStatus: doubleclickRes.status,
          googleSignalsStatus: googleSignalsRes.status,
          violations: window.__cspViolations,
        };
      });

      expect(outcome.gtmLoaded).toBe(true);
      expect(outcome.gsiLoaded).toBe(true);
      expect(outcome.gaStatus).toBe(204);
      expect(outcome.analyticsBareStatus).toBe(204);
      expect(outcome.analyticsStatus).toBe(204);
      expect(outcome.doubleclickStatus).toBe(204);
      expect(outcome.googleSignalsStatus).toBe(204);
      expect(outcome.violations).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
