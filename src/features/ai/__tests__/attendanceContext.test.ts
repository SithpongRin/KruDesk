import { describe, expect, it } from 'vitest';
import { buildAttendanceContext } from '../attendanceContext';
import type { Attendance, AttendanceSession, SchoolClass, Student } from '../../../types/domain';

function makeStudent(overrides: Partial<Student>): Student {
  return {
    id: 1,
    classId: 1,
    order: 1,
    studentId: 'S1',
    nameKm: 'សិស្ស តេស្ត',
    gender: 'ស្រី',
    dateOfBirth: '2014-01-01',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

const class8A: SchoolClass = {
  id: 1,
  name: '៨A',
  gradeLevel: 8,
  academicYear: '2026-2027',
  color: '#0071e3',
  subjects: [],
  createdAt: 1,
};

describe('buildAttendanceContext', () => {
  it('returns an empty string when there are no classes', () => {
    const text = buildAttendanceContext(
      { classes: [], students: [], attendance: [], attendanceSessions: [] },
      { selectedClassId: null, selectedMonth: '2026-11' }
    );
    expect(text).toBe('');
  });

  it('builds per-class per-month per-student absence counts with a default line', () => {
    const students: Student[] = [
      makeStudent({ id: 10, order: 1, studentId: 'S1', nameKm: 'កែវ ម៉ាលី' }),
      makeStudent({ id: 11, order: 2, studentId: 'S2', nameKm: 'ចាន់ ដារ៉ា', gender: 'ប្រុស' }),
      makeStudent({ id: 12, order: 3, studentId: 'S3', nameKm: 'ស្រី ដេប៉ូ', status: 'dropped' }),
    ];
    const attendance: Attendance[] = [
      { classId: 1, studentRef: 10, date: '2026-11-02', status: 'អច្ប' },
      { classId: 1, studentRef: 10, date: '2026-11-05', status: 'ឈ' },
      { classId: 1, studentRef: 11, date: '2026-11-02', status: 'ច្ប' },
    ];
    const attendanceSessions: AttendanceSession[] = [
      { classId: 1, date: '2026-11-02', savedAt: 1 },
      { classId: 1, date: '2026-11-05', savedAt: 1 },
    ];

    const text = buildAttendanceContext(
      { classes: [class8A], students, attendance, attendanceSessions },
      { selectedClassId: 1, selectedMonth: '2026-11' }
    );

    expect(text).toContain('ថ្នាក់ទី ៨A');
    expect(text).toContain('កម្រិត 8');
    expect(text).toContain('ខែ = វិច្ឆិកា 2026');
    expect(text).toContain('ថ្ងៃបានកត់វត្តមាន 2');
    expect(text).toContain('កែវ ម៉ាលី (S1) — ឈប់ 2 ដង (អច្ប 1, ច្ប 0, ឈ 1)');
    expect(text).toContain('ចាន់ ដារ៉ា (S2) — ឈប់ 1 ដង (អច្ប 0, ច្ប 1, ឈ 0)');
    // Header counts every student by status; the rows list active students only.
    expect(text).toContain('សិស្សសរុប 3 នាក់');
    expect(text).toContain('សកម្ម 2');
    expect(text).toContain('បោះបង់ 1');
    // Dropped student must not be listed in the attendance rows.
    expect(text).not.toContain('ស្រី ដេប៉ូ');
  });

  it('reports the default class as unselected and an empty month block when no attendance exists', () => {
    const students: Student[] = [makeStudent({ id: 10, nameKm: 'កែវ ម៉ាលី' })];
    const text = buildAttendanceContext(
      { classes: [class8A], students, attendance: [], attendanceSessions: [] },
      { selectedClassId: null, selectedMonth: '2026-11' }
    );

    expect(text).toContain('ថ្នាក់ដែលជ្រើសរើស = មិនបានជ្រើសរើស');
    expect(text).toContain('មិនទាន់មានទិន្នន័យវត្តមាន');
  });
});
