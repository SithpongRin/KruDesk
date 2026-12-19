// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { AppleCard } from '../AppleCard';

function stubStorage() {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  });
}

describe('AppleCard collapsible', () => {
  beforeEach(() => stubStorage());
  afterEach(() => cleanup());

  it('is closed by default and toggles on header click', () => {
    render(
      <AppleCard title="ក" collapseKey="t1">
        <p>ខ្លឹមសារ</p>
      </AppleCard>,
    );
    const header = screen.getByRole('button', { name: /ក/ });
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('ខ្លឹមសារ').parentElement!.hidden).toBe(true);
    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('ខ្លឹមសារ').parentElement!.hidden).toBe(false);
    expect(localStorage.getItem('krudesk.card.t1')).toBe('1');
  });

  it('defaultOpen opens it, and a stored state wins after reload', () => {
    const { unmount } = render(
      <AppleCard title="ក" collapseKey="t2" defaultOpen>
        <p>x</p>
      </AppleCard>,
    );
    fireEvent.click(screen.getByRole('button', { name: /ក/ }));
    unmount();
    render(
      <AppleCard title="ក" collapseKey="t2" defaultOpen>
        <p>x</p>
      </AppleCard>,
    );
    expect(screen.getByRole('button', { name: /ក/ }).getAttribute('aria-expanded')).toBe('false');
  });

  it('cards without collapseKey stay always open', () => {
    render(
      <AppleCard title="ក">
        <p>x</p>
      </AppleCard>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('x').parentElement!.hidden).toBe(false);
  });
});
