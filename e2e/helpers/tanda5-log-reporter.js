import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const STANDARD_ERROR_CLASSES = new Set([
  'Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError',
  'EvalError', 'AggregateError', 'AssertionError', 'TimeoutError', 'TestError', 'DOMException',
]);
const ERROR_CODES = new Set([
  'timeout', 'assertion', 'http_400', 'http_403', 'http_404', 'http_409', 'http_422', 'http_429',
  'http_500', 'network', 'cleanup_incomplete', 'guard_blocked', 'unknown',
]);
const MAX_TITLE_LENGTH = 240;

function titleOf(test) {
  return String(test?.title || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH);
}

function errorClassOf(error) {
  const lines = [
    String(error?.stack || '').split(/\r?\n/, 1)[0].trim(),
    String(error?.message || '').split(/\r?\n/, 1)[0].trim(),
  ];
  for (const line of lines) {
    const match = line.match(/^([A-Za-z_$][\w.$]*)\s*:/);
    if (match) {
      const candidate = match[1].split('.').pop();
      if (STANDARD_ERROR_CLASSES.has(candidate)) return candidate;
    }
  }
  return 'Error';
}

function errorCodeOf(error, result) {
  if (result?.status === 'timedOut') return 'timeout';
  const text = `${error?.message || ''}\n${error?.value || ''}\n${error?.stack || ''}`;
  if (/Limpieza Tanda 5 incompleta|Marcador no coincide|verificaci[oó]n previa HTTP|sigue existiendo tras DELETE|DELETE HTTP/i.test(text)) {
    return 'cleanup_incomplete';
  }
  if (/Mutaci[oó]n bloqueada|Mutaciones bloqueadas|marcador no verificado|alta no prevista|origen no previsto/i.test(text)) {
    return 'guard_blocked';
  }
  const httpMatch = text.match(/\bHTTP\s+(\d{3})\b/i);
  if (httpMatch && ERROR_CODES.has(`http_${httpMatch[1]}`)) return `http_${httpMatch[1]}`;
  if (/timeout|timed out|tiempo de espera/i.test(text)) return 'timeout';
  if (/expect\(|AssertionError|toBe|toEqual/i.test(text)) return 'assertion';
  if (/Fetch\s+(GET|POST|PUT|PATCH|DELETE)\s+fall[oó]|network|ECONN|AbortError/i.test(text)) return 'network';
  return 'unknown';
}

function statusOf(result) {
  const allowed = new Set(['passed', 'failed', 'timedOut', 'skipped', 'interrupted']);
  return allowed.has(result?.status) ? result.status : 'unknown';
}

export default class Tanda5LogReporter {
  constructor(options = {}) {
    this.runRoot = options.runRoot
      ? path.resolve(options.runRoot)
      : fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-tanda5-run-'));
    const stat = fs.lstatSync(this.runRoot);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('runRoot debe ser un directorio privado');
    fs.chmodSync(this.runRoot, 0o700);
    this.outputFile = path.join(this.runRoot, 'tanda5.log');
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
    this.writeLine(`Tanda 5 results: ${this.runRoot}`);
    this.writeLine(`Running ${tests.length} tests`);
  }

  onTestEnd(test, result) {
    const duration = Number.isFinite(result?.duration) ? Math.max(0, Math.round(result.duration)) : 0;
    this.writeLine(`${statusOf(result)} ${titleOf(test)} (${duration}ms)`);
    for (const error of result?.errors || []) {
      this.writeLine(`  error=${errorClassOf(error)} code=${errorCodeOf(error, result)}`);
    }
  }

  onError(error) {
    this.writeLine(`error=${errorClassOf(error)} code=${errorCodeOf(error, null)}`);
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
