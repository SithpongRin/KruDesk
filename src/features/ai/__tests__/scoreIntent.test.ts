import { describe, expect, it } from 'vitest';
import { parseScoreIntent } from '../scoreIntent';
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
  subjects: [
    { id: 'math', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 },
    { id: 'khmer', name: 'ភាសាខ្មែរ', maxScore: 50, order: 2 },
  ],
  createdAt: 1,
};

const class7B: SchoolClass = {
  id: 2,
  name: '៧B',
  gradeLevel: 7,
  academicYear: '2026-2027',
  color: '#34c759',
  subjects: [{ id: 'math', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 }],
  createdAt: 1,
};

const students: Student[] = [
  makeStudent({ id: 10, classId: 1, order: 1, studentId: 'S1', nameKm: 'កែវ ម៉ាលី' }),
  makeStudent({ id: 11, classId: 1, order: 2, studentId: 'S2', nameKm: 'ចាន់ ដារ៉ា', gender: 'ប្រុស' }),
  makeStudent({ id: 12, classId: 2, order: 1, studentId: 'S3', nameKm: 'សុខ ដាវីត', gender: 'ប្រុស' }),
];

const input = { classes: [class8A, class7B], students };
const options = { selectedClassId: 1, selectedMonth: '2026-12' };

describe('parseScoreIntent', () => {
  it('returns null for a plain score question', () => {
    expect(parseScoreIntent('អ្នកណាធ្លាក់គណិត?', input, options)).toBeNull();
    expect(parseScoreIntent('អ្នកណាពិន្ទុគណិតខ្ពស់ជាងគេ?', input, options)).toBeNull();
  });

  it('treats score questions as read-only and never shows the write card', () => {
    expect(
      parseScoreIntent('កែវ ម៉ាលី បានគណិតលើស 50 ទេ?', input, options)
    ).toBeNull();
    expect(parseScoreIntent('តើ កែវ ម៉ាលី បានពិន្ទុគណិតអត់?', input, options)).toBeNull();

    // The imperative form still produces an action intent.
    expect(parseScoreIntent('ឲ្យ កែវ ម៉ាលី បាន 85 គណិត', input, options)).not.toBeNull();
  });

  it('parses a monthly score edit with the full subject name', () => {
    const intent = parseScoreIntent('ឲ្យ កែវ ម៉ាលី បាន 85 គណិតវិទ្យា', input, options);
    expect(intent).toMatchObject({
      classId: 1,
      className: '៨A',
      studentRef: 10,
      studentName: 'កែវ ម៉ាលី',
      subjectId: 'math',
      subjectName: 'គណិតវិទ្យា',
      value: 85,
      target: 'monthly',
      month: '2026-12',
    });
  });

  it('matches a subject by its short form', () => {
    const intent = parseScoreIntent('ឲ្យ កែវ ម៉ាលី បាន 85 គណិត', input, options);
    expect(intent).toMatchObject({ subjectId: 'math', value: 85 });
  });

  it('parses an exam score with a semester', () => {
    const intent = parseScoreIntent('ឲ្យ កែវ ម៉ាលី បាន 15 គណិត ឆមាសទី 2', input, options);
    expect(intent).toMatchObject({ target: 'exam', semester: 2, value: 15 });
  });

  it('resolves an explicit month', () => {
    const intent = parseScoreIntent('ឲ្យ កែវ ម៉ាលី បាន 85 គណិត ខែ 2026-11', input, options);
    expect(intent).toMatchObject({ target: 'monthly', month: '2026-11' });
  });

  it('resolves the class by name over the selected class', () => {
    const intent = parseScoreIntent('ថ្នាក់ទី ៧B ឲ្យ សុខ ដាវីត បាន 90 គណិត', input, options);
    expect(intent).toMatchObject({ classId: 2, className: '៧B', studentRef: 12, value: 90 });
  });

  it('takes the value after បាន even when a student id contains a digit', () => {
    const intent = parseScoreIntent('ឲ្យ S1 បាន 85 គណិត', input, options);
    expect(intent).toMatchObject({ studentRef: 10, value: 85 });
  });
});
