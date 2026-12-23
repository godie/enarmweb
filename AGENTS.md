# Project Instructions

## Package Manager
- Use **npm exclusively** (`npm install --legacy-peer-deps`, `npm ci --legacy-peer-deps`, `npm start`, `npm test`, `npm run lint`, `npm run build`, `npm run test:coverage`). Do not use yarn or pnpm.
- Keep `package.json` and `package-lock.json` in sync; commit lockfile changes.
- Never commit `.env*` real credentials; `VITE_*` values are public build-time config.

## Verification
- Before PRs: `npm run lint`, `npm test`, `npm run build`. E2E: `npm run test:e2e` only when explicitly authorized; production E2E is read-only unless `E2E_ALLOW_PROD_WRITES=1`.
- `npm run verify:agent` runs static checks + Vitest and writes a summary to ignored `.verification-artifacts/` (test environment only).
- `docs/FUNCTION_MAP.json` is the quick map of entrypoints and core modules; keep it accurate when moving key files.
- Architecture rule: `src/commons`, `src/modules`, and `src/services` must not import from `src/v2`.

## Testing Standards
- Runner: Vitest + jsdom + Testing Library (`src/test/setupTests.js`). Tests live beside code as `*.test.js` / `*.test.jsx`.
- The global console interceptor fails on blocked patterns: `act` warnings, uncontrolled/controlled inputs (`checked`/`value` without `onChange`), prop leaks, invalid DOM properties/nesting, missing list `key`s, and null `value`s.
- Fix the root cause; do not silence. Intentional cases: set `globalThis.__SKIP_CONSOLE_CHECKS__ = true` around the action (reset after).
- For loading-state tests use a never-resolving mock promise; after state-changing interactions finish with `await waitFor(() => {})`.
- Error-path console errors are allowed unless they match a blocked pattern.
- Pre-commit hook runs `npx vitest run`; set up with `cp hooks/pre-commit .git/hooks/ && chmod +x .git/hooks/pre-commit`; bypass only exceptionally with `--no-verify`.

## E2E (Playwright)
- Specs: `e2e/specs`; config: `e2e/playwright.config.js`; run `npm run test:e2e`.
- Credentials are loaded at runtime from `~/.config/enarm-e2e.env`; never commit, print, or log them. No traces/video/screenshots with typed credentials.
- Production writes are blocked unless `E2E_ALLOW_PROD_WRITES=1`; Tanda 5 is opt-in only. Test data uses the `E2E` prefix.
