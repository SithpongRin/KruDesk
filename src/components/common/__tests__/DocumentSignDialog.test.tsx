// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { db, clearAllAppData, setSetting } from '../../../db/database';
import { toLocalDateKey } from '../../../lib/khmerDate';
import { formatKhmerLunarLine, getKhmerLunarDate } from '../../../lib/khmerLunar';
import { DocumentSignDialog } from '../DocumentSignDialog';

describe('DocumentSignDialog', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });

  afterEach(() => {
    cleanup();
  });

  it('auto-fills today lunar date on open (ignoring stale documentLunarDate), restores place, and recomputes on Gregorian date change', async () => {
    await setSetting('documentDateHandwritten', true);
    await setSetting('documentPlace', 'ភ្នំពេញ');
    await setSetting('documentLunarDate', 'កាលបរិច្ឆេទចាស់-ហួសសម័យ');

    const today = toLocalDateKey();
    const expectedTodayLunar = formatKhmerLunarLine(getKhmerLunarDate(today));
    const expectedNov24Lunar = formatKhmerLunarLine(getKhmerLunarDate('2026-11-24'));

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

    const dateInput = (await screen.findByLabelText('កាលបរិច្ឆេទសុរិយគតិ')) as HTMLInputElement;
    const lunarInput = screen.getByLabelText('ថ្ងៃខែចន្ទគតិ') as HTMLInputElement;
    const handwrittenCheckbox = screen.getByLabelText(/ទុកថ្ងៃទី និងខែទទេ/) as HTMLInputElement;

    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>('ទីកន្លែង').value).toBe('ភ្នំពេញ');
    });

    expect(dateInput.value).toBe(today);
    expect(dateInput.disabled).toBe(false);
    expect(handwrittenCheckbox.checked).toBe(false);
    expect(lunarInput.value).toBe(expectedTodayLunar);
    expect(lunarInput.value).not.toContain('ចាស់-ហួសសម័យ');

    // Change Gregorian date -> lunar auto-updates
    fireEvent.change(dateInput, { target: { value: '2026-11-24' } });
    expect(lunarInput.value).toBe(expectedNov24Lunar);
    expect(lunarInput.value).toContain('១៥កើត ខែកត្តិក');

    fireEvent.click(screen.getByRole('button', { name: 'បោះពុម្ព' }));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
    expect(onConfirm.mock.calls[0][0]).toMatchObject({
      place: 'ភ្នំពេញ',
      lunarDate: expectedNov24Lunar,
      gregorianDate: '2026-11-24',
    });
  });

  it('preserves manual edits to lunar field across Gregorian date changes until គណនាឡើងវិញ is clicked', async () => {
    const onConfirm = vi.fn();
    render(
      <DocumentSignDialog
        isOpen={true}
        onClose={() => {}}
        title="កំណត់ហត្ថលេខា"
        month="2026-12"
        intent="export"
        onConfirm={onConfirm}
      />
    );

    const dateInput = (await screen.findByLabelText('កាលបរិច្ឆេទសុរិយគតិ')) as HTMLInputElement;
    const lunarInput = screen.getByLabelText('ថ្ងៃខែចន្ទគតិ') as HTMLInputElement;

    fireEvent.change(lunarInput, { target: { value: 'ថ្ងៃពិសេសផ្ទាល់ខ្លួន' } });
    fireEvent.change(dateInput, { target: { value: '2026-12-06' } });
    expect(lunarInput.value).toBe('ថ្ងៃពិសេសផ្ទាល់ខ្លួន');

    fireEvent.click(screen.getByRole('button', { name: 'គណនាឡើងវិញ' }));
    expect(lunarInput.value).toBe('ថ្ងៃអាទិត្យ ១២រោច ខែកត្តិក ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០');
  });

  it('switches to handwritten lunar variant when checkbox is ticked and resets on reopen', async () => {
    const onConfirm = vi.fn();
    const { rerender } = render(
      <DocumentSignDialog
        isOpen={true}
        onClose={() => {}}
        title="កំណត់ហត្ថលេខា"
        month="2026-12"
        intent="export"
        onConfirm={onConfirm}
      />
    );

    const dateInput = (await screen.findByLabelText('កាលបរិច្ឆេទសុរិយគតិ')) as HTMLInputElement;
    const lunarInput = screen.getByLabelText('ថ្ងៃខែចន្ទគតិ') as HTMLInputElement;
    const handwrittenCheckbox = screen.getByLabelText(/ទុកថ្ងៃទី និងខែទទេ/) as HTMLInputElement;

    fireEvent.change(dateInput, { target: { value: '2026-12-06' } });
    fireEvent.click(handwrittenCheckbox);
    expect(handwrittenCheckbox.checked).toBe(true);
    expect(dateInput.disabled).toBe(true);
    expect(lunarInput.value).toBe('ថ្ងៃ.........ខែ..........ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០');

    fireEvent.click(screen.getByRole('button', { name: 'បង្កើតឯកសារ' }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onConfirm.mock.calls[0][0].gregorianDate).toBe('');
    expect(onConfirm.mock.calls[0][0].lunarDate).toBe(
      'ថ្ងៃ.........ខែ..........ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០'
    );

    // Reopen dialog -> resets to unchecked, today's date, and today's full lunar date
    rerender(
      <DocumentSignDialog
        isOpen={false}
        onClose={() => {}}
        title="កំណត់ហត្ថលេខា"
        month="2026-12"
        intent="export"
        onConfirm={onConfirm}
      />
    );
    rerender(
      <DocumentSignDialog
        isOpen={true}
        onClose={() => {}}
        title="កំណត់ហត្ថលេខា"
        month="2026-12"
        intent="export"
        onConfirm={onConfirm}
      />
    );

    const today = toLocalDateKey();
    const reopenedDate = screen.getByLabelText('កាលបរិច្ឆេទសុរិយគតិ') as HTMLInputElement;
    const reopenedLunar = screen.getByLabelText('ថ្ងៃខែចន្ទគតិ') as HTMLInputElement;
    const reopenedCheckbox = screen.getByLabelText(/ទុកថ្ងៃទី និងខែទទេ/) as HTMLInputElement;
    expect(reopenedCheckbox.checked).toBe(false);
    expect(reopenedDate.disabled).toBe(false);
    expect(reopenedDate.value).toBe(today);
    expect(reopenedLunar.value).toBe(formatKhmerLunarLine(getKhmerLunarDate(today)));
  });
});
