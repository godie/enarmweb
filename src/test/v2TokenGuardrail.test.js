import { describe, it, expect } from 'vitest';
import { checkContent, checkV2Tokens } from '../../scripts/check-v2-tokens.mjs';

describe('V2 UI token guardrail', () => {
  it('passes with zero violations on the current src/v2/ codebase', () => {
    expect(checkV2Tokens()).toEqual([]);
  });

  it('flags deprecated .v2-btn-primary and .v2-btn-danger in JSX and CSS', () => {
    const jsxViolations = checkContent(
      'src/v2/pages/Example.jsx',
      '<button className="v2-btn-primary">Save</button>\n<button className="v2-btn-danger">Delete</button>'
    );
    expect(jsxViolations.map((v) => v.rule)).toEqual(['no-v2-btn-primary', 'no-v2-btn-danger']);

    const cssViolations = checkContent(
      'src/v2/styles/v2-theme.css',
      '.v2-btn-primary { color: red; }\n.v2-btn-danger { color: red; }'
    );
    expect(cssViolations.map((v) => v.rule)).toEqual(['no-v2-btn-primary', 'no-v2-btn-danger']);
  });

  it('flags hardcoded medal hex codes case-insensitively', () => {
    const violations = checkContent(
      'src/v2/pages/Leaderboard.jsx',
      "const gold = '#FFD700';\nconst silver = '#c0c0c0';\nconst bronze = '#Cd7F32';"
    );
    expect(violations).toHaveLength(3);
    expect(violations.every((v) => v.rule === 'no-hardcoded-medal-hex')).toBe(true);
  });

  it('flags non-whitelisted v2-bg-error-container alert divs but allows V2ErrorReview.jsx and v2-icon-box', () => {
    const adHoc = checkContent(
      'src/v2/pages/SomePage.jsx',
      '<div className="v2-card v2-bg-error-container" role="alert">{error}</div>'
    );
    expect(adHoc).toHaveLength(1);
    expect(adHoc[0].rule).toBe('no-adhoc-error-container-alert');

    const errorReviewException = checkContent(
      'src/v2/pages/V2ErrorReview.jsx',
      '<div className={`v2-card-tonal ${isCorrect ? "v2-bg-primary-container" : "v2-bg-error-container"}`} />'
    );
    expect(errorReviewException).toEqual([]);

    const iconBoxException = checkContent(
      'src/v2/pages/V2AdminRevisionClinica.jsx',
      '<div className="v2-icon-box v2-icon-box-md v2-bg-error-container">'
    );
    expect(iconBoxException).toEqual([]);
  });
});
