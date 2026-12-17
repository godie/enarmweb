import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SECRET_KEYS = ['E2E_PLAYER_EMAIL', 'E2E_PLAYER_PASSWORD', 'E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD'];
const STANDARD_ERROR_CLASSES = new Set([
  'Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError',
  'EvalError', 'AggregateError', 'AssertionError', 'TimeoutError', 'TestError', 'DOMException',
]);
const MAX_TITLE_LENGTH = 240;
const MAX_MESSAGE_LENGTH = 500;
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*\b/g;
const GENERATED_PASSWORD_PATTERN = /\bE2E-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-Aa1!(?![A-Za-z0-9])/gi;
const KEY_VALUE_SECRET_PATTERN = /\b(password_confirmation|password|passwd|pwd|access_token|id_token|token|authorization|secret|api[_-]?key)\b(\s*[:=]\s*|\s+)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi;

function stripControl(text) {
  return String(text ?? '')
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, ' ');
}

function redactText(input) {
  let out = stripControl(input);
  for (const key of SECRET_KEYS) {
    const value = process.env[key];
    if (value) out = out.split(value).join('[REDACTED]');
  }
  return out
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(JWT_PATTERN, '[REDACTED_TOKEN]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(KEY_VALUE_SECRET_PATTERN, '$1$2[REDACTED]')
    .replace(GENERATED_PASSWORD_PATTERN, '[REDACTED_PASSWORD]');
}

function sanitizeText(input, limit) {
  const clean = redactText(input).replace(/\s+/g, ' ').trim();
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean;
}

function errorClassOf(error) {
  const firstLines = [
    String(error?.stack || '').split(/\r?\n/, 1)[0].trim(),
    String(error?.message || '').split(/\r?\n/, 1)[0].trim(),
  ];
  for (const line of firstLines) {
    const match = line.match(/^([A-Za-z_$][\w.$]*)\s*:/);
    if (match) {
      const candidate = match[1].split('.').pop();
      if (STANDARD_ERROR_CLASSES.has(candidate)) return candidate;
    }
  }
  return 'Error';
}

function formatError(error) {
  const cls = errorClassOf(error);
  const raw = error?.message || error?.value || (error?.stack ? String(error.stack).split(/\r?\n/, 1)[0] : '');
  let message = sanitizeText(raw, MAX_MESSAGE_LENGTH);
  const prefix = new RegExp(`^${cls}:\\s*`, 'i');
  message = message.replace(prefix, '');
  return message ? `${cls}: ${message}` : cls;
}

function statusOf(result) {
  const allowed = new Set(['passed', 'failed', 'timedOut', 'skipped', 'interrupted']);
  return allowed.has(result?.status) ? result.status : 'unknown';
}

export default class Tanda5LogReporter {
  constructor(options = {}) {
    this.resultsDir = options.outputDir
      ? path.resolve(options.outputDir)
      : fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-tanda5-results-'));
    fs.mkdirSync(this.resultsDir, { recursive: true, mode: 0o700 });
    this.outputFile = path.join(this.resultsDir, options.fileName || 'tanda5.log');
    this.fd = fs.openSync(this.outputFile, 'wx', 0o600);
    fs.fchmodSync(this.fd, 0o600);
  }

  printsToStdio() {
    return true;
  }

  writeLine(line) {
    const text = `${line}\n`;
    fs.writeSync(this.fd, text, null, 'utf8');
    process.stdout.write(text);
  }

  onBegin(_config, suite) {
    const tests = typeof suite?.allTests === 'function' ? suite.allTests() : [];
    this.writeLine(`Tanda 5 results: ${this.resultsDir}`);
    this.writeLine(`Running ${tests.length} tests`);
  }

  onTestEnd(test, result) {
    const title = sanitizeText(test?.title, MAX_TITLE_LENGTH);
    const duration = Number.isFinite(result?.duration) ? Math.max(0, Math.round(result.duration)) : 0;
    this.writeLine(`${statusOf(result)} ${title} (${duration}ms)`);
    for (const error of result?.errors || []) {
      this.writeLine(`  ${formatError(error)}`);
    }
  }

  onError(error) {
    this.writeLine(`error ${formatError(error)}`);
  }

  onEnd(result) {
    const status = ['passed', 'failed', 'interrupted', 'timedOut'].includes(result?.status) ? result.status : 'unknown';
    this.writeLine(`Finished: ${status}`);
    this.close();
  }

  close() {
    if (this.fd !== null) {
      fs.closeSync(this.fd);
      this.fd = null;
    }
  }
}
