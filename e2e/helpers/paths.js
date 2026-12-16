import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E2E_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const E2E_AUTH_DIR = path.join(E2E_ROOT, '.auth');

export function authStatePath(role) {
  return path.join(E2E_AUTH_DIR, `${role}.json`);
}
