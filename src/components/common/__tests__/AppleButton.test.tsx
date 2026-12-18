// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { AppleButton } from '../AppleButton';

describe('AppleButton press motion', () => {
  it('carries the shared motion class and variant hook', () => {
    render(<AppleButton variant="secondary">រក្សាទុក</AppleButton>);
    const btn = screen.getByRole('button', { name: 'រក្សាទុក' });
    expect(btn.className).toContain('ui-btn');
    expect(btn.getAttribute('data-variant')).toBe('secondary');
  });

  it('keeps motion tokens, press rule and reduced-motion guard in the shared CSS', () => {
    const css = readFileSync('src/index.css', 'utf-8');
    expect(css).toContain('--press-scale');
    expect(css).toMatch(/\.ui-btn:active:not\(:disabled\)/);
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
  });
});
