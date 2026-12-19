// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { AppleCard } from '../AppleCard';

describe('AppleCard collapsible', () => {
  afterEach(() => cleanup());

  it('starts closed and toggles on header click', () => {
    render(
      <AppleCard title="ក" collapsible>
        <p>ខ្លឹមសារ</p>
      </AppleCard>,
    );
    const header = screen.getByRole('button', { name: /ក/ });
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('ខ្លឹមសារ').parentElement!.hidden).toBe(true);
    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('ខ្លឹមសារ').parentElement!.hidden).toBe(false);
  });

  it('is closed again after a remount (state is not remembered)', () => {
    const { unmount } = render(
      <AppleCard title="ក" collapsible>
        <p>x</p>
      </AppleCard>,
    );
    fireEvent.click(screen.getByRole('button', { name: /ក/ }));
    unmount();
    render(
      <AppleCard title="ក" collapsible>
        <p>x</p>
      </AppleCard>,
    );
    expect(screen.getByRole('button', { name: /ក/ }).getAttribute('aria-expanded')).toBe('false');
  });

  it('cards without collapsible stay always open', () => {
    render(
      <AppleCard title="ក">
        <p>x</p>
      </AppleCard>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('x').parentElement!.hidden).toBe(false);
  });
});
