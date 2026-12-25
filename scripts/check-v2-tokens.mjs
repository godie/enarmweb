#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const ERROR_CONTAINER_WHITELIST = new Set([
  'src/v2/pages/V2ErrorReview.jsx',
]);

const SCANNED_EXTENSIONS = new Set(['.js', '.jsx', '.css']);

const RULES = [
  {
    id: 'no-v2-btn-primary',
    pattern: /\bv2-btn-primary\b/,
    extensions: new Set(['.js', '.jsx', '.css']),
    message: 'Do not use deprecated .v2-btn-primary; use <V2Button variant="filled"> (.v2-btn-filled).',
  },
  {
    id: 'no-v2-btn-danger',
    pattern: /\bv2-btn-danger\b/,
    extensions: new Set(['.js', '.jsx', '.css']),
    message: 'Do not use deprecated .v2-btn-danger; use <V2Button variant="destructive-filled"> (.v2-btn-destructive-filled).',
  },
  {
    id: 'no-hardcoded-medal-hex',
    pattern: /#(?:ffd700|c0c0c0|cd7f32)\b/i,
    extensions: new Set(['.js', '.jsx', '.css']),
    message: 'Do not hardcode medal hex colors (#ffd700, #c0c0c0, #cd7f32); use <V2MedalBadge> and --v2-medal-* tokens.',
  },
  {
    id: 'no-adhoc-error-container-alert',
    pattern: /\bv2-bg-error-container\b/,
    extensions: new Set(['.js', '.jsx']),
    shouldSkip: (relPath, line) =>
      ERROR_CONTAINER_WHITELIST.has(relPath) || /\bv2-icon-box\b/.test(line),
    message: 'Do not render ad-hoc v2-bg-error-container alert divs; use <V2AlertBanner>.',
  },
];

export const checkContent = (relPath, content) => {
  const normalizedPath = relPath.split(path.sep).join('/');
  const ext = path.extname(normalizedPath);
  if (!SCANNED_EXTENSIONS.has(ext)) return [];

  const violations = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((line, index) => {
    for (const rule of RULES) {
      if (!rule.extensions.has(ext)) continue;
      if (!rule.pattern.test(line)) continue;
      if (rule.shouldSkip && rule.shouldSkip(normalizedPath, line)) continue;

      violations.push({
        rule: rule.id,
        file: normalizedPath,
        line: index + 1,
        message: rule.message,
      });
    }
  });

  return violations;
};

const walkFiles = (dir) => {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (SCANNED_EXTENSIONS.has(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results;
};

export const checkV2Tokens = (rootDir = ROOT) => {
  const v2Dir = path.join(rootDir, 'src', 'v2');
  const files = walkFiles(v2Dir);
  const violations = [];

  for (const fullPath of files) {
    const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
    const content = fs.readFileSync(fullPath, 'utf8');
    violations.push(...checkContent(relPath, content));
  }

  return violations;
};

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const violations = checkV2Tokens(ROOT);
  if (violations.length > 0) {
    console.error(`V2 UI token guardrail failed with ${violations.length} violation(s):`);
    for (const v of violations) {
      console.error(`  ${v.file}:${v.line} [${v.rule}] ${v.message}`);
    }
    process.exit(1);
  }
  console.log('V2 UI token guardrail passed (0 violations).');
}
