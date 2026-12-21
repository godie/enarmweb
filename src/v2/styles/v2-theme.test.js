import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const css = fs.readFileSync(path.resolve(process.cwd(), 'src/v2/styles/v2-theme.css'), 'utf8');

describe('v2-theme selectable button contrast', () => {
  it('keeps the selected state background and text when hovered', () => {
    const hoverRule = css.match(/\.v2-btn-selectable:hover:not\(:disabled\)[^{]*\{[^}]*\}/)?.[0] || '';
    expect(hoverRule).toContain(':not(.v2-selected)');

    const selectedHoverRule =
      css.match(/\.v2-btn-selectable\.v2-selected:hover:not\(:disabled\)\s*\{[^}]*\}/)?.[0] || '';
    expect(selectedHoverRule).toContain('background-color: var(--md-sys-color-primary);');
    expect(selectedHoverRule).toContain('color: var(--md-sys-color-on-primary);');
    expect(selectedHoverRule).toContain('border-color: var(--md-sys-color-primary);');
  });
});
