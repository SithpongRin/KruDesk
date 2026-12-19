// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { toLocalDateKey } from '../../../lib/khmerDate';
import { ScoresView } from '../ScoresView';
import * as pdfExportModule from '../../../services/pdfExport';
import type { Profile, Subject } from '../../../types/domain';

const TEST_PROFILE: Profile = {
  teacherName: 'សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ ដំណាក់ព្រីង',
  directorName: 'ជា សារ៉ា',
  academicYear: '2026-2027',
};

const TEST_SUBJECTS: Subject[] = [
  { id: 's1', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 },
  { id: 's2', name: 'រូបវិទ្យា', maxScore: 50, order: 2 },
  { id: 's3', name: 'គីមីវិទ្យា', maxScore: 50, order: 3 },
];

describe('ScoresView Excel paste, validation & persistence', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });

  afterEach(() => {
    cleanup();
  });

  it('pastes a tab-separated Excel block, rejects out-of-range values with tooltip, computes totals/ranks, and persists to IndexedDB', async () => {
    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: TEST_SUBJECTS,
      createdAt: Date.now(),
    });

    const st1 = await db.students.add({
      classId,
      order: 1,
      studentId: 'S001',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '01/01/2013',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    const st2 = await db.students.add({
      classId,
      order: 2,
      studentId: 'S002',
      nameKm: 'ចាន់ ដារ៉ា',
      gender: 'ប្រុស',
      dateOfBirth: '02/01/2013',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    const st3 = await db.students.add({
      classId,
      order: 3,
      studentId: 'S003',
      nameKm: 'នួន ពិសី',
      gender: 'ស្រី',
      dateOfBirth: '03/01/2013',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: '2026-11',
      useKhmerNumerals: false,
    });

    const { container } = render(<ScoresView profile={TEST_PROFILE} />);

    const cell00 = await waitFor(() => {
      const el = container.querySelector<HTMLInputElement>('[data-score-cell="0-0"]');
      expect(el).toBeTruthy();
      return el!;
    });

    // Paste 3x3 TSV block starting at (0,0) with invalid value 55 at (2,0) and comma+Khmer ៤០,៥ not needed here
    fireEvent.paste(cell00, {
      clipboardData: {
        getData: () => '40\t35\t50\n45\t45\t45\n55\t30\t20',
      },
    });

    const cell20 = container.querySelector<HTMLInputElement>('[data-score-cell="2-0"]')!;
    expect(cell20.value).toBe('55');
    expect(cell20.title).toContain('0 ដល់ 50');
    expect(cell20.className).toContain('ring-[#ff3b30]');

    // Verify Row 1 (125 / 41.66 truncated / Rank 2) & Row 2 (135 / 45.00 / Rank 1) in table text
    await waitFor(() => {
      expect(container.textContent).toContain('41.66');
      expect(container.textContent).toContain('45.00');
    });

    // Verify valid rows persisted to Dexie immediately after multi-cell paste, and invalid cell 55 was NOT written
    await waitFor(async () => {
      const r1 = await db.monthlyScores.get([classId, '2026-11', st1]);
      const r2 = await db.monthlyScores.get([classId, '2026-11', st2]);
      const r3 = await db.monthlyScores.get([classId, '2026-11', st3]);
      expect(r1?.scores).toEqual({ s1: 40, s2: 35, s3: 50 });
      expect(r2?.scores).toEqual({ s1: 45, s2: 45, s3: 45 });
      expect(r3?.scores.s1).toBeUndefined();
      expect(r3?.scores.s2).toBe(30);
      expect(r3?.scores.s3).toBe(20);
    });
  });

  it('shows បោះពុម្ព button on monthly/exam/semester tabs, hides on subjects tab, and prints via PrintPortal (A4 landscape)', async () => {
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});
    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: TEST_SUBJECTS,
      createdAt: Date.now(),
    });
    await db.students.add({
      classId,
      order: 1,
      studentId: 'S001',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '01/01/2013',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: '2026-11',
      useKhmerNumerals: false,
    });

    render(<ScoresView profile={TEST_PROFILE} />);
    const printBtn = await screen.findByRole('button', { name: 'បោះពុម្ព' }, { timeout: 5000 });
    await waitFor(() => expect((printBtn as HTMLInputElement).disabled).toBe(false));
    fireEvent.click(printBtn);

    const dialog = await screen.findByRole('dialog');
    const dateInput = within(dialog).getByLabelText('កាលបរិច្ឆេទសុរិយគតិ') as HTMLButtonElement;
    expect(dateInput.dataset.value).toBe(toLocalDateKey());
    fireEvent.change(within(dialog).getByLabelText('ទីកន្លែង'), { target: { value: 'ភ្នំពេញ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'បោះពុម្ព' }));

    await waitFor(() => expect(printMock).toHaveBeenCalledTimes(1));
    expect(document.body.classList.contains('krudesk-printing')).toBe(true);
    expect(screen.getByTestId('print-portal')).toBeTruthy();
    expect(within(screen.getByTestId('print-portal')).getAllByText(/ភ្នំពេញ/).length).toBeGreaterThan(0);
    expect(document.getElementById('krudesk-dynamic-print-page-style')?.textContent).toContain(
      'size: A4 landscape'
    );

    window.dispatchEvent(new Event('afterprint'));
    await waitFor(() => {
      expect(document.body.classList.contains('krudesk-printing')).toBe(false);
      expect(screen.queryByTestId('print-portal')).toBeNull();
    });

    // Hidden on subjects tab
    fireEvent.click(screen.getByRole('button', { name: 'មុខវិជ្ជា' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'បោះពុម្ព' })).toBeNull();
    });
    printMock.mockRestore();
  });

  it('downloads the monthly score list as an A4 portrait PDF via the «ទាញយក PDF» button', async () => {
    let capturedNodes: HTMLElement[] = [];
    let capturedOptions: Record<string, unknown> = {};
    const pdfSpy = vi
      .spyOn(pdfExportModule, 'exportPrintNodesToPdf')
      .mockImplementation(async (nodes, options) => {
        capturedNodes = nodes;
        capturedOptions = options as unknown as Record<string, unknown>;
        return new Uint8Array([1, 2, 3]);
      });

    const classId = await db.classes.add({
      name: '7A',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: TEST_SUBJECTS,
      createdAt: Date.now(),
    });
    await db.students.add({
      classId,
      order: 1,
      studentId: 'K D L -2026-1161',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '01/01/2013',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: '2026-11',
      useKhmerNumerals: false,
    });

    render(<ScoresView profile={TEST_PROFILE} />);
    const pdfBtn = await screen.findByRole('button', { name: 'ទាញយក PDF' }, { timeout: 5000 });
    await waitFor(() => expect((pdfBtn as HTMLInputElement).disabled).toBe(false));
    fireEvent.click(pdfBtn);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/PDF/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'បង្កើតឯកសារ' }));

    await waitFor(() => expect(pdfSpy).toHaveBeenCalledTimes(1));
    expect(capturedOptions.orientation).toBe('portrait');
    expect(capturedOptions.pageSize).toBe('A4');

    const pageEl = capturedNodes[0];
    expect(pageEl.style.width).toBe('210mm');
    expect(pageEl.style.height).toBe('297mm');
    expect(pageEl.style.fontFamily).toContain('Siemreap');
    expect(pageEl.textContent).toContain('បញ្ជីពិន្ទុខែវិច្ឆិកា');
    expect(pageEl.textContent).toContain('កែវ ម៉ាលី');
    expect(pageEl.textContent).toContain('K D L -2026-1161');

    pdfSpy.mockRestore();
  });

  it('shows rank columns in red (#ff3b30) on the monthly grid and the semester/annual table, matching the results page', async () => {
    const classId = await db.classes.add({
      name: '7A',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: TEST_SUBJECTS,
      createdAt: Date.now(),
    });
    const studentRef = await db.students.add({
      classId,
      order: 1,
      studentId: 'S001',
      nameKm: 'កែវ ម៉ាលី',
      gender: 'ស្រី',
      dateOfBirth: '01/01/2013',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });
    await db.monthlyScores.bulkPut([
      { classId, studentRef, month: '2026-11', scores: { s1: 40, s2: 40, s3: 40 } },
      { classId, studentRef, month: '2027-03', scores: { s1: 45, s2: 45, s3: 45 } },
    ]);
    await db.semesterExams.bulkPut([
      { classId, studentRef, semester: 1, scores: { s1: 40, s2: 40, s3: 40 } },
      { classId, studentRef, semester: 2, scores: { s1: 45, s2: 45, s3: 45 } },
    ]);

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: '2026-11',
      useKhmerNumerals: false,
    });

    const { container } = render(<ScoresView profile={TEST_PROFILE} />);

    // Monthly tab: the rank cell (after total and average) is red with a soft red tint.
    await waitFor(() => {
      expect(container.querySelector('table.w-full tbody tr')).toBeTruthy();
    });
    const monthlyRow = container.querySelector('table.w-full tbody tr')!;
    const monthlyRankCell = monthlyRow.querySelectorAll('td')[3 + TEST_SUBJECTS.length + 2];
    expect(monthlyRankCell.textContent).toBe('1');
    expect(monthlyRankCell.className).toContain('text-[#ff3b30]');
    expect(monthlyRankCell.className).toContain('bg-[#fff5f5]');
    expect(monthlyRankCell.className).not.toContain('text-[#0071e3]');

    // Semester tab: Sem 1, Sem 2 and Annual rank cells are red too.
    fireEvent.click(screen.getByRole('button', { name: 'ស្រង់ពិន្ទុឆមាស/ឆ្នាំ' }));
    await waitFor(() => {
      expect(container.querySelector('table')?.textContent).toContain('លទ្ធផលប្រចាំឆ្នាំ');
    });
    const semesterRow = Array.from(container.querySelectorAll('table tbody tr')).find((tr) =>
      tr.textContent?.includes('កែវ ម៉ាលី')
    )!;
    expect(semesterRow).toBeTruthy();
    await waitFor(() => {
      const cells = Array.from(semesterRow.querySelectorAll('td')).filter((td) =>
        td.className.includes('text-[#ff3b30]')
      );
      expect(cells.length).toBe(3);
      for (const cell of cells) {
        expect(cell.textContent).toBe('1');
      }
    });
    const redRankCells = Array.from(semesterRow.querySelectorAll('td')).filter((td) =>
      td.className.includes('text-[#ff3b30]')
    );
    expect(semesterRow.innerHTML).not.toContain('text-[#0071e3]');

    // Showing per-subject columns: the «ច» subject-rank cells are red too, not grey.
    fireEvent.click(screen.getByRole('button', { name: 'បង្ហាញពិន្ទុតាមមុខវិជ្ជា' }));
    await waitFor(() => {
      const detailedRow = Array.from(container.querySelectorAll('table tbody tr')).find((tr) =>
        tr.textContent?.includes('កែវ ម៉ាលី')
      )!;
      const redCells = Array.from(detailedRow.querySelectorAll('td')).filter((td) =>
        td.className.includes('text-[#ff3b30]')
      );
      expect(redCells.length).toBe(3 + TEST_SUBJECTS.length * 2);
      for (const cell of redCells) {
        expect(cell.textContent).toBe('1');
      }
    });
  });
});
