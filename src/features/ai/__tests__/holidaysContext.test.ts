import { describe, expect, it } from 'vitest';
import { buildHolidaysContext, khmerWeekday } from '../holidaysContext';
import { resolveActions } from '../aiActions';

describe('holidaysContext', () => {
  it('names the weekday in Khmer', () => {
    expect(khmerWeekday('2026-12-21')).toBe('ចន្ទ');
    expect(khmerWeekday('bad')).toBe('');
  });

  it('tells the AI today and lists recorded holidays', () => {
    const text = buildHolidaysContext([{ id: 1, date: '2026-12-21', label: 'ថ្ងៃឈប់សម្រាក' }], '2026-12-18');
    expect(text).toContain('Today is 2026-12-18');
    expect(text).toContain('2026-12-21');
    expect(text).toContain('ថ្ងៃឈប់សម្រាក');
    expect(text).toContain('not school days');
  });

  it('says none when no holidays are recorded', () => {
    expect(buildHolidaysContext([], '2026-12-18')).toContain('none');
  });
});

describe('resolveActions holiday', () => {
  const opts = { selectedClassId: null, selectedMonth: '2026-12', today: '2026-12-18' };
  it('turns a holiday item into a proposal without needing a class', () => {
    const r = resolveActions([{ type: 'holiday', date: '2026-12-21', label: 'ឈប់' }], { classes: [], students: [] }, opts);
    expect(r.actions).toEqual([{ kind: 'holiday', date: '2026-12-21', label: 'ឈប់' }]);
  });
  it('asks for the date when it is invalid', () => {
    const r = resolveActions([{ type: 'holiday', date: '2026-13-40' }], { classes: [], students: [] }, opts);
    expect(r.actions).toHaveLength(0);
    expect(r.clarifications).toHaveLength(1);
  });
});
