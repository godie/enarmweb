import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it, expect } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');
const e2eRoot = path.join(repoRoot, 'e2e');

const MEDIA_KEYS = ['video', 'screenshot', 'trace'];
const ALLOWED_MEDIA_VALUES = {
  video: new Set(['off', 'retain-on-failure']),
  trace: new Set(['off', 'retain-on-failure']),
  screenshot: new Set(['off', 'only-on-failure']),
};
const AUTH_SPEC_PATTERN = /(?:^|\/)(?:setup\/auth\.setup\.js|specs\/E2E-access-(?:login|signup|password|logout)\.spec\.js)$/;
const CREDENTIAL_FILL_PATTERN = /\.(?:fill|type|pressSequentially)\s*\(/;
const CREDENTIAL_FIELD_PATTERN = /(?:#password|#email|type=["']?password|contraseña|correo o usuario|password)/i;

const toPosix = (value) => value.split(path.sep).join('/');

const listJsFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return listJsFiles(full);
  return /\.(?:js|jsx|mjs)$/.test(entry.name) ? [full] : [];
});

const findCredentialTypingFiles = (root = e2eRoot) => listJsFiles(root)
  .map((file) => ({ file, rel: toPosix(path.relative(root, file)) }))
  .filter(({ file, rel }) => {
    if (/^playwright(?:\.[^.]+)?\.config\.js$/.test(rel)) return false;
    if (AUTH_SPEC_PATTERN.test(rel)) return true;
    return fs.readFileSync(file, 'utf8').split('\n').some((line) => (
      CREDENTIAL_FILL_PATTERN.test(line) && CREDENTIAL_FIELD_PATTERN.test(line)
    ));
  })
  .map(({ rel }) => rel)
  .sort();

const matchesPattern = (pattern, relPath) => {
  if (!pattern) return false;
  if (Array.isArray(pattern)) return pattern.some((item) => matchesPattern(item, relPath));
  if (pattern instanceof RegExp) {
    pattern.lastIndex = 0;
    return pattern.test(relPath);
  }
  return typeof pattern === 'string' && pattern === relPath;
};

const projectIncludesFile = (config, project, relPath) => {
  const testDir = path.resolve(e2eRoot, project.testDir ?? config.testDir ?? '.');
  const candidate = toPosix(path.relative(testDir, path.resolve(e2eRoot, relPath)));
  if (!candidate || candidate.startsWith('..')) return false;
  const testMatch = project.testMatch ?? config.testMatch;
  if (testMatch != null && !matchesPattern(testMatch, candidate)) return false;
  const testIgnore = project.testIgnore ?? config.testIgnore;
  if (testIgnore != null && matchesPattern(testIgnore, candidate)) return false;
  return true;
};

const getProjects = (config) => (
  Array.isArray(config.projects) && config.projects.length > 0
    ? config.projects
    : [{ name: 'default', use: {} }]
);

const getEffectiveMedia = (config, project) => Object.fromEntries(MEDIA_KEYS.map((key) => [
  key,
  project.use?.[key] ?? config.use?.[key] ?? 'off',
]));

const findMediaPolicyViolations = (config, credentialSpecs) => {
  const violations = [];
  for (const project of getProjects(config)) {
    const media = getEffectiveMedia(config, project);
    const credentialSpecsInProject = credentialSpecs.filter((relPath) => (
      projectIncludesFile(config, project, relPath)
    ));
    for (const key of MEDIA_KEYS) {
      const value = media[key];
      if (!ALLOWED_MEDIA_VALUES[key].has(value)) {
        violations.push(`${project.name}: ${key}=${String(value)} no está permitido`);
      }
      if (credentialSpecsInProject.length > 0 && value !== 'off') {
        violations.push(
          `${project.name}: ${key}=${String(value)} con specs que escriben credenciales (${credentialSpecsInProject.join(', ')})`
        );
      }
    }
  }
  return violations;
};

const loadPlaywrightConfig = async (relPath) => {
  const previousEnvFile = process.env.E2E_ENV_FILE;
  process.env.E2E_ENV_FILE = path.join(
    os.tmpdir(),
    `enarmweb-e2e-guard-${process.pid}-${Date.now()}.missing.env`
  );
  try {
    const url = `${pathToFileURL(path.join(e2eRoot, relPath)).href}?guard=${Date.now()}`;
    const module = await import(/* @vite-ignore */ url);
    return module.default;
  } finally {
    if (previousEnvFile === undefined) delete process.env.E2E_ENV_FILE;
    else process.env.E2E_ENV_FILE = previousEnvFile;
  }
};

describe('E2E Playwright media privacy guard', () => {
  const credentialSpecs = findCredentialTypingFiles();

  it('detects specs and setup files that type passwords or login fields', () => {
    expect(credentialSpecs).toEqual(expect.arrayContaining([
      'setup/auth.setup.js',
      'specs/E2E-access-login.spec.js',
      'specs/E2E-access-signup.spec.js',
      'specs/E2E-access-password.spec.js',
    ]));
  });

  it('fails when a project records trace/video for credential-typing specs', () => {
    const syntheticConfig = {
      testMatch: /E2E-.*\.spec\.js$/,
      use: { video: 'off', screenshot: 'off', trace: 'off' },
      projects: [
        {
          name: 'synthetic-auth',
          testMatch: /E2E-access-login\.spec\.js$/,
          use: { trace: 'retain-on-failure', video: 'on' },
        },
      ],
    };
    const violations = findMediaPolicyViolations(syntheticConfig, credentialSpecs).join('\n');
    expect(violations).toMatch(/synthetic-auth: trace=retain-on-failure con specs que escriben credenciales/);
    expect(violations).toMatch(/synthetic-auth: video=on con specs que escriben credenciales/);
  });

  it('allows retain-on-failure only on projects that exclude credential-typing specs', () => {
    const syntheticConfig = {
      testMatch: /E2E-.*\.spec\.js$/,
      use: { video: 'off', screenshot: 'off', trace: 'off' },
      projects: [
        {
          name: 'synthetic-admin',
          testIgnore: /E2E-access-/,
          use: { trace: 'retain-on-failure', video: 'retain-on-failure', screenshot: 'only-on-failure' },
        },
      ],
    };
    expect(findMediaPolicyViolations(syntheticConfig, credentialSpecs)).toEqual([]);
  });

  for (const configFile of ['playwright.config.js', 'playwright.csp.config.js']) {
    it(`${configFile} defaults media to off and never records credential specs`, async () => {
      const config = await loadPlaywrightConfig(configFile);
      expect(config.use?.video).toBe('off');
      expect(config.use?.screenshot).toBe('off');
      expect(config.use?.trace).toBe('off');
      expect(findMediaPolicyViolations(config, credentialSpecs)).toEqual([]);
    });
  }

  it('playwright.tanda5.config.js keeps video, screenshot and trace off', () => {
    const source = fs.readFileSync(path.join(e2eRoot, 'playwright.tanda5.config.js'), 'utf8');
    const assignments = [...source.matchAll(/\b(video|screenshot|trace)\s*:\s*['"]([^'"]+)['"]/g)]
      .map(([, key, value]) => [key, value]);
    expect(assignments.length).toBeGreaterThanOrEqual(3);
    for (const [key, value] of assignments) {
      expect(value, `tanda5 ${key}`).toBe('off');
    }
  });
});
