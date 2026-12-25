#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTIFACT_DIR = path.join(ROOT, '.verification-artifacts');
const SUMMARY_PATH = path.join(ARTIFACT_DIR, 'verify-agent-summary.json');
const VITEST_JSON_PATH = path.join(ARTIFACT_DIR, 'vitest-results.json');

const checks = [];
const record = (name, ok, detail) => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'OK' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`);
};

const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');
const exists = (relPath) => fs.existsSync(path.join(ROOT, relPath));

const runStaticChecks = () => {
  const requiredFiles = [
    'package.json',
    'package-lock.json',
    'AGENTS.md',
    'docs/FUNCTION_MAP.json',
    'docs/security-headers.md',
    'scripts/verify-agent.mjs',
  ];
  const missing = requiredFiles.filter((file) => !exists(file));
  record('archivos base', missing.length === 0, missing.length ? `faltan: ${missing.join(', ')}` : 'ok');

  const agentsLines = read('AGENTS.md').split(/\r?\n/).length;
  record('AGENTS.md <= 60 líneas', agentsLines <= 60, `${agentsLines} líneas`);

  const pkg = JSON.parse(read('package.json'));
  const usesNpm = typeof pkg.packageManager === 'string' && pkg.packageManager.startsWith('npm@');
  record('packageManager npm', usesNpm, pkg.packageManager || 'sin packageManager');
  const readmeUsesNpm = read('README.md').includes('npm install --legacy-peer-deps');
  record('README npm --legacy-peer-deps', readmeUsesNpm, readmeUsesNpm ? 'ok' : 'falta regla npm');

  const map = JSON.parse(read('docs/FUNCTION_MAP.json'));
  const groups = ['entrypoints', 'core', 'shells', 'keyScreens'];
  const entries = groups.flatMap((group) => (Array.isArray(map[group]) ? map[group] : []));
  const invalidEntries = entries.filter((entry) => {
    if (!entry || typeof entry.file !== 'string' || typeof entry.symbol !== 'string') return true;
    if (!exists(entry.file)) return true;
    return !read(entry.file).includes(entry.symbol);
  });
  record(
    'FUNCTION_MAP.json rutas y símbolos',
    entries.length > 0 && invalidEntries.length === 0,
    invalidEntries.length
      ? `inválidos: ${invalidEntries.map((entry) => entry?.file || '(sin file)').join(', ')}`
      : `${entries.length} entradas`
  );

  const features = Array.isArray(map.features) ? map.features : [];
  const invalidFeatures = features.filter((entry) => {
    if (!entry || typeof entry.feature !== 'string' || !entry.feature.trim()) return true;
    if (typeof entry.entrypoint !== 'string' || !entry.entrypoint.trim()) return true;
    if (typeof entry.verification_oracle !== 'string' || !entry.verification_oracle.trim()) return true;
    return !exists(entry.entrypoint) || !exists(entry.verification_oracle);
  });
  record(
    'FUNCTION_MAP.json features (feature/entrypoint/verification_oracle)',
    features.length > 0 && invalidFeatures.length === 0,
    invalidFeatures.length
      ? `inválidos: ${invalidFeatures.map((entry) => entry?.feature || '(sin feature)').join(', ')}`
      : `${features.length} features`
  );

  const gitignore = read('.gitignore');
  const ignoresArtifacts = gitignore.split(/\r?\n/).some((line) => line.trim() === '/.verification-artifacts/');
  record('.verification-artifacts ignorado', ignoresArtifacts, ignoresArtifacts ? 'ok' : 'falta en .gitignore');
};

const testEnv = () => {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(E2E_|VITE_|POSTHOG_|STRIPE_|AWS_|SSH_|DATABASE_|RAILS_|SECRET|TOKEN)/i.test(key)) {
      delete env[key];
    }
  }
  env.NODE_ENV = 'test';
  env.CI = '1';
  return env;
};

const runVitest = () => {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  fs.rmSync(VITEST_JSON_PATH, { force: true });
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(
    npmCmd,
    ['test', '--', '--reporter=json', `--outputFile=${path.relative(ROOT, VITEST_JSON_PATH)}`],
    { cwd: ROOT, env: testEnv(), encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }
  );

  let results = null;
  if (exists('.verification-artifacts/vitest-results.json')) {
    try {
      results = JSON.parse(read('.verification-artifacts/vitest-results.json'));
    } catch {
      results = null;
    }
  }

  const vitest = {
    exitCode: result.status,
    files: Array.isArray(results?.testResults) ? results.testResults.length : (results?.numTotalTestSuites ?? null),
    total: results?.numTotalTests ?? null,
    passed: results?.numPassedTests ?? null,
    failed: results?.numFailedTests ?? null,
    skipped: results ? (results.numPendingTests ?? 0) + (results.numTodoTests ?? 0) : null,
  };
  record(
    'Vitest',
    result.status === 0 && results && vitest.failed === 0,
    results
      ? `${vitest.files ?? '?'} archivos, ${vitest.passed ?? 0}/${vitest.total ?? 0} passed, ${vitest.failed ?? 0} failed, ${vitest.skipped ?? 0} skipped`
      : `sin reporte JSON (exit ${result.status ?? 'null'})`
  );
  return vitest;
};

runStaticChecks();
const vitest = runVitest();
const allOk = checks.every((check) => check.ok);
const summary = {
  generatedAt: new Date().toISOString(),
  environment: 'test',
  ok: allOk,
  checks,
  vitest,
};
fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
fs.writeFileSync(SUMMARY_PATH, `${JSON.stringify(summary, null, 2)}\n`);
console.log(`Resumen: ${path.relative(ROOT, SUMMARY_PATH)} (${allOk ? 'OK' : 'FALLÓ'})`);
process.exit(allOk ? 0 : 1);
