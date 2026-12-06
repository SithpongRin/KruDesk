// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { db, clearAllAppData, setSetting } from '../../../db/database';
import { toLocalDateKey } from '../../../lib/khmerDate';
import { DocumentSignDialog } from '../DocumentSignDialog';

describe('DocumentSignDialog', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });

  afterEach(() => {
    cleanup();
  });

  it('prefills today date, enables date field, and defaults handwritten toggle to false even if legacy setting was true', async () => {
    await setSetting('documentDateHandwritten', true);
    await setSetting('documentPlace', 'ភ្នំពេញ');
    await setSetting('documentLunarDate', 'ថ្ងៃចន្ទ...');

    const onConfirm = vi.fn();
    render(
      <DocumentSignDialog
        isOpen={true}
        onClose={() => {}}
        title="កំណត់ហត្ថលេខា"
        month="2026-11"
        intent="print"
        onConfirm={onConfirm}
      />
    );

    const dateInput = await screen.findByLabelText('កាលបរិច្ឆេទសុរិយគតិ') as HTMLInputElement;
    const handwrittenCheckbox = screen.getByLabelText(/ទុកថ្ងៃទី និងខែទទេ/) as HTMLInputElement;

    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>('ទីកន្លែង').value).toBe('ភ្នំពេញ');
    });

    expect(dateInput.value).toBe(toLocalDateKey());
    expect(dateInput.disabled).toBe(false);
    expect(handwrittenCheckbox.checked).toBe(false);

    fireEvent.change(dateInput, { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'បោះពុម្ព' }));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
    expect(onConfirm.mock.calls[0][0]).toMatchObject({
      place: 'ភ្នំពេញ',
      lunarDate: 'ថ្ងៃចន្ទ...',
      gregorianDate: '2026-12-01',
    });
  });

  it('allows opting into handwritten date for one print and resets back to unchecked today date on reopen', async () => {
    const onConfirm = vi.fn();
    const { rerender } = render(
      <DocumentSignDialog
        isOpen={true}
        onClose={() => {}}
        title="កំណត់ហត្ថលេខា"
        month="2026-11"
        intent="export"
        onConfirm={onConfirm}
      />
    );

    const dateInput = screen.getByLabelText('កាលបរិច្ឆេទសុរិយគតិ') as HTMLInputElement;
    const handwrittenCheckbox = screen.getByLabelText(/ទុកថ្ងៃទី និងខែទទេ/) as HTMLInputElement;

    fireEvent.click(handwrittenCheckbox);
    expect(handwrittenCheckbox.checked).toBe(true);
    expect(dateInput.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'បង្កើតឯកសារ' }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm.mock.calls[0][0].gregorianDate).toBe('');

    // Reopen dialog -> resets to unchecked & today's date
    rerender(
      <DocumentSignDialog
        isOpen={false}
        onClose={() => {}}
        title="កំណត់ហត្ថលេខា"
        month="2026-11"
        intent="export"
        onConfirm={onConfirm}
      />
    );
    rerender(
      <DocumentSignDialog
        isOpen={true}
        onClose={() => {}}
        title="កំណត់ហត្ថលេខា"
        month="2026-11"
        intent="export"
        onConfirm={onConfirm}
      />
    );

    const reopenedDate = screen.getByLabelText('កាលបរិច្ឆេទសុរិយគតិ') as HTMLInputElement;
    const reopenedCheckbox = screen.getByLabelText(/ទុកថ្ងៃទី និងខែទទេ/) as HTMLInputElement;
    expect(reopenedCheckbox.checked).toBe(false);
    expect(reopenedDate.disabled).toBe(false);
    expect(reopenedDate.value).toBe(toLocalDateKey());
  });
});
