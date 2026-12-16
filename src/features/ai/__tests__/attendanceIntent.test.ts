import { describe, expect, it } from 'vitest';
import { parseAttendanceIntent } from '../attendanceIntent';
import type { SchoolClass, Student } from '../../../types/domain';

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

const class7B: SchoolClass = {
  id: 2,
  name: '៧B',
  gradeLevel: 7,
  academicYear: '2026-2027',
  color: '#34c759',
  subjects: [],
  createdAt: 1,
};

const students: Student[] = [
  makeStudent({ id: 10, classId: 1, order: 1, studentId: 'S1', nameKm: 'កែវ ម៉ាលី' }),
  makeStudent({ id: 11, classId: 1, order: 2, studentId: 'S2', nameKm: 'ចាន់ ដារ៉ា', gender: 'ប្រុស' }),
  makeStudent({ id: 12, classId: 2, order: 1, studentId: 'S3', nameKm: 'សុខ ដាវីត', gender: 'ប្រុស' }),
];

const input = { classes: [class8A, class7B], students };
const today = '2026-12-15';

describe('parseAttendanceIntent', () => {
  it('returns null for a plain data question', () => {
    expect(
      parseAttendanceIntent('សិស្សណាឈប់ច្រើនជាងគេ?', input, {
        selectedClassId: 1,
        today,
      })
    ).toBeNull();
    expect(
      parseAttendanceIntent('ជំរាបសួរ', input, { selectedClassId: 1, today })
    ).toBeNull();
  });

  it('marks a student absent (អច្ប) for today by default', () => {
    const intent = parseAttendanceIntent('ឲ្យ កែវ ម៉ាលី ឈប់ថ្ងៃនេះ', input, {
      selectedClassId: 1,
      today,
    });
    expect(intent).not.toBeNull();
    expect(intent).toMatchObject({
      classId: 1,
      className: '៨A',
      studentRef: 10,
      studentName: 'កែវ ម៉ាលី',
      date: today,
      status: 'អច្ប',
    });
  });

  it('marks a student present (មក) as status null', () => {
    const intent = parseAttendanceIntent('ឲ្យ កែវ ម៉ាលី មករៀនវិញ', input, {
      selectedClassId: 1,
      today,
    });
    expect(intent).toMatchObject({ studentRef: 10, status: null, date: today });
  });

  it('maps ឈឺ to sick and ឈប់មានច្បាប់ to excused', () => {
    expect(
      parseAttendanceIntent('ឲ្យ កែវ ម៉ាលី ឈឺ', input, { selectedClassId: 1, today })?.status
    ).toBe('ឈ');
    expect(
      parseAttendanceIntent('ឲ្យ កែវ ម៉ាលី ឈប់មានច្បាប់', input, {
        selectedClassId: 1,
        today,
      })?.status
    ).toBe('ច្ប');
  });

  it('resolves the class by name over the selected class', () => {
    const intent = parseAttendanceIntent('ថ្នាក់ទី ៧B ឲ្យ សុខ ដាវីត ឈប់', input, {
      selectedClassId: 1,
      today,
    });
    expect(intent).toMatchObject({ classId: 2, className: '៧B', studentRef: 12 });
  });

  it('resolves ម្សិលមិញ and explicit dates', () => {
    expect(
      parseAttendanceIntent('ឲ្យ កែវ ម៉ាលី ឈប់ម្សិលមិញ', input, {
        selectedClassId: 1,
        today,
      })?.date
    ).toBe('2026-12-14');
    expect(
      parseAttendanceIntent('ឲ្យ កែវ ម៉ាលី ឈប់ 2026-12-05', input, {
        selectedClassId: 1,
        today,
      })?.date
    ).toBe('2026-12-05');
  });

  it('returns null when the student is not in the named class', () => {
    expect(
      parseAttendanceIntent('ថ្នាក់ទី ៧B ឲ្យ កែវ ម៉ាលី ឈប់', input, {
        selectedClassId: 1,
        today,
      })
    ).toBeNull();
  });

  it('treats questions as read-only and never shows the write card', () => {
    expect(
      parseAttendanceIntent('កែវ ម៉ាលី ឈប់ប៉ុន្មានថ្ងៃ?', input, {
        selectedClassId: 1,
        today,
      })
    ).toBeNull();
    expect(
      parseAttendanceIntent('តើ កែវ ម៉ាលី ឈប់ទេ?', input, {
        selectedClassId: 1,
        today,
      })
    ).toBeNull();
    expect(
      parseAttendanceIntent('កែវ ម៉ាលី មកអត់?', input, {
        selectedClassId: 1,
        today,
      })
    ).toBeNull();

    // The imperative form still produces an action intent.
    expect(
      parseAttendanceIntent('ឲ្យ កែវ ម៉ាលី ឈប់ថ្ងៃនេះ', input, {
        selectedClassId: 1,
        today,
      })
    ).not.toBeNull();
  });
});
