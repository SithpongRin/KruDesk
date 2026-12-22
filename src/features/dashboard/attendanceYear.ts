import type { Attendance, AttendanceSession, Student } from '../../types/domain';
import { getActiveStudentsOrdered } from '../../lib/attendance';
import { formatDateKey, parseAcademicYearSpan, toLocalDateKey } from '../../lib/khmerDate';

export type YearCellState = 'taken' | 'untaken' | 'holiday' | 'future';
/** 1 = many absences … 4 = everyone present */
export type PresenceLevel = 1 | 2 | 3 | 4;

export interface YearCell {
  dateKey: string;
  col: number; // 0-based week column
  row: number; // 0-based school-weekday row
  state: YearCellState;
  isToday: boolean;
  present: number;
  total: number;
  absent: number;
  level: PresenceLevel | null; // null when there is nothing to grade
  holidayLabel?: string;
}

export interface AttendanceYear {
  weekdays: number[]; // school weekdays top → bottom (1 = Mon … 6 = Sat, 0 = Sun)
  weeks: number;
  months: Array<{ month: number; col: number }>;
  cells: YearCell[];
  takenDays: number;
  averagePct: number | null;
}

const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function fromKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Widest span the graph may cover: Aug before the school year → Sep after it. */
export function getAcademicYearBounds(academicYear: string): { from: string; to: string } {
  const { startYear, endYear } = parseAcademicYearSpan(academicYear);
  return { from: `${startYear}-08-01`, to: `${Math.max(endYear, startYear + 1)}-09-30` };
}

/**
 * November → July by default. Widened to whole months when roll call was taken, or today falls,
 * outside those months but still inside the bounds of this school year.
 */
export function getAcademicYearRange(
  academicYear: string,
  todayKey: string,
  sessionDates: string[]
): { from: string; to: string } {
  const bounds = getAcademicYearBounds(academicYear);
  let from = `${bounds.from.slice(0, 4)}-11-01`;
  let to = `${bounds.to.slice(0, 4)}-07-31`;
  for (const key of [todayKey, ...sessionDates]) {
    if (key < bounds.from || key > bounds.to) continue;
    if (key < from) from = `${key.slice(0, 7)}-01`;
    if (key > to) {
      const [y, m] = key.split('-').map(Number);
      to = formatDateKey(y, m, new Date(y, m, 0).getDate());
    }
  }
  return { from, to };
}

export function getPresenceLevel(present: number, total: number): PresenceLevel | null {
  if (total <= 0) return null;
  const rate = present / total;
  if (rate >= 1) return 4;
  if (rate >= 0.95) return 3;
  if (rate >= 0.9) return 2;
  return 1;
}

export function buildAttendanceYear(params: {
  academicYear: string;
  todayKey: string;
  restWeekdays: number[];
  holidays: Map<string, string>;
  students: Student[]; // every student of the class, any status
  sessions: Array<Pick<AttendanceSession, 'date'>>;
  attendance: Array<Pick<Attendance, 'date' | 'studentRef'>>;
}): AttendanceYear {
  const { academicYear, todayKey, restWeekdays, holidays, students, sessions, attendance } = params;
  const weekdays = MONDAY_FIRST.filter((d) => !restWeekdays.includes(d));
  const taken = new Set(sessions.map((s) => s.date));
  const range = getAcademicYearRange(academicYear, todayKey, [...taken]);

  const absentByDate = new Map<string, Set<number>>();
  for (const row of attendance) {
    const set = absentByDate.get(row.date) ?? new Set<number>();
    set.add(row.studentRef);
    absentByDate.set(row.date, set);
  }

  // Roster per month, so students who left still count for the months they attended
  const rosterByMonth = new Map<string, Set<number>>();
  const rosterOf = (ym: string): Set<number> => {
    let roster = rosterByMonth.get(ym);
    if (!roster) {
      roster = new Set(
        getActiveStudentsOrdered(students, ym).flatMap((s) => (s.id === undefined ? [] : [s.id]))
      );
      rosterByMonth.set(ym, roster);
    }
    return roster;
  };

  const first = fromKey(range.from);
  const monday = addDays(first, -((first.getDay() + 6) % 7));
  const cells: YearCell[] = [];
  const months: AttendanceYear['months'] = [];
  let col = 0;
  let takenDays = 0;
  let presentSum = 0;
  let totalSum = 0;

  for (let week = 0; ; week++) {
    const weekStart = addDays(monday, week * 7);
    if (toLocalDateKey(weekStart) > range.to) break;
    let used = false;

    weekdays.forEach((weekday, row) => {
      const date = addDays(weekStart, (weekday + 6) % 7);
      const dateKey = toLocalDateKey(date);
      if (dateKey < range.from || dateKey > range.to) return;
      used = true;

      const month = date.getMonth() + 1;
      if (months[months.length - 1]?.month !== month) months.push({ month, col });

      const isHoliday = holidays.has(dateKey);
      const state: YearCellState = isHoliday
        ? 'holiday'
        : dateKey > todayKey
          ? 'future'
          : taken.has(dateKey)
            ? 'taken'
            : 'untaken';

      let total = 0;
      let absent = 0;
      if (state === 'taken') {
        const roster = rosterOf(dateKey.slice(0, 7));
        total = roster.size;
        for (const id of absentByDate.get(dateKey) ?? []) if (roster.has(id)) absent++;
        takenDays++;
        totalSum += total;
        presentSum += total - absent;
      }

      cells.push({
        dateKey,
        col,
        row,
        state,
        isToday: dateKey === todayKey,
        present: total - absent,
        total,
        absent,
        level: state === 'taken' ? getPresenceLevel(total - absent, total) : null,
        holidayLabel: isHoliday ? holidays.get(dateKey) : undefined,
      });
    });

    if (used) col++; // a week holding only a rest day (e.g. Sun 1 Nov) gets no empty column
  }

  return {
    weekdays,
    weeks: col,
    months,
    cells,
    takenDays,
    averagePct: totalSum > 0 ? (presentSum / totalSum) * 100 : null,
  };
}
