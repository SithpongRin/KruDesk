// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { HeaderOverflowMenu, InfoHint, PageHeader } from '../PageHeader';

describe('PageHeader, HeaderOverflowMenu, InfoHint', () => {
  afterEach(() => {
    cleanup();
  });

  it('toggles InfoHint popover on click and closes on Escape', () => {
    render(<InfoHint text="ព័ត៌មានជំនួយសាកល្បង" />);
    const btn = screen.getByRole('button', { name: 'ព័ត៌មានជំនួយ' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.click(btn);
    expect(screen.getByRole('tooltip').textContent).toBe('ព័ត៌មានជំនួយសាកល្បង');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('opens HeaderOverflowMenu, invokes item callback, and closes menu', () => {
    const onSelect = vi.fn();
    render(
      <HeaderOverflowMenu
        items={[
          { id: 'excel', label: 'នាំចេញ Excel', onSelect },
          { id: 'disabled', label: 'បិទ', onSelect, disabled: true },
        ]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'ច្រើនទៀត' }));
    const item = screen.getByRole('menuitem', { name: 'នាំចេញ Excel' });
    fireEvent.click(item);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('renders PageHeader title, badges, subtitle, hint, and actions', () => {
    render(
      <PageHeader
        title="តេស្ត"
        badges={<span>ថ្នាក់ ៧ក</span>}
        subtitle="រង"
        hint="ជំនួយ"
        actions={<button type="button">រក្សាទុក</button>}
      />
    );
    expect(screen.getByText('តេស្ត')).toBeTruthy();
    expect(screen.getByText('ថ្នាក់ ៧ក')).toBeTruthy();
    expect(screen.getByText('រង')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'រក្សាទុក' })).toBeTruthy();
  });
});
