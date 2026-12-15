import { describe, expect, it } from 'vitest';
import { buildScoresContext } from '../scoresContext';
import type {
  MonthlyScore,
  SchoolClass,
  SemesterExam,
  Student,
} from '../../../types/domain';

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
    { id: 'hidden', name: 'មុខវិជ្ជាលាក់', maxScore: 50, order: 3, isActive: false },
  ],
  createdAt: 1,
};

describe('buildScoresContext', () => {
  it('returns an empty string when there are no classes', () => {
    const text = buildScoresContext(
      { classes: [], students: [], monthlyScores: [], semesterExams: [] },
      { selectedClassId: null, selectedMonth: '2026-11' }
    );
    expect(text).toBe('');
  });

  it('builds per-class per-month per-student score lines with subjects and pass note', () => {
    const students: Student[] = [
      makeStudent({ id: 10, order: 1, studentId: 'S1', nameKm: 'កែវ ម៉ាលី' }),
      makeStudent({ id: 11, order: 2, studentId: 'S2', nameKm: 'ចាន់ ដារ៉ា', gender: 'ប្រុស' }),
    ];
    const monthlyScores: MonthlyScore[] = [
      { classId: 1, studentRef: 10, month: '2026-11', scores: { math: 20, khmer: 40 } },
      { classId: 1, studentRef: 11, month: '2026-11', scores: { math: 45 } },
    ];
    const semesterExams: SemesterExam[] = [
      { classId: 1, studentRef: 10, semester: 1, scores: { math: 15 } },
    ];

    const text = buildScoresContext(
      { classes: [class8A], students, monthlyScores, semesterExams },
      { selectedClassId: 1, selectedMonth: '2026-11' }
    );

    expect(text).toContain('ថ្នាក់ទី ៨A');
    expect(text).toContain('កម្រិត 8');
    expect(text).toContain('ខែ = វិច្ឆិកា 2026');
    expect(text).toContain('គណិតវិទ្យា (ពេញ 50)');
    expect(text).toContain('ពិន្ទុប្រចាំខែ វិច្ឆិកា 2026');
    expect(text).toContain('កែវ ម៉ាលី (S1): គណិតវិទ្យា=20/50, ភាសាខ្មែរ=40/50');
    expect(text).toContain('ចាន់ ដារ៉ា (S2): គណិតវិទ្យា=45/50');
    expect(text).toContain('ពិន្ទុប្រឡងឆមាសទី 1');
    expect(text).toContain('គណិតវិទ្យា=15/50');
    // Inactive subject must not appear.
    expect(text).not.toContain('មុខវិជ្ជាលាក់');
  });

  it('reports no score data for a class without monthly or exam records', () => {
    const text = buildScoresContext(
      {
        classes: [class8A],
        students: [makeStudent({ id: 10, nameKm: 'កែវ ម៉ាលី' })],
        monthlyScores: [],
        semesterExams: [],
      },
      { selectedClassId: null, selectedMonth: '2026-11' }
    );

    expect(text).toContain('ថ្នាក់ដែលជ្រើសរើស = មិនបានជ្រើសរើស');
    expect(text).toContain('មិនទាន់មានទិន្នន័យពិន្ទុ');
  });

  it('lists the full roster (including dropped/transferred) apart from the score rows', () => {
    const students: Student[] = [
      makeStudent({ id: 10, order: 1, studentId: 'S1', nameKm: 'កែវ ម៉ាលី' }),
      makeStudent({ id: 11, order: 2, studentId: 'S2', nameKm: 'ចាន់ ដារ៉ា', gender: 'ប្រុស' }),
      makeStudent({ id: 12, order: 3, studentId: 'S3', nameKm: 'ស្រី ដេប៉ូ', status: 'dropped' }),
    ];
    const monthlyScores: MonthlyScore[] = [
      { classId: 1, studentRef: 10, month: '2026-11', scores: { math: 20 } },
    ];

    const text = buildScoresContext(
      { classes: [class8A], students, monthlyScores, semesterExams: [] },
      { selectedClassId: 1, selectedMonth: '2026-11' }
    );

    expect(text).toContain('សិស្សសរុប 3 នាក់');
    expect(text).toContain('សកម្ម 2');
    expect(text).toContain('បោះបង់ 1');
    // The dropped student appears in the roster with their status…
    expect(text).toContain('ស្រី ដេប៉ូ (S3) — បោះបង់');
    // …and the score block is explicitly limited to students who have a score.
    expect(text).toContain('មានតែសិស្សដែលមានពិន្ទុប៉ុណ្ណោះ');
  });
});
