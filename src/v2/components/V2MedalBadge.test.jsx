import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import V2MedalBadge from './V2MedalBadge';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const themeCss = fs.readFileSync(path.resolve(__dirname, '../styles/v2-theme.css'), 'utf8');

const relativeLuminance = (hex) => {
  const [r, g, b] = hex
    .replace('#', '')
    .match(/.{2}/g)
    .map((channel) => parseInt(channel, 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrastRatio = (hexA, hexB) => {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  return (Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05);
};

const extractToken = (cssBlock, tokenName) => {
  const match = cssBlock.match(new RegExp(`${tokenName}:\\s*(#[0-9a-fA-F]{6})`));
  return match ? match[1] : null;
};

describe('V2MedalBadge', () => {
  it.each([
    [1, 'gold', 'Posición 1 — Medalla de oro'],
    [2, 'silver', 'Posición 2 — Medalla de plata'],
    [3, 'bronze', 'Posición 3 — Medalla de bronce'],
  ])('renders rank %i as %s tier badge with accessible label and rank number', (rank, tier, label) => {
    render(<V2MedalBadge rank={rank} />);

    const badge = screen.getByRole('img', { name: label });
    expect(badge).toHaveClass('v2-medal-badge', `v2-medal-badge--${tier}`, 'v2-medal-badge--md');
    expect(badge).toHaveAttribute('data-medal-tier', tier);
    expect(badge).toHaveTextContent(String(rank));
    expect(badge.querySelector('.material-icons')).toHaveTextContent('emoji_events');
  });

  it('supports decorative icon-only mode without rank text', () => {
    const { container } = render(<V2MedalBadge tier='gold' showRank={false} size='sm' decorative />);

    const badge = container.querySelector('.v2-medal-badge');
    expect(badge).toHaveClass('v2-medal-badge--gold', 'v2-medal-badge--sm');
    expect(badge).toHaveAttribute('aria-hidden', 'true');
    expect(badge).not.toHaveAttribute('role');
    expect(badge.querySelector('.v2-medal-badge-rank')).toBeNull();
  });

  it('defines light and dark medal tokens in v2-theme.css with >= 4.5:1 WCAG AA contrast', () => {
    const lightBlock = themeCss.match(/:root,\s*:root\[theme='light'\]\s*\{([\s\S]*?)\n\}/)?.[1] || '';
    const darkBlock = themeCss.match(/:root\[theme='dark'\]\s*\{([\s\S]*?)\n\}/)?.[1] || '';

    for (const [themeName, block] of [
      ['light', lightBlock],
      ['dark', darkBlock],
    ]) {
      for (const tier of ['gold', 'silver', 'bronze']) {
        const bg = extractToken(block, `--v2-medal-${tier}-bg`);
        const fg = extractToken(block, `--v2-medal-${tier}-fg`);
        expect(bg, `${themeName} ${tier} bg token`).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(fg, `${themeName} ${tier} fg token`).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(
          contrastRatio(bg, fg),
          `${themeName} ${tier} contrast (${fg} on ${bg})`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
