import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Carga E2E_* desde ~/.config/enarm-e2e.env en runtime. Nunca imprime valores.
let loaded = false;

export function loadE2EEnv() {
  if (loaded) return;
  loaded = true;
  const envPath = process.env.E2E_ENV_FILE || path.join(os.homedir(), '.config', 'enarm-e2e.env');
  let raw;
  try {
    raw = fs.readFileSync(envPath, 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let value = m[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}

export function requireE2EEnv(name) {
  loadE2EEnv();
  const value = process.env[name];
  if (!value) throw new Error(`Falta variable E2E requerida: ${name}`);
  return value;
}
