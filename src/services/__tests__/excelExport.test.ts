// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ExcelJS from 'exceljs';
import {
  exportAnnualResultsExcel,
  exportMonthlyResultsExcel,
  exportMonthlyScoreExcel,
  exportRosterExcel,
  exportSemesterResultsExcel,
  exportSemesterSummaryExcel,
  safeSheetName,
} from '../excelExport';
import { db } from '../../db/database';
import { computeSemesterAnnualSummary, type SemesterStudentSummary } from '../../lib/grading';
import {
  computeAnnualResults,
  computeMonthlyResults,
  computeSemesterResults,
} from '../../lib/monthlyResults';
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
    expect(scoreSheet.getRow(7).getCell(9).formula).toBe('IF(H7="","",RANK(H7,$H$7:$H$8,0))');
    expect(scoreSheet.getRow(7).getCell(9).result).toBe(1);
    expect(isRed(scoreSheet.getRow(8).getCell(9))).toBe(true);
    expect(scoreSheet.getRow(8).getCell(9).formula).toBe('IF(H8="","",RANK(H8,$H$7:$H$8,0))');
    expect(scoreSheet.getRow(8).getCell(9).result).toBe(2);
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
      expect(semSheet.getRow(7).getCell(col).result).toBe(1);
      expect(isRed(semSheet.getRow(8).getCell(col))).toBe(true);
      expect(semSheet.getRow(8).getCell(col).result).toBe(2);
    }
    expect(isRed(semSheet.getRow(7).getCell(4))).toBe(false); // subject score column stays plain
  }, 30000);

  it('writes live Excel formulas and matching cached values for monthly, semester, and annual score exports', async () => {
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
      { id: 'b1', name: 'សីលធម៌', maxScore: 20, order: 3, isBonus: true },
    ];
    const cls: SchoolClass = {
      id: 1,
      name: '8A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects,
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
      {
        id: 2,
        classId: 1,
        order: 2,
        studentId: 'KD-02',
        nameKm: 'សុខ ចាន់',
        gender: 'ប្រុស',
        dateOfBirth: '02/01/2013',
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 3,
        classId: 1,
        order: 3,
        studentId: 'KD-03',
        nameKm: 'លី ណា',
        gender: 'ស្រី',
        dateOfBirth: '03/01/2013',
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    let capturedBlob: Blob | null = null;
    URL.createObjectURL = vi.fn((obj: Blob | MediaSource) => {
      capturedBlob = obj as Blob;
      return 'blob:mock';
    });
    const readSheet = async () => {
      if (!capturedBlob) throw new Error('no workbook blob captured');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await capturedBlob.arrayBuffer());
      return wb.worksheets[0];
    };

    // 1. Monthly score sheet (with bonus subject + tied scores + blank subject)
    await exportMonthlyScoreExcel({
      cls,
      students,
      profile,
      scoreConfig: { ...DEFAULT_SCORE_CONFIG, countBlankAsZero: false, averageDecimalMode: 'truncate' },
      sheets: [
        {
          id: '2026-11',
          title: 'បញ្ជីពិន្ទុខែវិច្ឆិកា',
          periodLabel: 'វិច្ឆិកា 2026',
          monthKey: '2026-11',
          scoresByStudent: new Map<number, Record<string, number | null>>([
            [1, { s1: 45, s2: 40, b1: 15 }], // total = 85 + (15-10) = 90, avg = (90/100)*50 = 45.00, rank 1
            [2, { s1: 45, s2: 45, b1: 8 }], // total = 90 + 0 = 90, avg = 45.00, rank 1 (tie!)
            [3, { s1: 30, s2: null, b1: null }], // countBlankAsZero=false => total = 30, divisor = 50, avg = 30.00, rank 3
          ]),
        },
      ],
    });
    const ms = await readSheet();
    // Top counts (cols 9, 10, 11 for 3 subjects: totalCols = 4 + 3 + 4 = 11)
    expect(ms.getCell(2, 9).formula).toBe('COUNTIF(D7:D9,"ប")');
    expect(ms.getCell(2, 9).result).toBe(1);
    expect(ms.getCell(2, 10).formula).toBe('COUNTIF(D7:D9,"ស")');
    expect(ms.getCell(2, 10).result).toBe(2);
    expect(ms.getCell(2, 11).formula).toBe('COUNTA(C7:C9)');
    expect(ms.getCell(2, 11).result).toBe(3);

    // Row 7 (student 1): total=col 8 (H), avg=col 9 (I), rank=col 10 (J)
    expect(ms.getCell(7, 8).formula).toContain('SUM(E7:F7)');
    expect(ms.getCell(7, 8).formula).toContain('MAX(0,G7-10)');
    expect(ms.getCell(7, 8).result).toBe(90);
    expect(ms.getCell(7, 9).formula).toContain('ROUNDDOWN(');
    expect(ms.getCell(7, 9).result).toBe(45);
    expect(ms.getCell(7, 10).formula).toBe('IF(I7="","",RANK(I7,$I$7:$I$9,0))');
    expect(ms.getCell(7, 10).result).toBe(1);

    // Row 8 (student 2): tied rank 1
    expect(ms.getCell(8, 8).result).toBe(90);
    expect(ms.getCell(8, 9).result).toBe(45);
    expect(ms.getCell(8, 10).result).toBe(1);

    // Row 9 (student 3): blank s2 with countBlankAsZero=false => divisor 50, avg 30, rank 3
    expect(ms.getCell(9, 8).result).toBe(30);
    expect(ms.getCell(9, 9).result).toBe(30);
    expect(ms.getCell(9, 10).result).toBe(3);

    // 2. Semester summary sheet
    const monthlyRecords = [
      { id: 1, classId: 1, studentRef: 1, month: '2026-11', scores: { s1: 45, s2: 40 }, updatedAt: 1 },
      { id: 2, classId: 1, studentRef: 2, month: '2026-11', scores: { s1: 35, s2: 35 }, updatedAt: 1 },
      { id: 3, classId: 1, studentRef: 1, month: '2027-04', scores: { s1: 40, s2: 40 }, updatedAt: 1 },
      { id: 4, classId: 1, studentRef: 2, month: '2027-04', scores: { s1: 30, s2: 30 }, updatedAt: 1 },
    ];
    const semesterExams = [
      { id: 1, classId: 1, studentRef: 1, semester: 1 as const, scores: { s1: 45, s2: 45 }, updatedAt: 1 },
      { id: 2, classId: 1, studentRef: 2, semester: 1 as const, scores: { s1: 35, s2: 35 }, updatedAt: 1 },
      { id: 3, classId: 1, studentRef: 1, semester: 2 as const, scores: { s1: 40, s2: 40 }, updatedAt: 1 },
      { id: 4, classId: 1, studentRef: 2, semester: 2 as const, scores: { s1: 20, s2: 20 }, updatedAt: 1 },
    ];
    const semSummaries = computeSemesterAnnualSummary({
      students: students.slice(0, 2),
      subjects,
      academicYear: '2026-2027',
      monthlyRecords,
      semesterExams,
      config: DEFAULT_SCORE_CONFIG,
    });
    await exportSemesterSummaryExcel({
      cls,
      profile,
      summaries: semSummaries,
      scoreConfig: DEFAULT_SCORE_CONFIG,
    });
    const ss = await readSheet();
    // 3 subjects => sem1Start=4, semBlockWidth=11, sem2Start=15, annualStart=26
    expect(ss.getCell(7, 10).formula).toContain('SUM(D7,F7)'); // sem1 exam total
    expect(ss.getCell(7, 10).result).toBe(90);
    expect(ss.getCell(7, 12).formula).toContain('ROUNDDOWN('); // sem1 exam avg
    expect(ss.getCell(7, 12).result).toBe(45);
    expect(ss.getCell(7, 13).formula).toContain('ROUNDDOWN('); // sem1 avg
    expect(ss.getCell(7, 13).result).toBe(semSummaries[0].sem1Avg);
    expect(ss.getCell(7, 14).formula).toBe('IF(M7="","",RANK(M7,$M$7:$M$8,0))'); // sem1 rank
    expect(ss.getCell(7, 14).result).toBe(1);
    expect(ss.getCell(7, 26).formula).toContain('ROUNDDOWN('); // annual avg
    expect(ss.getCell(7, 26).result).toBe(semSummaries[0].annualAvg);
    expect(ss.getCell(7, 27).formula).toBe('IF(Z7="","",RANK(Z7,$Z$7:$Z$8,0))'); // annual rank
    expect(ss.getCell(7, 27).result).toBe(1);
    expect(ss.getCell(7, 28).formula).toBe('IF(Z7="","",IF(Z7>=25,"ជាប់","ធ្លាក់"))');
    expect(ss.getCell(7, 28).result).toBe('ជាប់');

    // 3. Monthly results, Semester results, Annual results
    const signOptions = { place: 'កំពង់', gregorianDate: '2026-11-30', lunarDate: '', month: '2026-11' };
    const mRes = computeMonthlyResults({
      students: students.slice(0, 2),
      subjects,
      month: '2026-11',
      scoresByStudent: new Map([
        [1, { s1: 45, s2: 40 }],
        [2, { s1: 35, s2: 35 }],
      ]),
      attendanceLookup: new Map(),
      takenDates: new Set(['2026-11-02']),
      scoreConfig: DEFAULT_SCORE_CONFIG,
    });
    await exportMonthlyResultsExcel({
      cls,
      profile,
      month: '2026-11',
      summary: mRes,
      scoreConfig: DEFAULT_SCORE_CONFIG,
      signOptions,
    });
    const mrs = await readSheet();
    expect(mrs.getCell(7, 6).formula).toBe('IF(E7="","",RANK(E7,$E$7:$E$8,0))');
    expect(mrs.getCell(7, 6).result).toBe(1);
    expect(mrs.getCell(7, 7).formula).toContain('IF(E7>=45,"A"');
    expect(mrs.getCell(7, 7).result).toBe(mRes.rows[0].grade);
    expect(mrs.getCell(7, 8).formula).toBe('IF(E7="","",IF(E7>=25,"ជាប់","ធ្លាក់"))');
    expect(mrs.getCell(7, 8).result).toBe('ជាប់');
    expect(mrs.getCell(7, 11).formula).toBe('IF(SUM(I7:J7)>0,SUM(I7:J7),"")');

    const sRes = computeSemesterResults({
      students: students.slice(0, 2),
      subjects,
      academicYear: '2026-2027',
      semester: 1,
      monthlyRecords,
      semesterExams,
      attendanceRows: [],
      attendanceSessions: [],
      scoreConfig: DEFAULT_SCORE_CONFIG,
    });
    await exportSemesterResultsExcel({
      cls,
      profile,
      summary: sRes,
      scoreConfig: DEFAULT_SCORE_CONFIG,
      signOptions,
    });
    const srs = await readSheet();
    expect(srs.getCell(7, 6).formula).toBe('IF(OR(D7="",E7=""),"",ROUND(D7+E7,2))');
    expect(srs.getCell(7, 6).result).toBe(sRes.rows[0].semesterTotal);
    expect(srs.getCell(7, 7).formula).toContain('ROUNDDOWN(');
    expect(srs.getCell(7, 7).result).toBe(sRes.rows[0].semesterAvg);
    expect(srs.getCell(7, 8).formula).toBe('IF(G7="","",RANK(G7,$G$7:$G$8,0))');
    expect(srs.getCell(7, 8).result).toBe(1);
    expect(srs.getCell(7, 13).formula).toBe('SUM(K7:L7)');

    const aRes = computeAnnualResults({
      students: students.slice(0, 2),
      subjects,
      academicYear: '2026-2027',
      monthlyRecords,
      semesterExams,
      attendanceRows: [],
      attendanceSessions: [],
      scoreConfig: { ...DEFAULT_SCORE_CONFIG, absenceFailLimit: 10, absenceFailCountType: 'unexcused' },
    });
    await exportAnnualResultsExcel({
      cls,
      profile,
      summary: aRes,
      scoreConfig: { ...DEFAULT_SCORE_CONFIG, absenceFailLimit: 10, absenceFailCountType: 'unexcused' },
      signOptions,
    });
    const ars = await readSheet();
    expect(ars.getCell(7, 6).formula).toContain('ROUNDDOWN(');
    expect(ars.getCell(7, 6).result).toBe(aRes.rows[0].annualAvg);
    expect(ars.getCell(7, 7).formula).toBe('IF(F7="","",RANK(F7,$F$7:$F$8,0))');
    expect(ars.getCell(7, 7).result).toBe(1);
    expect(ars.getCell(7, 9).formula).toBe('IF(F7="","",IF(AND(F7>=25,K7<=10),"ជាប់","ធ្លាក់"))');
    expect(ars.getCell(7, 9).result).toBe('ជាប់');
    expect(ars.getCell(7, 12).formula).toBe('SUM(J7:K7)');
  }, 30000);

  it('writes every grouped sub-header (តែងសេចក្ដី and សរសេរតាមអាន) under អក្សរសាស្ត្រខ្មែរ with vertical alignment', async () => {
    await db.open();
    const profile: Profile = {
      teacherName: 'សុខ ដារ៉ា',
      schoolName: 'អនុវិទ្យាល័យ កំពង់',
      directorName: 'ជា សារ៉ា',
      province: 'កណ្ដាល',
      academicYear: '2026-2027',
    };
    const subjects: Subject[] = [
      { id: 'kh_essay', name: 'តែងសេចក្ដី', group: 'អក្សរសាស្ត្រខ្មែរ', maxScore: 60, order: 1 },
      { id: 'kh_dictation', name: 'សរសេរតាមអាន', group: 'អក្សរសាស្ត្រខ្មែរ', maxScore: 40, order: 2 },
      { id: 'math', name: 'គណិតវិទ្យា', maxScore: 100, order: 3 },
    ];
    const cls: SchoolClass = {
      id: 1,
      name: '8A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects,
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

    let capturedBlob: Blob | null = null;
    URL.createObjectURL = vi.fn((obj: Blob | MediaSource) => {
      capturedBlob = obj as Blob;
      return 'blob:mock';
    });

    await exportMonthlyScoreExcel({
      cls,
      students,
      profile,
      scoreConfig: DEFAULT_SCORE_CONFIG,
      sheets: [
        {
          id: '2026-11',
          title: 'បញ្ជីពិន្ទុខែវិច្ឆិកា',
          periodLabel: 'វិច្ឆិកា 2026',
          monthKey: '2026-11',
          scoresByStudent: new Map([[1, { kh_essay: 45, kh_dictation: 30, math: 80 }]]),
        },
      ],
    });

    if (!capturedBlob) throw new Error('no workbook blob captured');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await (capturedBlob as Blob).arrayBuffer());
    const sheet = wb.worksheets[0];

    expect(sheet.getCell('E4').value).toBe('អក្សរសាស្ត្រខ្មែរ');
    expect(sheet.getCell('E5').value).toBe('តែងសេចក្ដី');
    expect(sheet.getCell('E5').alignment?.textRotation).toBe(90);
    expect(sheet.getCell('F5').value).toBe('សរសេរតាមអាន');
    expect(sheet.getCell('F5').alignment?.textRotation).toBe(90);
    expect(sheet.getCell('G4').value).toBe('គណិតវិទ្យា');
    expect(sheet.getCell('G4').alignment?.textRotation).toBe(90);

    // Formula cells point at E7:G7 (total H7, avg I7, rank J7)
    expect(sheet.getCell('H7').formula).toContain('SUM(E7:G7)');
    expect(sheet.getCell('H7').result).toBe(155);
    expect(sheet.getCell('I7').formula).toContain('ROUNDDOWN(');
    expect(sheet.getCell('I7').result).toBe(38.75);
    expect(sheet.getCell('J7').formula).toBe('IF(I7="","",RANK(I7,$I$7:$I$7,0))');
    expect(sheet.getCell('J7').result).toBe(1);
  }, 15000);
});
