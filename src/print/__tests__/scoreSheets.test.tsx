// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MonthlyScoreSheet } from '../MonthlyScoreSheet';
import { SemesterSheet } from '../SemesterSheet';
import { AttendanceSheet } from '../AttendanceSheet';
import { StudentListSheet } from '../StudentListSheet';
import { RosterSheet } from '../RosterSheet';
import { KHMER_LINE_HEIGHT, KHMER_LINE_HEIGHT_SIEMREAP, khmerRowHeightMm } from '../FitText';
import { createGrade9Subjects } from '../../db/presets';
import {
  collapseGroupedSubjects,
  isSubjectActive,
  sortSubjects,
  type SemesterStudentSummary,
} from '../../lib/grading';
import {
  DEFAULT_ATTENDANCE_CONFIG,
  DEFAULT_SCORE_CONFIG,
  type Profile,
  type SchoolClass,
  type Student,
} from '../../types/domain';

const TEST_PROFILE: Profile = {
  teacherName: 'លោកគ្រូ សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ គំរូ',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

function makeClass(): SchoolClass {
  return {
    id: 1,
    name: '8A',
    gradeLevel: 8,
    academicYear: '2026-2027',
    color: '#0071e3',
    subjects: createGrade9Subjects(),
    createdAt: 1,
  };
}

function makeStudents(count: number): Student[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    classId: 1,
    order: idx + 1,
    studentId: `S-${1001 + idx}`,
    nameKm: `សិស្សគំរូ ទី${idx + 1}`,
    gender: idx % 2 === 0 ? 'ស្រី' : 'ប្រុស',
    dateOfBirth: '01/01/2013',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  }));
}

