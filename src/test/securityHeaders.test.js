import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

const readRepoFile = (relPath) =>
  fs.readFileSync(path.join(repoRoot, relPath), 'utf8');

const parseNginxAddHeaders = (blockText) => {
  const headers = new Map();
  const regex = /add_header\s+([A-Za-z0-9-]+)\s+"([^"]+)"(?:\s+(always))?;/g;
  let match;
  while ((match = regex.exec(blockText)) !== null) {
    headers.set(match[1], { value: match[2], always: match[3] === 'always' });
  }
  return headers;
};

const parseHtaccessHeaders = (content) => {
  const modHeadersMatch = content.match(
    /<IfModule\s+mod_headers\.c>([\s\S]*?)<\/IfModule>/
  );
  if (!modHeadersMatch) return new Map();

  const headers = new Map();
  const regex =
    /Header\s+always\s+set\s+([A-Za-z0-9-]+)\s+"([^"]+)"(?:[ \t]+([^\r\n]+))?/g;
  let match;
  while ((match = regex.exec(modHeadersMatch[1])) !== null) {
    headers.set(match[1], {
      value: match[2],
      condition: match[3] ? match[3].trim() : null,
    });
  }
  return headers;
};

const parseCspDirectives = (csp) => {
  const directives = new Map();
  for (const part of csp.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...values] = trimmed.split(/\s+/);
    directives.set(name, values);
  }
  return directives;
};

const REQUIRED_SECURITY_HEADERS = [
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Content-Security-Policy',
];

