import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';

const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;
let _capturedConsoleError;
let _capturedConsoleWarn;

// Patterns that indicate test-quality issues (act warnings, prop leaks, controlled inputs)
export const CONSOLE_ERROR_PATTERNS = [
  /not wrapped in act/i,
  /changing an uncontrolled/i,
  /does not recognize the.*prop/i,
  /checked.*onChange/i,
  /value.*onChange/i,
  /validateDOMNesting/i,
  /Received `.+?` for a non-boolean attribute/i,
  /Invalid DOM property/i,
  /Each child in a list should have a unique.*key/i,
  /`value` prop on `%s` should not be null/i,
];
const CONSOLE_WARN_PATTERNS = [
  /not wrapped in act/i,
  /changing an uncontrolled/i,
  /does not recognize the.*prop/i,
  /Received `.+?` for a non-boolean attribute/i,
  /Invalid DOM property/i,
  /Each child in a list should have a unique.*key/i,
];

export function hasBadConsoleCall(calls, patterns) {
  return calls.some(args =>
    args.some(arg =>
      typeof arg === 'string' && patterns.some(p => p.test(arg))
    )
  );
}

function formatCalls(calls) {
  return calls.map(c => c.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')).join('\n');
}

export function assertCleanConsole(calls, patterns, label = 'console.error') {
  if (!hasBadConsoleCall(calls, patterns)) return;
  const bad = calls.filter(args =>
    args.some(arg => typeof arg === 'string' && patterns.some(p => p.test(arg)))
  );
  throw new Error(`Unexpected ${label} warning(s) during test:\n${formatCalls(bad)}`);
}

beforeEach(() => {
  globalThis.__SKIP_CONSOLE_CHECKS__ = false;
  _capturedConsoleError = console.error = vi.fn();
  _capturedConsoleWarn = console.warn = vi.fn();
});

afterEach(() => {
  const skipChecks = globalThis.__SKIP_CONSOLE_CHECKS__;
  globalThis.__SKIP_CONSOLE_CHECKS__ = false;
  const errors = _capturedConsoleError.mock.calls;
  const warns = _capturedConsoleWarn.mock.calls;
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;

  if (!skipChecks) {
    assertCleanConsole(errors, CONSOLE_ERROR_PATTERNS, 'console.error');
    assertCleanConsole(warns, CONSOLE_WARN_PATTERNS, 'console.warn');
  }
});
