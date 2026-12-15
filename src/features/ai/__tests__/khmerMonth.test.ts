import { describe, expect, it } from 'vitest';
import { khmerMonthName } from '../khmerMonth';

describe('khmerMonthName', () => {
  it('maps each month number to its Khmer name', () => {
    expect(khmerMonthName('2026-01')).toBe('មករា 2026');
    expect(khmerMonthName('2026-11')).toBe('វិច្ឆិកា 2026');
    expect(khmerMonthName('2026-12')).toBe('ធ្នូ 2026');
  });

  it('falls back to the raw string for invalid input', () => {
    expect(khmerMonthName('2026-13')).toBe('2026-13');
    expect(khmerMonthName('bad')).toBe('bad');
  });
});
