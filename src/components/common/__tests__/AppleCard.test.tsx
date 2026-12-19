// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AppleCard } from '../AppleCard';

describe('AppleCard', () => {
  afterEach(() => cleanup());

  it('always shows title, subtitle and content, with no open/close button', () => {
    render(
      <AppleCard title="ក" subtitle="ខ">
        <p>ខ្លឹមសារ</p>
      </AppleCard>,
    );
    expect(screen.getByText('ក')).toBeTruthy();
    expect(screen.getByText('ខ')).toBeTruthy();
    expect(screen.getByText('ខ្លឹមសារ')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.querySelector('[aria-expanded]')).toBeNull();
    expect(screen.getByText('ខ្លឹមសារ').parentElement!.hidden).toBe(false);
  });

  it('renders the header action', () => {
    render(
      <AppleCard title="ក" headerAction={<button type="button">ធ្វើ</button>}>
        <p>x</p>
      </AppleCard>,
    );
    expect(screen.getByRole('button', { name: 'ធ្វើ' })).toBeTruthy();
  });
});
