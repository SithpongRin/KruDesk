// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { toLocalDateKey } from '../../../lib/khmerDate';
import type { Profile, Subject } from '../../../types/domain';
import * as pdfExportModule from '../../../services/pdfExport';
import { ReportCardsView } from '../ReportCardsView';

const TEST_PROFILE: Profile = {
  teacherName: 'សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ ដំណាក់ព្រីង',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

const TEST_SUBJECTS: Subject[] = [
  { id: 's1', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 },
  { id: 's2', name: 'ភាសាខ្មែរ', maxScore: 50, order: 2 },
];

async function seedThreeStudentsWithScores() {
  const classId = await db.classes.add({
    name: '៧ក',
    gradeLevel: 7,
    academicYear: '2026-2027',
    color: '#0071e3',
    subjects: TEST_SUBJECTS,
    createdAt: 1,
  });

  const s1 = await db.students.add({
    classId,
    order: 1,
    studentId: 'KD-01',
    nameKm: 'កែវ ម៉ាលី',
    gender: 'ស្រី',
    dateOfBirth: '01/01/2013',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  });
  const s2 = await db.students.add({
    classId,
    order: 2,
    studentId: 'KD-02',
    nameKm: 'សុខ ចាន់',
    gender: 'ប្រុស',
    dateOfBirth: '02/02/2013',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  });
  const s3 = await db.students.add({
    classId,
    order: 3,
    studentId: 'KD-03',
    nameKm: 'នាង តារា',
    gender: 'ប្រុស',
    dateOfBirth: '03/03/2013',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  });

  await db.monthlyScores.bulkPut([
    { classId, month: '2026-11', studentRef: s1, scores: { s1: 48, s2: 46 } },
    { classId, month: '2026-11', studentRef: s2, scores: { s1: 40, s2: 38 } },
    { classId, month: '2026-11', studentRef: s3, scores: { s1: 30, s2: 28 } },
  ]);

  useAppStore.setState({
    selectedClassId: classId,
    selectedMonth: '2026-11',
    useKhmerNumerals: false,
  });
}

describe('ReportCardsView («សិក្សាបត្រ»)', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.body.classList.remove('krudesk-printing');
    document.getElementById('krudesk-dynamic-print-page-style')?.remove();
  });

  it('disables PDF and print with a hint when selection is cleared, then exports only selected students through DocumentSignDialog', async () => {
    await seedThreeStudentsWithScores();

    let capturedPageTexts: string[] = [];
    const pdfSpy = vi
      .spyOn(pdfExportModule, 'exportPrintNodesToPdf')
      .mockImplementation(async (nodes) => {
        capturedPageTexts = nodes.map((n) => n.textContent || '');
        return new Uint8Array([1, 2, 3]);
      });

    render(<ReportCardsView profile={TEST_PROFILE} />);

    // Wait until all 3 students are loaded and auto-selected
    const cbMaly = (await screen.findByRole('checkbox', { name: 'កែវ ម៉ាលី' })) as HTMLInputElement;
    const cbChan = screen.getByRole('checkbox', { name: 'សុខ ចាន់' }) as HTMLInputElement;
    const cbDara = screen.getByRole('checkbox', { name: 'នាង តារា' }) as HTMLInputElement;
    expect(cbMaly.checked).toBe(true);
    expect(cbChan.checked).toBe(true);
    expect(cbDara.checked).toBe(true);
    expect(screen.getByTestId('report-card-preview')).toBeTruthy();

    // Clear selection -> disables both buttons + shows hint
    fireEvent.click(screen.getByRole('button', { name: 'លុបការជ្រើស' }));
    const pdfBtn = screen.getByRole('button', { name: 'ទាញយក PDF' }) as HTMLInputElement;
    const printBtn = screen.getByRole('button', { name: 'បោះពុម្ព' }) as HTMLInputElement;
    expect(pdfBtn.disabled).toBe(true);
    expect(printBtn.disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('សូមជ្រើសរើសសិស្សយ៉ាងហោចណាស់');

    // Pick only 2 of the 3 students
    fireEvent.click(cbMaly);
    fireEvent.click(cbDara);
    expect(pdfBtn.disabled).toBe(false);
    expect(printBtn.disabled).toBe(false);
    expect(screen.getByText('បានជ្រើស 2/3 នាក់')).toBeTruthy();

    // Download PDF -> goes through DocumentSignDialog with today's date
    fireEvent.click(pdfBtn);
    const dialog = await screen.findByRole('dialog');
    const dateInput = within(dialog).getByLabelText('កាលបរិច្ឆេទសុរិយគតិ') as HTMLButtonElement;
    expect(dateInput.dataset.value).toBe(toLocalDateKey());
    fireEvent.click(within(dialog).getByRole('button', { name: 'បង្កើតឯកសារ' }));

    await waitFor(() => expect(pdfSpy).toHaveBeenCalledTimes(1));
    expect(capturedPageTexts).toHaveLength(2);
    const combined = capturedPageTexts.join('\n');
    expect(combined).toContain('កែវ ម៉ាលី');
    expect(combined).toContain('នាង តារា');
    expect(combined).not.toContain('សុខ ចាន់');
  });

  it('prints only selected student via DocumentSignDialog + PrintPortal (A4 portrait) and cleans up on afterprint', async () => {
    await seedThreeStudentsWithScores();
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});

    render(<ReportCardsView profile={TEST_PROFILE} />);
    await screen.findByRole('checkbox', { name: 'កែវ ម៉ាលី' });

    // Select only 1 student: សុខ ចាន់
    fireEvent.click(screen.getByRole('button', { name: 'លុបការជ្រើស' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'សុខ ចាន់' }));

    fireEvent.click(screen.getByRole('button', { name: 'បោះពុម្ព' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      (within(dialog).getByLabelText('កាលបរិច្ឆេទសុរិយគតិ') as HTMLButtonElement).dataset.value
    ).toBe(toLocalDateKey());
    fireEvent.click(within(dialog).getByRole('button', { name: 'បោះពុម្ព' }));

    await waitFor(() => expect(printMock).toHaveBeenCalledTimes(1));
    const portal = screen.getByTestId('print-portal');
    expect(portal.querySelectorAll('[data-print-page]')).toHaveLength(1);
    expect(portal.textContent).toContain('សុខ ចាន់');
    expect(portal.textContent).not.toContain('កែវ ម៉ាលី');
    expect(document.getElementById('krudesk-dynamic-print-page-style')?.textContent).toContain(
      'size: A4 portrait'
    );

    window.dispatchEvent(new Event('afterprint'));
    await waitFor(() => {
      expect(document.body.classList.contains('krudesk-printing')).toBe(false);
      expect(screen.queryByTestId('print-portal')).toBeNull();
    });
  });

  it('shows each student’s rank in red (#ff3b30) in the student list', async () => {
    await seedThreeStudentsWithScores();

    const { container } = render(<ReportCardsView profile={TEST_PROFILE} />);
    await screen.findByRole('checkbox', { name: 'កែវ ម៉ាលី' });

    await waitFor(() => {
      const rankSpans = Array.from(container.querySelectorAll('span')).filter((s) =>
        s.textContent?.includes('ចំណាត់ថ្នាក់') && !s.closest('button')
      );
      expect(rankSpans.length).toBe(3);
      for (const span of rankSpans) {
        expect(span.className).toContain('text-[#ff3b30]');
      }
    });
  });
});
