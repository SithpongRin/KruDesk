import { describe, expect, it } from 'vitest';
import { parseAttendanceIntent } from '../attendanceIntent';
import type { SchoolClass, Student } from '../../../types/domain';

const cls: SchoolClass = {
  id: 1, name: '៨A', gradeLevel: 8, academicYear: '2026-2027', color: '#0071e3', subjects: [], createdAt: 1,
};
const stu = (id: number, nameKm: string): Student => ({
  id, classId: 1, order: id, studentId: 'S' + id, nameKm, gender: 'ស្រី',
  dateOfBirth: '2014-01-01', status: 'active', createdAt: 1, updatedAt: 1,
});
const opts = { selectedClassId: 1, today: '2026-12-18' };

describe('attendance intent keeps working when a name contains a question marker', () => {
  it('student name containing «ណា» (e.g. សុខណា) is not mistaken for a question', () => {
    const r = parseAttendanceIntent('ឲ្យ សុខណា ឈប់ថ្ងៃនេះ', { classes: [cls], students: [stu(1, 'សុខណា')] }, opts);
    expect(r?.studentName).toBe('សុខណា');
    expect(r?.status).toBe('អច្ប');
  });
  it('zero-width spaces inside a stored name still match', () => {
    const r = parseAttendanceIntent('ឲ្យ កែវ ម៉ាលី ឈប់ថ្ងៃនេះ', { classes: [cls], students: [stu(1, 'កែវ​ម៉ាលី')] }, opts);
    expect(r?.studentRef).toBe(1);
  });
  it('real questions are still left to the read-only chat', () => {
    expect(parseAttendanceIntent('សុខណា ឈប់ប៉ុន្មានថ្ងៃ', { classes: [cls], students: [stu(1, 'សុខណា')] }, opts)).toBeNull();
  });
});
