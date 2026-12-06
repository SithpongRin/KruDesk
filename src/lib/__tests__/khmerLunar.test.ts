import { describe, it, expect } from 'vitest';
import { formatKhmerLunarLine, getKhmerLunarDate } from '../khmerLunar';

describe('khmerLunar (Chhankitek / momentkh algorithm)', () => {
  it('matches official Cambodian festival & reference dates', () => {
    // 2026-11-24 → ១៥កើត ខែកត្តិក (Water Festival 2026)
    const water2026 = getKhmerLunarDate('2026-11-24');
    expect(water2026.day).toBe(15);
    expect(water2026.phase).toBe('កើត');
    expect(water2026.month).toBe('កត្តិក');
    expect(formatKhmerLunarLine(water2026)).toContain('១៥កើត ខែកត្តិក');

    // 2026-12-06 → ១២រោច ខែកត្តិក, ឆ្នាំមមី អដ្ឋស័ក, ព.ស. ២៥៧០
    const dec6 = getKhmerLunarDate('2026-12-06');
    expect(dec6).toEqual({
      weekday: 'អាទិត្យ',
      day: 12,
      phase: 'រោច',
      month: 'កត្តិក',
      animalYear: 'មមី',
      sak: 'អដ្ឋស័ក',
      beYear: 2570,
    });
    expect(formatKhmerLunarLine(dec6)).toBe(
      'ថ្ងៃអាទិត្យ ១២រោច ខែកត្តិក ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០'
    );

    // 2025-11-05 → ១៥កើត ខែកត្តិក
    const water2025 = getKhmerLunarDate('2025-11-05');
    expect(water2025.day).toBe(15);
    expect(water2025.phase).toBe('កើត');
    expect(water2025.month).toBe('កត្តិក');

    // 2025-05-11 → ១៥កើត ខែពិសាខ (Visak Bochea 2025, ព.ស. ២៥៦៨ before ១រោច)
    const visak2025 = getKhmerLunarDate('2025-05-11');
    expect(visak2025.day).toBe(15);
    expect(visak2025.phase).toBe('កើត');
    expect(visak2025.month).toBe('ពិសាខ');
    expect(visak2025.beYear).toBe(2568);

    // 2025-05-12 → ១រោច ខែពិសាខ, ព.ស. ២៥៦៩ (BE increments on ១រោច ខែពិសាខ)
    const afterVisak2025 = getKhmerLunarDate('2025-05-12');
    expect(afterVisak2025.day).toBe(1);
    expect(afterVisak2025.phase).toBe('រោច');
    expect(afterVisak2025.month).toBe('ពិសាខ');
    expect(afterVisak2025.beYear).toBe(2569);

    // 2025-02-12 → ១៥កើត ខែមាឃ (Meak Bochea 2025)
    const meak2025 = getKhmerLunarDate('2025-02-12');
    expect(meak2025.day).toBe(15);
    expect(meak2025.phase).toBe('កើត');
    expect(meak2025.month).toBe('មាឃ');
    expect(meak2025.beYear).toBe(2568);
  });

  it('switches animal year at Khmer New Year 2026 (ម្សាញ់ before, មមី after) and sak at Lerng Sak', () => {
    const beforeNY = getKhmerLunarDate('2026-04-13');
    expect(beforeNY.animalYear).toBe('ម្សាញ់');
    expect(beforeNY.sak).toBe('សប្តស័ក');
    expect(beforeNY.beYear).toBe(2569);

    const afterNY = getKhmerLunarDate('2026-04-17');
    expect(afterNY.animalYear).toBe('មមី');
    expect(afterNY.sak).toBe('អដ្ឋស័ក');
    expect(afterNY.beYear).toBe(2569);
  });

  it('supports អធិកមាស leap-month years with បឋមាសាឍ and ទុតិយាសាឍ', () => {
    // 2023 (BE 2567) is an អធិកមាស year: Check both បឋមាសាឍ and ទុតិយាសាឍ appear
    const seenMonths = new Set<string>();
    for (let m = 6; m <= 8; m++) {
      const days = new Date(2023, m, 0).getDate();
      for (let d = 1; d <= days; d++) {
        const res = getKhmerLunarDate(
          `2023-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
        );
        seenMonths.add(res.month);
      }
    }
    expect(seenMonths.has('បឋមាសាឍ')).toBe(true);
    expect(seenMonths.has('ទុតិយាសាឍ')).toBe(true);
  });

  it('formats handwritten variant with blank day/month and keeps animal, sak, and BE year', () => {
    const dec6 = getKhmerLunarDate('2026-12-06');
    expect(formatKhmerLunarLine(dec6, { handwritten: true })).toBe(
      'ថ្ងៃ.........ខែ..........ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០'
    );
  });
});
