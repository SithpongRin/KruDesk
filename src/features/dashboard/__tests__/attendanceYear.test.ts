import { describe, expect, it } from 'vitest';
import type { Student } from '../../../types/domain';
import { buildAttendanceYear, getAcademicYearRange, getPresenceLevel } from '../attendanceYear';

const student = (id: number, extra: Partial<Student> = {}): Student => ({
  id,
  classId: 1,
  order: id,
  studentId: `KD-${id}`,
  nameKm: `សិស្ស ${id}`,
  gender: 'ស្រី',
  dateOfBirth: '01/01/2013',
  status: 'active',
  createdAt: 1,
  updatedAt: 1,
  ...extra,
});

const build = (extra: Partial<Parameters<typeof buildAttendanceYear>[0]> = {}) =>
  buildAttendanceYear({
    academicYear: '2026-2027',
    todayKey: '2026-12-22',
    restWeekdays: [0],
    holidays: new Map(),
    students: [student(1), student(2)],
    sessions: [],
    attendance: [],
    ...extra,
  });

describe('attendanceYear', () => {
  it('covers Monday–Saturday from 2 Nov to 31 Jul without an empty first column', () => {
    const year = build();
    expect(year.weekdays).toEqual([1, 2, 3, 4, 5, 6]);
    expect(year.cells[0]).toMatchObject({ dateKey: '2026-11-02', col: 0, row: 0 });
    expect(year.cells[year.cells.length - 1].dateKey).toBe('2027-07-31');
    expect(year.weeks).toBe(39);
    expect(year.months.map((m) => m.month)).toEqual([11, 12, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('puts today on its own weekday row (Tuesday) in local time', () => {
    expect(build().cells.filter((c) => c.isToday)).toEqual([
      expect.objectContaining({ dateKey: '2026-12-22', row: 1, col: 7, state: 'untaken' }),
    ]);
  });

  it('widens to October when needed but ignores dates of another school year', () => {
    expect(getAcademicYearRange('2026-2027', '2026-10-05', []).from).toBe('2026-10-01');
    expect(getAcademicYearRange('2026-2027', '2027-08-10', []).to).toBe('2027-08-31');
    expect(getAcademicYearRange('2026-2027', '2029-01-05', ['2020-01-01'])).toEqual({
      from: '2026-11-01',
      to: '2027-07-31',
    });
  });

  it('follows the configured rest days', () => {
    expect(build({ restWeekdays: [0, 6] }).weekdays).toEqual([1, 2, 3, 4, 5]);
  });

  it('counts only taken school days in the average', () => {
    const year = build({
      holidays: new Map([['2026-11-09', 'បុណ្យឯករាជ្យ']]),
      sessions: [{ date: '2026-12-21' }, { date: '2026-12-22' }, { date: '2026-11-09' }],
      attendance: [
        { date: '2026-12-22', studentRef: 1 },
        { date: '2026-12-22', studentRef: 99 }, // not in this class any more
        { date: '2026-12-18', studentRef: 2 }, // no session → ignored
      ],
    });
    const at = (key: string) => year.cells.find((c) => c.dateKey === key);
    expect(year.takenDays).toBe(2);
    expect(year.averagePct).toBe(75);
    expect(at('2026-12-22')).toMatchObject({ state: 'taken', present: 1, total: 2, absent: 1 });
    expect(at('2026-12-21')).toMatchObject({ level: 4 });
    expect(at('2026-12-18')).toMatchObject({ state: 'untaken', level: null });
    expect(at('2026-11-09')).toMatchObject({ state: 'holiday', holidayLabel: 'បុណ្យឯករាជ្យ' });
    expect(at('2026-12-23')).toMatchObject({ state: 'future' });
  });

  it('has no average for a class without students', () => {
    const year = build({ students: [], sessions: [{ date: '2026-12-22' }] });
    expect(year.averagePct).toBeNull();
    expect(year.takenDays).toBe(1);
  });

  it('grades presence by rate, not by head count', () => {
    expect([
      getPresenceLevel(38, 38),
      getPresenceLevel(37, 38),
      getPresenceLevel(35, 38),
      getPresenceLevel(30, 38),
      getPresenceLevel(0, 0),
    ]).toEqual([4, 3, 2, 1, null]);
  });
});
