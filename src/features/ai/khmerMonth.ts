const KHMER_MONTHS = [
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
  'កញ្ញា',
  'តុលា',
  'វិច្ឆិកា',
  'ធ្នូ',
] as const;

/**
 * Returns a Khmer month name + year for a YYYY-MM string, e.g. "ធ្នូ 2026".
 * Falls back to the raw string when the month part is invalid.
 */
export function khmerMonthName(month: string): string {
  const [year, mm] = month.split('-');
  const idx = Number(mm) - 1;
  if (!year || !Number.isInteger(idx) || idx < 0 || idx > 11) return month;
  return `${KHMER_MONTHS[idx]} ${year}`;
}