describe('MonthlyScoreSheet & SemesterSheet active subject filtering and layout', () => {
  afterEach(() => {
    cleanup();
  });

  it('MonthlyScoreSheet renders ONLY active subjects, centers លេខរៀងមុខវិជ្ជា, hides duplicate periodLabel in header, and keeps signature right below the table', () => {
    const cls = makeClass();
    const students = makeStudents(39);
    const activeSubjects = sortSubjects(cls.subjects).filter(isSubjectActive);
    const inactiveSubjects = cls.subjects.filter((s) => !isSubjectActive(s));
    expect(inactiveSubjects.length).toBeGreaterThan(0);

    const { container } = render(
      <MonthlyScoreSheet
        cls={cls}
        students={students}
        profile={TEST_PROFILE}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        sheets={[
          {
            id: '2026-11',
            title: 'បញ្ជីពិន្ទុខែវិច្ឆិកា',
            periodLabel: 'ខែ វិច្ឆិកា ឆ្នាំ 2026',
            monthKey: '2026-11',
            scoresByStudent: new Map(),
          },
        ]}
      />
    );

    const pageEl = container.querySelector('[data-print-page]') as HTMLElement;
    expect(pageEl).toBeTruthy();
    // Signature must NOT be pushed to the bottom margin with space-between
    expect(pageEl.style.justifyContent).not.toBe('space-between');

    const text = container.textContent ?? '';
    expect(text).toContain('បញ្ជីពិន្ទុខែវិច្ឆិកា');
    expect(text).not.toContain('ខែ វិច្ឆិកា ឆ្នាំ 2026');
    for (const active of activeSubjects) {
      expect(text).toContain(active.name);
    }
    for (const inactive of inactiveSubjects) {
      expect(text).not.toContain(inactive.name);
    }

    // លេខរៀងមុខវិជ្ជា cell is centered
    const colNumLabel = Array.from(container.querySelectorAll('th')).find((th) =>
      th.textContent?.includes('លេខរៀងមុខវិជ្ជា')
    );
    expect(colNumLabel?.className).toContain('text-center');

    // Score table should have 4 leading cols + activeSubjects.length + 4 summary cols
    const bodyRows = container.querySelectorAll('table.w-full tbody tr');
    expect(bodyRows.length).toBe(39);
    const firstRowCells = bodyRows[0].querySelectorAll('td');
    expect(firstRowCells.length).toBe(4 + activeSubjects.length + 4);

    // Readable table font size (>= 7.5pt for 39 rows on landscape)
    const table = container.querySelector('table.w-full') as HTMLElement;
    expect(parseFloat(table.style.fontSize)).toBeGreaterThanOrEqual(7.5);

    // Signature block font size >= 9.5pt
    const sigGrid = Array.from(container.querySelectorAll('div')).find((el) =>
      el.style.gridTemplateColumns.includes('1fr auto 1fr')
    ) as HTMLElement | undefined;
    expect(sigGrid).toBeTruthy();
    expect(parseFloat(sigGrid!.style.fontSize)).toBeGreaterThanOrEqual(9.5);
  });

  it('prints rank cells in red on the landscape MonthlyScoreSheet and on the SemesterSheet (subject, semester and annual ranks)', () => {
    const cls = makeClass();
    const activeSubjects = sortSubjects(cls.subjects).filter(isSubjectActive);

    // Landscape score sheet (the default orientation): the «ចំណាត់ថ្នាក់» header stays
    // black like the other headers — only the rank numbers under it are red.
    const scoreStudents = makeStudents(1);
    const { container: scoreContainer, unmount: unmountScore } = render(
      <MonthlyScoreSheet
        cls={cls}
        students={scoreStudents}
        profile={TEST_PROFILE}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        sheets={[
          {
            id: '2026-11',
            title: 'បញ្ជីពិន្ទុខែវិច្ឆិកា',
            periodLabel: 'ខែ វិច្ឆិកា ឆ្នាំ 2026',
            monthKey: '2026-11',
            scoresByStudent: new Map([
              [scoreStudents[0].id!, Object.fromEntries(activeSubjects.map((s) => [s.id, 40]))],
            ]),
          },
        ]}
      />
    );
    const scoreTable = scoreContainer.querySelector('table.w-full') as HTMLElement;
    const landscapeRankTh = Array.from(scoreTable.querySelectorAll('thead th')).find((th) =>
      th.textContent?.includes('ចំណាត់ថ្នាក់')
    );
    expect(landscapeRankTh).toBeTruthy();
    expect(landscapeRankTh?.className).not.toContain('text-[#c62828]');
    expect(landscapeRankTh?.className).not.toContain('bg-[#fde1e1]');
    const scoreRowCells = scoreTable.querySelectorAll('tbody tr:first-child td');
    const landscapeRankCell = scoreRowCells[scoreRowCells.length - 2];
    expect(landscapeRankCell.textContent).toBe('1');
    expect(landscapeRankCell.className).toContain('text-[#d32f2f]');
    unmountScore();

    // Semester sheet (A4, two pages): subject «ច», semester and annual rank cells are red.
    const students = makeStudents(12);
    const activeCollapsed = collapseGroupedSubjects(cls.subjects.filter(isSubjectActive));
    const subj = activeCollapsed[0];
    const summaries: SemesterStudentSummary[] = students.map((student) => ({
      student,
      sem1ExamScores: {},
      sem1SubjectRanks: { [subj.id]: 1 },
      sem1ExamTotal: null,
      sem1MonthlySum: null,
      sem1MonthlyAvg: null,
      sem1ExamAvg: null,
      sem1Total: null,
      sem1Avg: null,
      sem1Rank: 1,
      sem1Grade: null,
      sem2ExamScores: {},
      sem2SubjectRanks: { [subj.id]: 2 },
      sem2ExamTotal: null,
      sem2MonthlySum: null,
      sem2MonthlyAvg: null,
      sem2ExamAvg: null,
      sem2Total: null,
      sem2Avg: null,
      sem2Rank: 2,
      sem2Grade: null,
      annualAvg: null,
      annualRank: 3,
      annualPassed: null,
      annualGrade: null,
    }));

    const { container } = render(
      <SemesterSheet
        cls={cls}
        profile={TEST_PROFILE}
        summaries={summaries}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        paperSize="A4"
      />
    );
    const pages = Array.from(container.querySelectorAll('[data-print-page]')) as HTMLElement[];
    expect(pages.length).toBe(2);

    const redCells = (row: Element) =>
      Array.from(row.querySelectorAll('td')).filter((td) =>
        td.className.includes('text-[#dc2626]')
      );

    // Page 1 (semester 1): every subject «ច» cell + the semester 1 rank cell carry the red style;
    // only the one subject rank and the sem1 rank have a value here.
    const p1Red = redCells(pages[0].querySelector('table.w-full tbody tr:first-child')!);
    expect(p1Red.length).toBe(activeCollapsed.length + 1);
    expect(p1Red.map((td) => td.textContent).filter((t) => t !== '')).toEqual(['1', '1']);

    // Page 2 (semester 2 + annual): subject «ច» cells + semester 2 rank + annual rank.
    const p2Red = redCells(pages[1].querySelector('table.w-full tbody tr:first-child')!);
    expect(p2Red.length).toBe(activeCollapsed.length + 2);
    expect(p2Red.map((td) => td.textContent).filter((t) => t !== '')).toEqual(['2', '2', '3']);
  });

  it('keeps Khmer student names inside their rows (tall enough line box on all print score/attendance tables)', () => {
    const cls = makeClass();
    const nameSpan = (root: ParentNode, name: string) =>
      Array.from(root.querySelectorAll('table.w-full tbody span')).find(
        (el) => el.textContent === name
      ) as HTMLElement | undefined;

    // Monthly score sheet, landscape, 45 students (dense tier, 7pt): the class no longer fits
    // on one page, and every row is at least one Khmer line box tall.
    const students45 = makeStudents(45);
    const m45 = render(
      <MonthlyScoreSheet
        cls={cls}
        students={students45}
        profile={TEST_PROFILE}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        sheets={[
          {
            id: '2026-11',
            title: 'បញ្ជីពិន្ទុខែវិច្ឆិកា',
            periodLabel: 'ខែ វិច្ឆិកា ឆ្នាំ 2026',
            monthKey: '2026-11',
            scoresByStudent: new Map(),
          },
        ]}
      />
    );
    expect(m45.container.querySelectorAll('[data-print-page]').length).toBeGreaterThan(1);
    const firstRow = m45.container.querySelector('table.w-full tbody tr') as HTMLElement;
    expect(parseFloat(firstRow.style.height)).toBeGreaterThanOrEqual(khmerRowHeightMm(7.0));
    const firstNameSpan = nameSpan(m45.container, 'សិស្សគំរូ ទី1');
    expect(firstNameSpan?.style.lineHeight).toBe(String(KHMER_LINE_HEIGHT));
    // Column-number header row («លេខរៀងមុខវិជ្ជា») is tall enough for its Khmer text too.
    const colNumLabel = Array.from(m45.container.querySelectorAll('thead th')).find((th) =>
      th.textContent?.includes('លេខរៀងមុខវិជ្ជា')
    );
    expect(parseFloat((colNumLabel?.closest('tr') as HTMLElement).style.height)).toBeGreaterThanOrEqual(
      khmerRowHeightMm(7.0)
    );
    m45.unmount();

    // Monthly score sheet, portrait, 42 students (Siemreap 6.9pt, 1.8 line-height): stays 1 page.
    const students42 = makeStudents(42);
    const mPortrait = render(
      <MonthlyScoreSheet
        cls={cls}
        students={students42}
        profile={TEST_PROFILE}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        orientation="portrait"
        sheets={[
          {
            id: '2026-11',
            title: 'បញ្ជីពិន្ទុខែវិច្ឆិកា',
            periodLabel: 'ខែ វិច្ឆិកា ឆ្នាំ 2026',
            monthKey: '2026-11',
            scoresByStudent: new Map(),
          },
        ]}
      />
    );
    expect(mPortrait.container.querySelectorAll('[data-print-page]').length).toBe(1);
    const pRow = mPortrait.container.querySelector('table.w-full tbody tr') as HTMLElement;
    expect(parseFloat(pRow.style.height)).toBeGreaterThanOrEqual(
      khmerRowHeightMm(6.9, { lineHeight: KHMER_LINE_HEIGHT_SIEMREAP })
    );
    expect(nameSpan(mPortrait.container, 'សិស្សគំរូ ទី1')?.style.lineHeight).toBe(
      String(KHMER_LINE_HEIGHT_SIEMREAP)
    );
    mPortrait.unmount();

    // Semester sheet A4, 40 students (dense 7pt): rows tall enough, names line-height 1.6.
    const makeSummaries = (students: Student[]): SemesterStudentSummary[] =>
      students.map((student) => ({
        student,
        sem1ExamScores: {},
        sem1SubjectRanks: {},
        sem1ExamTotal: null,
        sem1MonthlySum: null,
        sem1MonthlyAvg: null,
        sem1ExamAvg: null,
        sem1Total: null,
        sem1Avg: null,
        sem1Rank: null,
        sem1Grade: null,
        sem2ExamScores: {},
        sem2SubjectRanks: {},
        sem2ExamTotal: null,
        sem2MonthlySum: null,
        sem2MonthlyAvg: null,
        sem2ExamAvg: null,
        sem2Total: null,
        sem2Avg: null,
        sem2Rank: null,
        sem2Grade: null,
        annualAvg: null,
        annualRank: null,
        annualPassed: null,
        annualGrade: null,
      }));
    const sem = render(
      <SemesterSheet
        cls={cls}
        profile={TEST_PROFILE}
        summaries={makeSummaries(makeStudents(40))}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        paperSize="A4"
      />
    );
    const semRow = sem.container.querySelector('table.w-full tbody tr') as HTMLElement;
    expect(parseFloat(semRow.style.height)).toBeGreaterThanOrEqual(khmerRowHeightMm(7.0));
    expect(nameSpan(sem.container, 'សិស្សគំរូ ទី1')?.style.lineHeight).toBe(
      String(KHMER_LINE_HEIGHT)
    );
    sem.unmount();

    // Semester sheet A3, 40 students (7.5pt dense).
    const semA3 = render(
      <SemesterSheet
        cls={cls}
        profile={TEST_PROFILE}
        summaries={makeSummaries(makeStudents(40))}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        paperSize="A3"
      />
    );
    expect(semA3.container.querySelectorAll('[data-print-page]').length).toBe(1);
    const a3Row = semA3.container.querySelector('table.w-full tbody tr') as HTMLElement;
    expect(parseFloat(a3Row.style.height)).toBeGreaterThanOrEqual(khmerRowHeightMm(7.5));
    semA3.unmount();

    // Attendance sheet, 42 students (dense 7pt).
    const att = render(
      <AttendanceSheet
        cls={cls}
        students={makeStudents(42)}
        profile={TEST_PROFILE}
        attendanceConfig={DEFAULT_ATTENDANCE_CONFIG}
        holidayDates={new Set()}
        todayKey="2026-11-21"
        monthsData={[{ month: '2026-11', lookup: new Map(), takenDates: new Set(['2026-11-02']) }]}
      />
    );
    const attRow = att.container.querySelector('table.w-full tbody tr') as HTMLElement;
    expect(parseFloat(attRow.style.height)).toBeGreaterThanOrEqual(khmerRowHeightMm(7.0));
    expect(nameSpan(att.container, 'សិស្សគំរូ ទី1')?.style.lineHeight).toBe(
      String(KHMER_LINE_HEIGHT)
    );
    att.unmount();
  });

  it('SemesterSheet renders ONLY active collapsed subjects and does not push signature to bottom edge', () => {
    const cls = makeClass();
    const students = makeStudents(12);
    const activeCollapsed = collapseGroupedSubjects(cls.subjects.filter(isSubjectActive));
    const inactiveSubjects = cls.subjects.filter((s) => !isSubjectActive(s));

    const summaries: SemesterStudentSummary[] = students.map((student) => ({
      student,
      sem1ExamScores: {},
      sem1SubjectRanks: {},
      sem1ExamTotal: null,
      sem1MonthlySum: null,
      sem1MonthlyAvg: null,
      sem1ExamAvg: null,
      sem1Total: null,
      sem1Avg: null,
      sem1Rank: null,
      sem1Grade: null,
      sem2ExamScores: {},
      sem2SubjectRanks: {},
      sem2ExamTotal: null,
      sem2MonthlySum: null,
      sem2MonthlyAvg: null,
      sem2ExamAvg: null,
      sem2Total: null,
      sem2Avg: null,
      sem2Rank: null,
      sem2Grade: null,
      annualAvg: null,
      annualRank: null,
      annualPassed: null,
      annualGrade: null,
    }));

    const { container } = render(
      <SemesterSheet
        cls={cls}
        profile={TEST_PROFILE}
        summaries={summaries}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        paperSize="A4"
      />
    );

    const pages = Array.from(container.querySelectorAll('[data-print-page]')) as HTMLElement[];
    expect(pages.length).toBe(2);
    for (const page of pages) {
      expect(page.style.justifyContent).not.toBe('space-between');
    }

    const text = container.textContent ?? '';
    for (const active of activeCollapsed) {
      expect(text).toContain(active.name);
    }
    for (const inactive of inactiveSubjects) {
      expect(text).not.toContain(inactive.name);
    }

    // Page 1 row cells: 3 student cols + activeCollapsed.length * 2 + 5 sem1 summary cols
    const p1RowCells = pages[0].querySelectorAll('table.w-full tbody tr:first-child td');
    expect(p1RowCells.length).toBe(3 + activeCollapsed.length * 2 + 5);
  });

  it('MonthlyScoreSheet supports A4 portrait orientation (210mm x 297mm) with readable fonts and active subjects only', () => {
    const cls = makeClass();
    const students = makeStudents(39);
    const activeSubjects = sortSubjects(cls.subjects).filter(isSubjectActive);

    const { container } = render(
      <MonthlyScoreSheet
        cls={cls}
        students={students}
        profile={TEST_PROFILE}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        orientation="portrait"
        sheets={[
          {
            id: '2026-11',
            title: 'បញ្ជីពិន្ទុប្រចាំខែ',
            periodLabel: 'ខែ វិច្ឆិកា ឆ្នាំ 2026',
            monthKey: '2026-11',
            scoresByStudent: new Map(),
          },
        ]}
      />
    );

    const pageEl = container.querySelector('[data-print-page]') as HTMLElement;
    expect(pageEl).toBeTruthy();
    expect(pageEl.style.width).toBe('210mm');
    expect(pageEl.style.height).toBe('297mm');
    expect(pageEl.style.justifyContent).not.toBe('space-between');

    const firstRowCells = container.querySelectorAll('table.w-full tbody tr:first-child td');
    expect(firstRowCells.length).toBe(4 + activeSubjects.length + 4);
  });

  it('portrait MonthlyScoreSheet matches the teacher sample: Siemreap title line, single-line IDs, light-blue header, red rank column', () => {
    const cls = makeClass();
    const students = makeStudents(39).map((st, idx) => ({
      ...st,
      studentId: `K D L -2026-${1161 + idx}`,
    }));

    const { container } = render(
      <MonthlyScoreSheet
        cls={cls}
        students={students}
        profile={TEST_PROFILE}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        orientation="portrait"
        sheets={[
          {
            id: '2026-12',
            title: 'បញ្ជីពិន្ទុខែធ្នូ',
            periodLabel: 'ខែ ធ្នូ ឆ្នាំ 2026',
            monthKey: '2026-12',
            scoresByStudent: new Map(),
          },
        ]}
      />
    );

    const pageEl = container.querySelector('[data-print-page]') as HTMLElement;
    expect(pageEl.style.fontFamily).toContain('Siemreap');

    // One Moul header line: school · class · month title · academic year, plus the right-hand count box.
    const text = pageEl.textContent ?? '';
    expect(text).toContain(TEST_PROFILE.schoolName);
    expect(text).toContain('ថ្នាក់ទី 8A');
    expect(text).toContain('បញ្ជីពិន្ទុខែធ្នូ');
    expect(text).toContain('ឆ្នាំសិក្សា 2026-2027');
    expect(text).toContain('ប្រុស');
    expect(text).toContain('ស្រី');
    expect(text).toContain('សរុប');

    // Score table: dark outer frame, light blue header, red rank header cell.
    const table = pageEl.querySelector('table.w-full') as HTMLElement;
    expect(table.style.border).toContain('1.5px solid');
    const rankTh = Array.from(table.querySelectorAll('thead th')).find((th) =>
      th.textContent?.includes('ចំណាត់ថ្នាក់')
    );
    expect(rankTh?.className).toContain('bg-[#fde1e1]');
    expect(rankTh?.className).toContain('text-[#c62828]');

    // Body row: full student ID on one line (no monospace), rank number in red.
    const firstRow = table.querySelectorAll('tbody tr')[0];
    const cells = firstRow.querySelectorAll('td');
    expect(cells[1].textContent).toBe('K D L -2026-1161');
    expect(cells[1].className).not.toContain('font-mono');
    const rankCell = cells[cells.length - 2];
    expect(rankCell.className).toContain('text-[#d32f2f]');

    // The note header is rotated in portrait like the sample.
    const noteTh = Array.from(table.querySelectorAll('thead th')).find((th) =>
      th.textContent?.includes('សេចក្ដីផ្សេងៗ')
    );
    expect(noteTh?.querySelector('div')).toBeTruthy();
  });

  it('AttendanceSheet widens name column (44mm), puts month in title, centers footer label, and places larger signature right below table', () => {
    const cls = makeClass();
    const students = makeStudents(39);

    const { container } = render(
      <AttendanceSheet
        cls={cls}
        students={students}
        profile={TEST_PROFILE}
        attendanceConfig={DEFAULT_ATTENDANCE_CONFIG}
        holidayDates={new Set()}
        todayKey="2026-11-21"
        monthsData={[
          {
            month: '2026-11',
            lookup: new Map(),
            takenDates: new Set(['2026-11-02']),
          },
        ]}
      />
    );

    const pageEl = container.querySelector('[data-print-page]') as HTMLElement;
    expect(pageEl.style.justifyContent).not.toBe('space-between');
    expect(container.textContent).toContain('បញ្ជីវត្តមានខែវិច្ឆិកា');

    const nameTh = Array.from(container.querySelectorAll('th')).find((th) =>
      th.textContent?.includes('គោត្តនាម និងនាម')
    ) as HTMLElement | undefined;
    expect(nameTh?.style.width).toBe('44mm');

    const table = container.querySelector('table.w-full') as HTMLElement;
    expect(parseFloat(table.style.fontSize)).toBeGreaterThanOrEqual(8);

    const sigGrid = Array.from(container.querySelectorAll('div')).find((el) =>
      el.style.gridTemplateColumns.includes('1fr auto 1fr')
    ) as HTMLElement | undefined;
    expect(parseFloat(sigGrid!.style.fontSize)).toBeGreaterThanOrEqual(9.5);
  });

  it('StudentListSheet and RosterSheet render readable fonts and keep signature right below the table', () => {
    const cls = makeClass();
    const students = makeStudents(10);

    const listRender = render(
      <StudentListSheet cls={cls} students={students} profile={TEST_PROFILE} />
    );
    const listPage = listRender.container.querySelector('[data-print-page]') as HTMLElement;
    expect(listPage.style.justifyContent).not.toBe('space-between');
    const listSig = Array.from(listRender.container.querySelectorAll('div')).find((el) =>
      el.style.gridTemplateColumns.includes('1fr auto 1fr')
    ) as HTMLElement | undefined;
    expect(parseFloat(listSig!.style.fontSize)).toBeGreaterThanOrEqual(10);
    cleanup();

    const rosterRender = render(
      <RosterSheet cls={cls} students={students} profile={TEST_PROFILE} />
    );
    const rosterPage = rosterRender.container.querySelector('[data-print-page]') as HTMLElement;
    expect(rosterPage.style.justifyContent).not.toBe('space-between');
    const rosterSig = Array.from(rosterRender.container.querySelectorAll('div')).find((el) =>
      el.style.gridTemplateColumns.includes('1fr auto 1fr')
    ) as HTMLElement | undefined;
    expect(parseFloat(rosterSig!.style.fontSize)).toBeGreaterThanOrEqual(10);
    // Student ID cell must never wrap onto 2 lines
    const rosterIdCell = rosterRender.container.querySelector(
      'table.w-full tbody tr:first-child td:nth-child(2)'
    );
    expect(rosterIdCell?.className).toContain('whitespace-nowrap');
  });

  it('automatically widens អត្តលេខ column on AttendanceSheet and MonthlyScoreSheet for long IDs like KDL-2026-1161', () => {
    const cls = makeClass();
    const students = makeStudents(5).map((s, idx) => ({
      ...s,
      studentId: `KDL-2026-${1161 + idx}`,
    }));

    const attRender = render(
      <AttendanceSheet
        cls={cls}
        students={students}
        profile={TEST_PROFILE}
        attendanceConfig={DEFAULT_ATTENDANCE_CONFIG}
        holidayDates={new Set()}
        todayKey="2026-11-21"
        monthsData={[{ month: '2026-11', lookup: new Map(), takenDates: new Set() }]}
      />
    );
    const attIdTh = Array.from(attRender.container.querySelectorAll('th')).find((th) =>
      th.textContent?.includes('អត្តលេខ')
    ) as HTMLElement | undefined;
    expect(attIdTh?.style.width).toBe('21.5mm');
    cleanup();

    const scoreRender = render(
      <MonthlyScoreSheet
        cls={cls}
        students={students}
        profile={TEST_PROFILE}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        sheets={[
          {
            id: '2026-11',
            title: 'បញ្ជីពិន្ទុខែវិច្ឆិកា',
            periodLabel: 'ខែ វិច្ឆិកា ឆ្នាំ 2026',
            monthKey: '2026-11',
            scoresByStudent: new Map(),
          },
        ]}
      />
    );
    const scoreIdTh = Array.from(scoreRender.container.querySelectorAll('th')).find((th) =>
      th.textContent?.includes('អត្តលេខ')
    ) as HTMLElement | undefined;
    expect(scoreIdTh?.style.width).toBe('22mm');
  });
});
