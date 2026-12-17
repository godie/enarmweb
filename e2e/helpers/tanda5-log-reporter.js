import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ListReporter = require('playwright/lib/reporters/list').default;

const SECRET_KEYS = ['E2E_PLAYER_EMAIL', 'E2E_PLAYER_PASSWORD', 'E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD'];

function redact(text) {
  let out = String(text ?? '');
  for (const key of SECRET_KEYS) {
    const value = process.env[key];
    if (value) out = out.split(value).join('[REDACTED]');
  }
  return out
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/("password"\s*:\s*)"[^"]*"/gi, '$1"[REDACTED]"');
}

const plainColors = new Proxy({ enabled: false }, {
  get: (_target, prop) => (prop === 'enabled' ? false : (text) => String(text)),
});

export default class Tanda5ListFileReporter extends ListReporter {
  constructor(options = {}) {
    const outputFile = options.outputFile || '/tmp/e2e-tanda5-results/tanda5.log';
    let initialized = false;
    const streamFor = (baseStream) => ({
      write: (chunk) => {
        if (!initialized) {
          fs.mkdirSync(path.dirname(outputFile), { recursive: true });
          fs.writeFileSync(outputFile, '', 'utf8');
          initialized = true;
        }
        const text = redact(chunk);
        fs.appendFileSync(outputFile, text, 'utf8');
        baseStream.write(text);
      },
    });
    super({
      ...options,
      screen: {
        resolveFiles: 'cwd',
        isTTY: false,
        ttyWidth: 0,
        ttyHeight: 0,
        colors: plainColors,
        stdout: streamFor(process.stdout),
        stderr: streamFor(process.stderr),
      },
    });
  }
}
