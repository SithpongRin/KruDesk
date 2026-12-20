// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import {
  SubjectScoreEntrySheet,
  SCORE_ENTRY_MONTHS,
  MAX_ONE_PAGE_STUDENTS,
  NAME_COL_MIN_MM,
  NAME_COL_MAX_MM,
  HEADER_MONTH_FONT_PT,
  SCORE_ENTRY_BODY_LINE_HEIGHT,
  computeSubjectScoreEntryColWidths,
  scoreEntryBodyFontPt,
} from '../SubjectScoreEntrySheet';
import { KHMER_ROW_CLEARANCE_MM } from '../FitText';
import { usePrintLayoutStore } from '../../store/usePrintLayoutStore';
import { estimateSignatureBlockHeightMm, type DocumentSignOptions } from '../DocumentSignature';
import type { Profile, SchoolClass, Student } from '../../types/domain';

const TEST_PROFILE: Profile = {
  teacherName: 'លោកគ្រូ សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ គំរូ',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

const TEST_CLASS: SchoolClass = {
  id: 1,
  name: '7A',
  gradeLevel: 7,
  academicYear: '2026-2027',
  color: '#0071e3',
  subjects: [],
  createdAt: 1,
};

function makeStudents(count: number): Student[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    classId: 1,
    order: idx + 1,
    studentId: `S-${1001 + idx}`,
    nameKm: `សិស្សគំរូទី${idx + 1}`,
    gender: idx % 2 === 0 ? 'ស្រី' : 'ប្រុស',
    dateOfBirth: '01/01/2013',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  }));
}

const BASE_SIGN: DocumentSignOptions = {
  month: '2026-12',
  lunarDate: 'ថ្ងៃអាទិត្យ ១២រោច ខែកត្តិក ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០',
  place: 'ដំណាក់ព្រីង',
  gregorianDate: '2026-12-06',
};

const MONTHS = ['វិច្ឆិកា', 'ធ្នូ', 'មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា'];

function bodyRowsOf(container: HTMLElement): HTMLTableRowElement[] {
  return Array.from(container.querySelectorAll<HTMLTableRowElement>('table tbody tr')).filter(
    (tr) => tr.querySelectorAll('td').length === 13
  );
}