describe('HTTP security headers configuration', () => {
  const nginxConf = readRepoFile('nginx.conf');
  const htaccess = readRepoFile('public/.htaccess');
  const indexHtml = readRepoFile('index.html');
  const themeInitJs = readRepoFile('public/theme-init.js');

  it('defines all required security headers with always flag in nginx.conf server block and every asset location block', () => {
    const locationBlocks = [];
    const strippedServerBlock = nginxConf.replace(
      /location\s+[^{]+\{[\s\S]*?\}/g,
      (block) => {
        locationBlocks.push(block);
        return '';
      }
    );

    const serverHeaders = parseNginxAddHeaders(strippedServerBlock);
    for (const headerName of REQUIRED_SECURITY_HEADERS) {
      expect(serverHeaders.has(headerName), `server missing ${headerName}`).toBe(true);
      expect(serverHeaders.get(headerName).always, `server ${headerName} missing always`).toBe(true);
    }

    expect(serverHeaders.get('X-Content-Type-Options').value).toBe('nosniff');
    expect(serverHeaders.get('X-Frame-Options').value).toBe('DENY');
    expect(serverHeaders.get('Referrer-Policy').value).toBe('strict-origin');
    expect(serverHeaders.has('Strict-Transport-Security')).toBe(false);

    const cacheControlLocations = locationBlocks.filter((block) =>
      block.includes('add_header Cache-Control')
    );
    expect(cacheControlLocations.length).toBe(2);

    for (const block of cacheControlLocations) {
      const locHeaders = parseNginxAddHeaders(block);
      for (const headerName of REQUIRED_SECURITY_HEADERS) {
        expect(locHeaders.has(headerName), `location missing ${headerName}`).toBe(true);
        expect(locHeaders.get(headerName).always, `location ${headerName} missing always`).toBe(true);
        expect(locHeaders.get(headerName).value).toBe(
          serverHeaders.get(headerName).value
        );
      }
    }
  });

  it('defines matching security headers and HTTPS-only HSTS in public/.htaccess while preserving SPA rewrites', () => {
    const htaccessHeaders = parseHtaccessHeaders(htaccess);
    const nginxServerHeaders = parseNginxAddHeaders(
      nginxConf.replace(/location\s+[^{]+\{[\s\S]*?\}/g, '')
    );

    for (const headerName of REQUIRED_SECURITY_HEADERS) {
      expect(htaccessHeaders.has(headerName), `.htaccess missing ${headerName}`).toBe(true);
      expect(htaccessHeaders.get(headerName).value).toBe(
        nginxServerHeaders.get(headerName).value
      );
      expect(htaccessHeaders.get(headerName).condition).toBeNull();
    }

    expect(htaccessHeaders.has('Strict-Transport-Security')).toBe(true);
    expect(htaccessHeaders.get('Strict-Transport-Security').value).toBe(
      'max-age=300'
    );
    expect(htaccessHeaders.get('Strict-Transport-Security').value).not.toContain(
      'includeSubDomains'
    );
    expect(htaccessHeaders.get('Strict-Transport-Security').condition).toBe(
      'env=HTTPS'
    );

    expect(htaccess).toContain('<IfModule mod_rewrite.c>');
    expect(htaccess).toContain('RewriteRule ^ index.html [L]');
  });

  it('enforces a strict Content-Security-Policy without unsafe-inline scripts while allowlisting verified origins', () => {
    const htaccessHeaders = parseHtaccessHeaders(htaccess);
    const csp = htaccessHeaders.get('Content-Security-Policy').value;
    const directives = parseCspDirectives(csp);

    expect(directives.get('default-src')).toEqual(["'self'"]);
    expect(directives.get('base-uri')).toEqual(["'self'"]);
    expect(directives.get('object-src')).toEqual(["'none'"]);
    expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
    expect(directives.get('form-action')).toEqual(["'self'"]);

    const scriptSrc = directives.get('script-src');
    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrc).toContain('https://accounts.google.com');
    expect(scriptSrc).toContain('https://*.googletagmanager.com');
    expect(scriptSrc).toContain('https://connect.facebook.net');
    expect(scriptSrc).toContain('https://*.posthog.com');

    const styleSrc = directives.get('style-src');
    expect(styleSrc).toContain("'self'");
    expect(styleSrc).toContain('https://fonts.googleapis.com');
    expect(styleSrc).toContain('https://accounts.google.com');

    const fontSrc = directives.get('font-src');
    expect(fontSrc).toContain("'self'");
    expect(fontSrc).toContain('https://fonts.gstatic.com');

    const imgSrc = directives.get('img-src');
    expect(imgSrc).toContain("'self'");
    expect(imgSrc).toContain('data:');
    expect(imgSrc).toContain('https://lh3.googleusercontent.com');
    expect(imgSrc).toContain('https://upload.wikimedia.org');
    expect(imgSrc).toContain('https://*.google-analytics.com');
    expect(imgSrc).toContain('https://analytics.google.com');
    expect(imgSrc).toContain('https://*.analytics.google.com');
    expect(imgSrc).toContain('https://*.googletagmanager.com');
    expect(imgSrc).toContain('https://*.g.doubleclick.net');
    expect(imgSrc).toContain('https://www.google.com');
    expect(imgSrc).toContain('https://enarmapi.godieboy.com');
    expect(imgSrc).toContain('https://*.r2.cloudflarestorage.com');

    const connectSrc = directives.get('connect-src');
    expect(connectSrc).toContain("'self'");
    expect(connectSrc).toContain('https://enarmapi.godieboy.com');
    expect(connectSrc).toContain('https://accounts.google.com');
    expect(connectSrc).toContain('https://*.google-analytics.com');
    expect(connectSrc).toContain('https://analytics.google.com');
    expect(connectSrc).toContain('https://*.analytics.google.com');
    expect(connectSrc).toContain('https://*.googletagmanager.com');
    expect(connectSrc).toContain('https://*.g.doubleclick.net');
    expect(connectSrc).toContain('https://www.google.com');
    expect(connectSrc).toContain('https://connect.facebook.net');
    expect(connectSrc).toContain('https://*.posthog.com');

    const frameSrc = directives.get('frame-src');
    expect(frameSrc).toContain('https://accounts.google.com');
    expect(frameSrc).toContain('https://*.googletagmanager.com');
    expect(frameSrc).toContain('https://www.facebook.com');
  });

  it('removes inline scripts and styles from index.html and keeps strict-origin referrer meta', () => {
    expect(indexHtml).toContain('<meta name="referrer" content="strict-origin">');
    expect(indexHtml).toContain('<script src="/theme-init.js"></script>');
    expect(indexHtml).not.toMatch(/<style[\s>]/i);

    const scriptTags = [...indexHtml.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
    expect(scriptTags.length).toBeGreaterThanOrEqual(2);
    for (const [, attrs, body] of scriptTags) {
      expect(attrs).toMatch(/\bsrc\s*=\s*["'][^"']+["']/i);
      expect(body.trim()).toBe('');
    }
  });

  it('initializes document theme cleanly from public/theme-init.js', () => {
    const runThemeInit = ({ savedTheme = null, throwsOnStorage = false, prefersDark = false }) => {
      let appliedTheme = null;
      const sandbox = {
        localStorage: {
          getItem: () => {
            if (throwsOnStorage) throw new Error('Storage blocked');
            return savedTheme;
          },
        },
        window: {
          matchMedia: () => ({ matches: prefersDark }),
        },
        document: {
          documentElement: {
            setAttribute: (name, value) => {
              if (name === 'theme') appliedTheme = value;
            },
          },
        },
      };
      vm.runInNewContext(themeInitJs, sandbox);
      return appliedTheme;
    };

    expect(runThemeInit({ savedTheme: 'dark', prefersDark: false })).toBe('dark');
    expect(runThemeInit({ savedTheme: 'light', prefersDark: true })).toBe('light');
    expect(runThemeInit({ savedTheme: null, prefersDark: true })).toBe('dark');
    expect(runThemeInit({ savedTheme: null, prefersDark: false })).toBe('light');
    expect(runThemeInit({ throwsOnStorage: true, prefersDark: true })).toBe('dark');
  });
});
