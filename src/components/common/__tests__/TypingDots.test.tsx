// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TypingDots } from '../TypingDots';

describe('TypingDots (AI assistant loading indicator)', () => {
  it('renders three animated dots with an accessible status label', () => {
    const { container } = render(<TypingDots />);

    const dots = container.querySelectorAll('.motion-typing-dot');
    expect(dots).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'កំពុងវាយ...');
  });
});