describe('SubjectScoreEntrySheet (one table for the whole school year)', () => {
  afterEach(() => {
    cleanup();
    usePrintLayoutStore.setState({ fitOnePage: false });
  });

  it('uses the school-year month order November to August', () => {
    expect([...SCORE_ENTRY_MONTHS]).toEqual(MONTHS);
  });

  it.each([20, 40, 45])('renders ONE A4 portrait page with every student once for %i students', (count) => {
    const students = makeStudents(count);
    const { container } = render(
      <SubjectScoreEntrySheet cls={TEST_CLASS} students={students} profile={TEST_PROFILE} signOptions={BASE_SIGN} />
    );

    const pages = container.querySelectorAll<HTMLElement>('[data-print-page]');
    expect(pages).toHaveLength(1);
    expect(pages[0].style.width).toBe('210mm');
    expect(pages[0].style.height).toBe('297mm');
    expect(pages[0].dataset.canFitOnePage).toBeUndefined();

    const rows = bodyRowsOf(container);
    expect(rows.map((tr) => tr.querySelectorAll('td')[1].textContent?.trim())).toEqual(
      students.map((s) => s.nameKm)
    );
  });

  it('has the columns ល.រ | name | វិច្ឆិកា…សីហា | ផ្សេងៗ with empty month cells and a single list', () => {
    const students = makeStudents(40);
    const { container } = render(
      <SubjectScoreEntrySheet
        cls={TEST_CLASS}
        students={students}
        profile={TEST_PROFILE}
        signOptions={{
          ...BASE_SIGN,
          teacherSignature: { dataUrl: 'data:image/png;base64,AAAA', width: 20, height: 10 },
        }}
      />
    );

    const headRow = container.querySelector('table:last-of-type thead tr, thead tr:last-child');
    const ths = Array.from(container.querySelectorAll('table.table-fixed thead th'));
    expect(ths).toHaveLength(13);
    expect(ths[0].textContent).toBe('ល.រ');
    expect(ths[1].textContent).toBe('គោត្តនាម និងនាម');
    expect(ths.slice(2, 12).map((th) => th.textContent?.trim())).toEqual(MONTHS);
    expect(ths[12].textContent).toBe('ផ្សេងៗ');
    expect(headRow).not.toBeNull();

    const text = container.textContent ?? '';
    expect(text).toContain('ព្រះរាជាណាចក្រកម្ពុជា');
    expect(container.querySelector('h2')?.textContent).toBe(`បញ្ជីពិន្ទុសិស្សថ្នាក់ទី ${TEST_CLASS.name}`);
    expect(text).toContain('ឆ្នាំសិក្សា ២០២៦ - ២០២៧');
    expect(text).toContain('មុខវិជ្ជា៖ ……………………………');
    expect(text).toContain('គ្រូមុខវិជ្ជា');
    expect(text).not.toContain(TEST_PROFILE.teacherName);
    expect(container.querySelector('[data-teacher-signature]')).toBeNull();

    const rows = bodyRowsOf(container);
    expect(rows).toHaveLength(40);
    rows.forEach((tr, i) => {
      const cells = tr.querySelectorAll('td');
      expect(cells[0].textContent).toBe(String(i + 1));
      for (let c = 2; c < 13; c++) expect(cells[c].textContent?.trim()).toBe('');
    });
    // 40 students on one page: rows stay tall enough for Khmer subscripts at SCORE_ENTRY_BODY_LINE_HEIGHT.
    const h = parseFloat(rows[0].style.height);
    const tableFontPt = parseFloat(container.querySelector<HTMLTableElement>('table.table-fixed')!.style.fontSize);
    expect(h).toBeGreaterThanOrEqual(0.3528 * SCORE_ENTRY_BODY_LINE_HEIGHT * tableFontPt + KHMER_ROW_CLEARANCE_MM - 0.01);
    expect(h).toBeLessThan(5.0);
  });

  it('a class of up to MAX_ONE_PAGE_STUDENTS stays on one page; more goes onto a second page with the header repeated', () => {
    expect(MAX_ONE_PAGE_STUDENTS).toBe(46);
    const students = makeStudents(60);
    const { container } = render(
      <SubjectScoreEntrySheet cls={TEST_CLASS} students={students} profile={TEST_PROFILE} signOptions={BASE_SIGN} />
    );
    const pages = container.querySelectorAll<HTMLElement>('[data-print-page]');
    expect(pages.length).toBeGreaterThanOrEqual(2);
    expect(pages[0].dataset.canFitOnePage).toBe('1');
    // Every page repeats the header row; students are in one continuous numbered list.
    expect(container.querySelectorAll('table.table-fixed thead')).toHaveLength(pages.length);
    const rows = bodyRowsOf(container);
    expect(rows.map((tr) => tr.querySelectorAll('td')[0].textContent)).toEqual(
      students.map((_, i) => String(i + 1))
    );
    // Readable rows when it has to use page 2.
    expect(parseFloat(rows[0].style.height)).toBeGreaterThanOrEqual(5);
    // Signature only on the last page.
    expect(pages[0].textContent).not.toContain('គ្រូមុខវិជ្ជា');
    expect(pages[pages.length - 1].textContent).toContain('គ្រូមុខវិជ្ជា');
  });

  it('«fit to 1 page» on puts even 60 students on one page (to be scaled by fitPageToOnePage)', () => {
    usePrintLayoutStore.setState({ fitOnePage: true });
    const students = makeStudents(60);
    const { container } = render(
      <SubjectScoreEntrySheet cls={TEST_CLASS} students={students} profile={TEST_PROFILE} signOptions={BASE_SIGN} />
    );
    const pages = container.querySelectorAll<HTMLElement>('[data-print-page]');
    expect(pages).toHaveLength(1);
    expect(pages[0].querySelector('[data-fit-body]')).not.toBeNull();
    expect(bodyRowsOf(container)).toHaveLength(60);
  });

  it('prints prefilled subjectName instead of dots and excludes inactive students', () => {
    const students = [
      ...makeStudents(10),
      {
        id: 99,
        classId: 1,
        order: 11,
        studentId: 'S-9999',
        nameKm: 'សិស្សឈប់រៀន',
        gender: 'ប្រុស' as const,
        dateOfBirth: '01/01/2013',
        status: 'dropped' as const,
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    const { container } = render(
      <SubjectScoreEntrySheet
        cls={TEST_CLASS}
        students={students}
        profile={TEST_PROFILE}
        signOptions={BASE_SIGN}
        subjectName="គណិតវិទ្យា"
        useKhmerDigits
      />
    );

    const text = container.textContent ?? '';
    expect(text).toContain('មុខវិជ្ជា៖ គណិតវិទ្យា');
    expect(text).not.toContain('មុខវិជ្ជា៖ ……………………………');
    expect(text).not.toContain('សិស្សឈប់រៀន');
  });

  it('fits the name column to the longest name plus margin and gives freed space to the 10 score columns', () => {
    const shortStudents: Student[] = [
      { ...makeStudents(1)[0], nameKm: 'សុខ ដារ៉ា' },
      { ...makeStudents(1)[0], id: 2, order: 2, nameKm: 'ចាន់ សុភា' },
    ];
    const mediumStudents: Student[] = [
      { ...makeStudents(1)[0], nameKm: 'សុខ ដារ៉ា' },
      { ...makeStudents(1)[0], id: 2, order: 2, nameKm: 'អ៊ុង ចន្ទ្រាវឌ្ឍនៈវិបុល' },
    ];
    const veryLongStudents: Student[] = [
      {
        ...makeStudents(1)[0],
        nameKm: 'សម្តេចអគ្គមហាសេនាបតីតេជោ ហ៊ុន សែន នាយករដ្ឋមន្ត្រីនៃព្រះរាជាណាចក្រកម្ពុជា',
      },
    ];

    const shortWidths = computeSubjectScoreEntryColWidths(shortStudents, 9);
    const mediumWidths = computeSubjectScoreEntryColWidths(mediumStudents, 9);
    const longWidths = computeSubjectScoreEntryColWidths(veryLongStudents, 9);

    // Short names shrink well below the old 46mm hardcoded width (clamped at header minimum)
    expect(shortWidths.nameColMm).toBe(NAME_COL_MIN_MM);
    expect(shortWidths.nameColMm).toBeLessThan(46);
    // Freed width goes to the 10 score columns (> 10.5mm)
    expect(shortWidths.monthColMm).toBeGreaterThan(10.5);

    // Medium-long name widens the name column and narrows the score columns accordingly
    expect(mediumWidths.nameColMm).toBeGreaterThan(shortWidths.nameColMm);
    expect(mediumWidths.nameColMm).toBeLessThan(46);
    expect(mediumWidths.monthColMm).toBeLessThan(shortWidths.monthColMm);
    expect(mediumWidths.monthColMm).toBeGreaterThan(10.5);

    // Very long name caps at NAME_COL_MAX_MM
    expect(longWidths.nameColMm).toBe(NAME_COL_MAX_MM);

    // Total width across all columns always equals 190mm (210mm A4 - 20mm horizontal padding)
    for (const w of [shortWidths, mediumWidths, longWidths]) {
      const total = w.noColMm + w.nameColMm + w.monthColMm * 10 + w.noteColMm;
      expect(total).toBeCloseTo(190, 1);
    }

    // Rendered <colgroup> reflects the computed widths and keeps names single-line (no wrapping)
    const { container } = render(
      <SubjectScoreEntrySheet
        cls={TEST_CLASS}
        students={shortStudents}
        profile={TEST_PROFILE}
        signOptions={BASE_SIGN}
      />
    );
    const cols = Array.from(container.querySelectorAll<HTMLTableColElement>('table.table-fixed colgroup col'));
    expect(cols).toHaveLength(13);
    expect(cols[1].style.width).toBe(`${shortWidths.nameColMm}mm`);
    expect(cols[2].style.width).toBe(`${shortWidths.monthColMm}mm`);
    expect(cols[11].style.width).toBe(`${shortWidths.monthColMm}mm`);

    const nameSpans = Array.from(container.querySelectorAll<HTMLElement>('table.table-fixed tbody tr td:nth-child(2) span'));
    expect(nameSpans).toHaveLength(2);
    for (const span of nameSpans) {
      expect(span.style.whiteSpace).toBe('nowrap');
    }
  });

  it('uses larger readable fonts for names, row numbers, and vertical month headers while keeping 39 students on 1 page', () => {
    const students39 = makeStudents(39);
    const { container } = render(
      <SubjectScoreEntrySheet
        cls={TEST_CLASS}
        students={students39}
        profile={TEST_PROFILE}
        signOptions={BASE_SIGN}
      />
    );

    const pages = container.querySelectorAll<HTMLElement>('[data-print-page]');
    expect(pages).toHaveLength(1);
    expect(bodyRowsOf(container)).toHaveLength(39);

    const table = container.querySelector<HTMLTableElement>('table.table-fixed')!;
    const tableFontPt = parseFloat(table.style.fontSize);
    expect(tableFontPt).toBeGreaterThanOrEqual(8.0);

    const firstNameSpan = container.querySelector<HTMLElement>('table.table-fixed tbody tr td:nth-child(2) span')!;
    expect(parseFloat(firstNameSpan.style.fontSize)).toBeGreaterThanOrEqual(8.0);

    const rotatedHeaderDiv = container.querySelector<HTMLElement>('[data-month-header] > div > div')!;
    expect(parseFloat(rotatedHeaderDiv.style.fontSize)).toBe(HEADER_MONTH_FONT_PT);
    expect(HEADER_MONTH_FONT_PT).toBeGreaterThanOrEqual(9);
  });

  it('shows max-score legend at the page edge from class subject settings including Khmer parts', () => {
    const clsWithSubjects: SchoolClass = {
      ...TEST_CLASS,
      subjects: [
        { id: 'kh1', name: 'សរសេរតាមអាន', group: 'ខ្មែរ', maxScore: 50, order: 1 },
        { id: 'kh2', name: 'តែងសេចក្ដី', group: 'ខ្មែរ', maxScore: 50, order: 2 },
        { id: 'math', name: 'គណិតវិទ្យា', maxScore: 100, order: 3 },
        { id: 'phys', name: 'រូបវិទ្យា', maxScore: 50, order: 4 },
        { id: 'off', name: 'មុខវិជ្ជាបិទ', maxScore: 30, order: 5, isActive: false },
      ],
    };

    const { container } = render(
      <SubjectScoreEntrySheet
        cls={clsWithSubjects}
        students={makeStudents(39)}
        profile={TEST_PROFILE}
        signOptions={BASE_SIGN}
        useKhmerDigits
      />
    );

    const legend = container.querySelector('[data-max-score-legend]');
    expect(legend).not.toBeNull();
    const text = legend!.textContent ?? '';
    expect(text).toContain('ខ្មែរ៖ សរសេរតាមអាន ៥០ · តែងសេចក្ដី ៥០');
    expect(text).toContain('គណិតវិទ្យា៖ ១០០');
    expect(text).toContain('រូបវិទ្យា៖ ៥០');
    expect(text).not.toContain('មុខវិជ្ជាបិទ');
  });

  it.each([39, 45])(
    'gives %i-student rows enough height for Khmer marks and fits all rows plus footer inside A4 (297mm)',
    (count) => {
      const clsWithSubjects: SchoolClass = {
        ...TEST_CLASS,
        subjects: [
          { id: 'kh1', name: 'សរសេរតាមអាន', group: 'ខ្មែរ', maxScore: 50, order: 1 },
          { id: 'kh2', name: 'តែងសេចក្ដី', group: 'ខ្មែរ', maxScore: 50, order: 2 },
          { id: 'math', name: 'គណិតវិទ្យា', maxScore: 100, order: 3 },
          { id: 'phys', name: 'រូបវិទ្យា', maxScore: 50, order: 4 },
        ],
      };
      const students = makeStudents(count).map((s, idx) =>
        idx === 0 ? { ...s, nameKm: 'ស៊ឹម ស្រីលក្ខណ៍' } : idx === 1 ? { ...s, nameKm: 'ស្រ៊ុន ស្រីពេជ្រ' } : s
      );

      const { container } = render(
        <SubjectScoreEntrySheet
          cls={clsWithSubjects}
          students={students}
          profile={TEST_PROFILE}
          signOptions={BASE_SIGN}
        />
      );

      const pages = container.querySelectorAll<HTMLElement>('[data-print-page]');
      expect(pages).toHaveLength(1);

      const rows = bodyRowsOf(container);
      expect(rows).toHaveLength(count);

      const rowMm = parseFloat(rows[0].style.height);
      const table = container.querySelector<HTMLTableElement>('table.table-fixed')!;
      const fontPt = parseFloat(table.style.fontSize);
      expect(fontPt).toBe(scoreEntryBodyFontPt(rowMm));
      expect(fontPt).toBeGreaterThanOrEqual(count === 39 ? 9.5 : 8.5);
      expect(rowMm).toBeGreaterThanOrEqual(0.3528 * SCORE_ENTRY_BODY_LINE_HEIGHT * fontPt + KHMER_ROW_CLEARANCE_MM - 0.01);

      const nameSpan = rows[0].querySelector<HTMLElement>('td:nth-child(2) span')!;
      expect(parseFloat(nameSpan.style.lineHeight)).toBe(SCORE_ENTRY_BODY_LINE_HEIGHT);
      expect(nameSpan.style.overflow).not.toBe('hidden');

      // Verify total A4 portrait content bottom stays <= 291mm (leaving >= 6mm bottom padding):
      // 6mm top padding + ~41mm header/title/subject + 13.5mm thead + rows + 0.5mm + signature + ~9mm legend.
      const sigHeightMm = estimateSignatureBlockHeightMm({ gapMm: 6, fontSizePt: 9, ptMm: 0 });
      const totalEstimatedMm = 6 + 41 + 13.5 + count * rowMm + 0.5 + sigHeightMm + 9;
      expect(totalEstimatedMm).toBeLessThanOrEqual(291);

      expect(container.querySelector('[data-max-score-legend]')).not.toBeNull();
      expect(container.textContent).toContain('គ្រូមុខវិជ្ជា');
    }
  );
});
