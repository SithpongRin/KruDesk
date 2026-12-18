// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ExcelJS from 'exceljs';
import {
  exportRosterExcel,
  exportMonthlyScoreExcel,
  exportSemesterSummaryExcel,
  safeSheetName,
} from '../excelExport';
import { db } from '../../db/database';
import type { SemesterStudentSummary } from '../../lib/grading';
import {
  DEFAULT_SCORE_CONFIG,
  type Profile,
  type SchoolClass,
  type Student,
  type Subject,
} from '../../types/domain';

describe('excelExport safety helpers', () => {
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('sanitizes Excel sheet names, respects 31-char limit without splitting surrogate pairs, and falls back when empty', () => {
    expect(safeSheetName('8/A\\B*C?D:E[F]G')).toBe('8_A_B_C_D_E_F_G');
    expect(safeSheetName('   ', 'Fallback')).toBe('Fallback');
    expect(safeSheetName('///', 'Sheet1')).toBe('___');

    // Surrogate pair at index 30..31: should back up to 30 rather than leaving an orphan high surrogate
    const emojiAtBoundary = `${'a'.repeat(30)}😀tail`;
    const result = safeSheetName(emojiAtBoundary);
    expect(result.length).toBeLessThanOrEqual(31);
    expect(result).toBe('a'.repeat(30));
  });

  it('exports roster Excel without throwing when class name contains "/" like "8/A"', async () => {
    const cls: SchoolClass = {
      id: 1,
      name: '8/A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    };
    const students: Student[] = [
      {
        id: 1,
        classId: 1,
        order: 1,
        studentId: 'KD-01',
        nameKm: 'កែវ ម៉ាលី',
        gender: 'ស្រី',
        dateOfBirth: '01/01/2013',
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
      },
    ];
    const profile: Profile = {
      teacherName: 'សុខ ដារ៉ា',
      schoolName: 'អនុវិទ្យាល័យ កំពង់',
      directorName: 'ជា សារ៉ា',
      province: 'កណ្ដាល',
      academicYear: '2026-2027',
    };

    const fileName = await exportRosterExcel(cls, students, profile, false);
    expect(fileName).toBe('បញ្ជីហៅឈ្មោះ_8_A_2026-2027.xlsx');
  }, 15000);

  it('prints every rank column in red in monthly score and semester summary Excel exports', async () => {
    await db.open();
    const profile: Profile = {
      teacherName: 'សុខ ដារ៉ា',
      schoolName: 'អនុវិទ្យាល័យ កំពង់',
      directorName: 'ជា សារ៉ា',
      province: 'កណ្ដាល',
      academicYear: '2026-2027',
    };
    const subjects: Subject[] = [
      { id: 's1', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 },
      { id: 's2', name: 'ភាសាខ្មែរ', maxScore: 50, order: 2 },
    ];
    const cls: SchoolClass = {
      id: 1,
      name: '7A',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects,
      createdAt: 1,
    };
    const makeStudent = (id: number, nameKm: string): Student => ({
      id,
      classId: 1,
      order: id,
      studentId: `KD-0${id}`,
      nameKm,
      gender: 'ស្រី',
      dateOfBirth: '01/01/2013',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    const students = [makeStudent(1, 'កែវ ម៉ាលី'), makeStudent(2, 'សុខ ចាន់')];

    const capture: { blob: Blob | null } = { blob: null };
    URL.createObjectURL = vi.fn((obj: Blob | MediaSource) => {
      capture.blob = obj as Blob;
      return 'blob:mock';
    });
    const readWorkbook = async () => {
      if (!capture.blob) throw new Error('no workbook blob captured');
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await capture.blob.arrayBuffer());
      return workbook.worksheets[0];
    };
    const isRed = (cell: ExcelJS.Cell) => cell.font?.color?.argb === 'FFDC2626';

    // Monthly score list: 2 subjects, so the rank column is 9 and the first student row is 7.
    await exportMonthlyScoreExcel({
      cls,
      students,
      profile,
      scoreConfig: DEFAULT_SCORE_CONFIG,
      sheets: [
        {
          id: '2026-11',
          title: 'បញ្ជីពិន្ទុខែវិច្ឆិកា',
          periodLabel: 'ខែ វិច្ឆិកា ឆ្នាំ 2026',
          monthKey: '2026-11',
          scoresByStudent: new Map<number, Record<string, number | null>>([
            [1, { s1: 40, s2: 40 }],
            [2, { s1: 30, s2: 30 }],
          ]),
        },
      ],
    });
    const scoreSheet = await readWorkbook();
    expect(isRed(scoreSheet.getRow(7).getCell(9))).toBe(true);
    expect(scoreSheet.getRow(7).getCell(9).value).toBe(1);
    expect(isRed(scoreSheet.getRow(8).getCell(9))).toBe(true);
    expect(scoreSheet.getRow(8).getCell(9).value).toBe(2);
    expect(isRed(scoreSheet.getRow(7).getCell(7))).toBe(false); // total column stays plain

    // Semester summary: 2 subjects => sem1 rank cols 5, 7, 12; sem2 cols 14, 16, 21; annual rank col 23.
    const makeSummary = (student: Student, rank: number): SemesterStudentSummary => ({
      student,
      sem1ExamScores: {},
      sem1SubjectRanks: { s1: rank, s2: rank },
      sem1ExamTotal: null,
      sem1MonthlySum: null,
      sem1MonthlyAvg: null,
      sem1ExamAvg: null,
      sem1Total: null,
      sem1Avg: null,
      sem1Rank: rank,
      sem1Grade: null,
      sem2ExamScores: {},
      sem2SubjectRanks: { s1: rank, s2: rank },
      sem2ExamTotal: null,
      sem2MonthlySum: null,
      sem2MonthlyAvg: null,
      sem2ExamAvg: null,
      sem2Total: null,
      sem2Avg: null,
      sem2Rank: rank,
      sem2Grade: null,
      annualAvg: null,
      annualRank: rank,
      annualPassed: null,
      annualGrade: null,
    });
    await exportSemesterSummaryExcel({
      cls,
      profile,
      scoreConfig: DEFAULT_SCORE_CONFIG,
      summaries: [makeSummary(students[0], 1), makeSummary(students[1], 2)],
    });
    const semSheet = await readWorkbook();
    for (const col of [5, 7, 12, 14, 16, 21, 23]) {
      expect(isRed(semSheet.getRow(7).getCell(col))).toBe(true);
      expect(semSheet.getRow(7).getCell(col).value).toBe(1);
      expect(isRed(semSheet.getRow(8).getCell(col))).toBe(true);
      expect(semSheet.getRow(8).getCell(col).value).toBe(2);
    }
    expect(isRed(semSheet.getRow(7).getCell(4))).toBe(false); // subject score column stays plain
  }, 30000);
});
