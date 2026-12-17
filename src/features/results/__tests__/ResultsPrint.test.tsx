// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import type { Profile, Subject } from '../../../types/domain';
import { MonthlyResultsView } from '../MonthlyResultsView';
import { HonorRollView } from '../HonorRollView';
import { CertificatesView } from '../CertificatesView';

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

async function seedClassWithScores() {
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
  await db.monthlyScores.put({
    classId,
    month: '2026-11',
    studentRef: s1,
    scores: { s1: 45, s2: 42 },
  });
  useAppStore.setState({
    selectedClassId: classId,
    selectedMonth: '2026-11',
    useKhmerNumerals: false,
  });
  return classId;
}

async function confirmSignAndVerifyPrint(expectedPageRule: string) {
  const dialog = await screen.findByRole('dialog');
  const confirmBtn = within(dialog).getByRole('button', { name: 'បោះពុម្ព' });
  fireEvent.click(confirmBtn);

  await waitFor(() => {
    expect(document.body.classList.contains('krudesk-printing')).toBe(true);
    expect(screen.getByTestId('print-portal')).toBeTruthy();
  });
  expect(document.getElementById('krudesk-dynamic-print-page-style')?.textContent).toContain(
    expectedPageRule
  );

  window.dispatchEvent(new Event('afterprint'));
  await waitFor(() => {
    expect(document.body.classList.contains('krudesk-printing')).toBe(false);
    expect(document.getElementById('krudesk-dynamic-print-page-style')).toBeNull();
    expect(screen.queryByTestId('print-portal')).toBeNull();
  });
}

describe('Results views direct print (MonthlyResults, HonorRoll, Certificates)', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });

  afterEach(() => {
    cleanup();
    document.body.classList.remove('krudesk-printing');
    document.getElementById('krudesk-dynamic-print-page-style')?.remove();
    vi.restoreAllMocks();
  });

  it('MonthlyResultsView prints monthly, semester, and annual results via DocumentSignDialog (A4 portrait)', async () => {
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});
    await seedClassWithScores();

    render(<MonthlyResultsView profile={TEST_PROFILE} />);
    const printBtn = await screen.findByRole('button', { name: 'បោះពុម្ព' }, { timeout: 5000 });
    await waitFor(() => expect((printBtn as HTMLButtonElement).disabled).toBe(false));

    // Monthly mode
    fireEvent.click(printBtn);
    await confirmSignAndVerifyPrint('size: A4 portrait');
    expect(printMock).toHaveBeenCalledTimes(1);

    // Semester 1 mode
    fireEvent.click(screen.getByRole('button', { name: 'ឆមាសទី 1' }));
    await waitFor(() => expect((printBtn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(printBtn);
    await confirmSignAndVerifyPrint('size: A4 portrait');
    expect(printMock).toHaveBeenCalledTimes(2);

    // Annual mode
    fireEvent.click(screen.getByRole('button', { name: 'ប្រចាំឆ្នាំ' }));
    await waitFor(() => expect((printBtn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(printBtn);
    await confirmSignAndVerifyPrint('size: A4 portrait');
    expect(printMock).toHaveBeenCalledTimes(3);
  }, 15000);

  it('HonorRollView prints via DocumentSignDialog (A4 portrait)', async () => {
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});
    await seedClassWithScores();

    render(<HonorRollView profile={TEST_PROFILE} />);
    const printBtn = await screen.findByRole('button', { name: 'បោះពុម្ព' }, { timeout: 5000 });
    await waitFor(() => expect((printBtn as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(printBtn);
    await confirmSignAndVerifyPrint('size: A4 portrait');
    expect(printMock).toHaveBeenCalledTimes(1);
  });

  it('CertificatesView prints all certificates via DocumentSignDialog (A4 landscape)', async () => {
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});
    await seedClassWithScores();

    render(<CertificatesView profile={TEST_PROFILE} />);
    const printBtn = await screen.findByRole('button', { name: 'បោះពុម្ពទាំងអស់' }, { timeout: 5000 });
    await waitFor(() => expect((printBtn as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(printBtn);
    await confirmSignAndVerifyPrint('size: A4 landscape');
    expect(printMock).toHaveBeenCalledTimes(1);
  });
});

describe('nextPreviewScale (no shaking from scrollbar toggling)', () => {
  it('ignores width changes of 12px or less and still follows real resizes', async () => {
    const { nextPreviewScale } = await import('../CertificatesView');
    const a = nextPreviewScale(0.62, 800);
    // scrollbar toggles ±6px: scale never changes once settled
    let s = a;
    for (const w of [794, 800, 794, 800, 794]) s = nextPreviewScale(s, w);
    expect(s).toBe(a);
    expect(nextPreviewScale(a, 1400)).toBeGreaterThan(a);
  });
});
