import type { Holiday } from '../../types/domain';
import { formatKhmerDate } from '../../lib/khmerDate';

const WEEKDAYS_KM = ['អាទិត្យ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];

const MAX_HOLIDAYS = 60;

/** Khmer weekday name for an ISO date (YYYY-MM-DD), or '' when invalid. */
export function khmerWeekday(date: string): string {
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return WEEKDAYS_KM[d.getDay()] ?? '';
}

/**
 * Read-only context for the AI: today's date + weekday (so «ថ្ងៃចន្ទនេះ» can be turned into a
 * date) and the teacher's holidays / rest days, which are not school days.
 */
export function buildHolidaysContext(holidays: Holiday[], today: string): string {
  const lines = [
    `Today is ${today} (ថ្ងៃ${khmerWeekday(today)}). When the teacher says a weekday like «ថ្ងៃចន្ទនេះ», use the date of that weekday in the current week.`,
  ];
  const sorted = [...holidays].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_HOLIDAYS);
  if (sorted.length === 0) {
    lines.push('Holidays / rest days recorded: none.');
  } else {
    lines.push(
      'Holidays / rest days recorded (not school days: an absence on these dates is not a real absence, and exclude them from «who skipped most» summaries):'
    );
    for (const h of sorted) {
      lines.push(`- ${h.date} ${formatKhmerDate(h.date)} (ថ្ងៃ${khmerWeekday(h.date)}): ${h.label}`);
    }
  }
  return lines.join('\n');
}
