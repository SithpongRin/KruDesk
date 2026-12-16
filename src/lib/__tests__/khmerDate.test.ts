import { describe, it, expect } from 'vitest';
import {
  KHMER_MONTHS,
  daysAgo,
  formatDateTimeKm,
  formatKhmerDate,
  formatKhmerMonthYear,
  getKhmerMonthName,
  parseYearMonth,
} from '../khmerDate';

describe('khmerDate helpers', () => {
  it('has 12 Khmer months', () => {
    expect(KHMER_MONTHS).toHaveLength(12);
    expect(getKhmerMonthName(1)).toBe('មករា');
    expect(getKhmerMonthName(11)).toBe('វិច្ឆិកា');
    expect(getKhmerMonthName(12)).toBe('ធ្នូ');
  });

  it('parses and formats YYYY-MM in Khmer and Arabic numerals', () => {
    expect(parseYearMonth('2026-11')).toEqual({ year: 2026, month: 11 });
    expect(formatKhmerMonthYear('2026-11', true)).toBe('វិច្ឆិកា ២០២៦');
    expect(formatKhmerMonthYear('2026-11', false)).toBe('វិច្ឆិកា 2026');
  });

  it('computes whole days ago', () => {
    const now = 1731900000000;
    expect(daysAgo(now, now)).toBe(0);
    expect(daysAgo(now - 3 * 86400 * 1000, now)).toBe(3);
  });

  it('formats date/time in Khmer respecting numeral setting', () => {
    const dt = new Date(2026, 10, 19, 7, 40).getTime();
    expect(formatDateTimeKm(dt, false)).toBe('ថ្ងៃទី 19 វិច្ឆិកា 2026 ម៉ោង 07:40');
    expect(formatDateTimeKm(dt, true)).toBe('ថ្ងៃទី ១៩ វិច្ឆិកា ២០២៦ ម៉ោង ០៧:៤០');
  });

  it('formats a full ISO date as Khmer day + month name + year', () => {
    expect(formatKhmerDate('2026-11-02')).toBe('២ វិច្ឆិកា ២០២៦');
    expect(formatKhmerDate('2026-01-15')).toBe('១៥ មករា ២០២៦');
    expect(formatKhmerDate('2026-12-31')).toBe('៣១ ធ្នូ ២០២៦');
    expect(formatKhmerDate('2025-03-07')).toBe('៧ មីនា ២០២៥');
  });
});
