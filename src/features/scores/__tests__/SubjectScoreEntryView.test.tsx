// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { SubjectScoreEntryView } from '../SubjectScoreEntryView';
import { ScoresView } from '../ScoresView';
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
];

describe('SubjectScoreEntryView', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders live preview with subject option and prints 1-page A4 portrait via DocumentSignDialog', async () => {
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});
    const classId = await db.classes.add({
      name: '7A',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: TEST_SUBJECTS,
      createdAt: Date.now(),
    });
    await db.students.bulkAdd([
      {
        classId,
        order: 1,
        studentId: 'S001',
        nameKm: 'កែវ ម៉ាលី',
        gender: 'ស្រី',
        dateOfBirth: '01/01/2013',
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        classId,
        order: 2,
        studentId: 'S002',
        nameKm: 'ចាន់ ដារ៉ា',
        gender: 'ប្រុស',
        dateOfBirth: '02/01/2013',
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
      },
    ]);

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: '2026-12',
      useKhmerNumerals: true,
    });

    render(<SubjectScoreEntryView profile={TEST_PROFILE} />);

    const preview = await screen.findByTestId('subject-entry-preview');
    expect(preview.textContent).toContain('បញ្ជីពិន្ទុសិស្ស');
    expect(preview.textContent).toContain('កែវ ម៉ាលី');

    const subjectSelect = screen.getByLabelText('មុខវិជ្ជា') as HTMLSelectElement;
    expect(subjectSelect.value).toBe('');
    fireEvent.change(subjectSelect, { target: { value: 'គណិតវិទ្យា' } });

    expect(preview.textContent).toContain('មុខវិជ្ជា៖ គណិតវិទ្យា');
    expect(screen.queryByText('ខែ/ឆមាស')).toBeNull();

    // Click «បោះពុម្ព» -> opens DocumentSignDialog (without teacher signature checkbox)
    const printBtn = screen.getByRole('button', { name: 'បោះពុម្ព' });
    fireEvent.click(printBtn);

    const signDialog = await screen.findByRole('dialog');
    expect(within(signDialog).queryByText('ដាក់ហត្ថលេខាគ្រូ')).toBeNull();
    fireEvent.click(within(signDialog).getByRole('button', { name: 'បោះពុម្ព' }));

    await waitFor(() => expect(printMock).toHaveBeenCalledTimes(1));
    const portal = screen.getByTestId('print-portal');
    expect(portal.querySelectorAll('[data-print-page]')).toHaveLength(1);
    expect(portal.textContent).toContain('បញ្ជីពិន្ទុសិស្សថ្នាក់ទី 7A');
    expect(portal.textContent).toContain('មុខវិជ្ជា៖ គណិតវិទ្យា');
    expect(portal.textContent).not.toContain('ខែ/ឆមាស');
    expect(portal.textContent).not.toContain('ពិន្ទុពេញ');
    expect(portal.textContent).toContain('គ្រូមុខវិជ្ជា');
    expect(portal.textContent).not.toContain(TEST_PROFILE.teacherName);
    expect(document.getElementById('krudesk-dynamic-print-page-style')?.textContent).toContain(
      'size: A4 portrait'
    );

    window.dispatchEvent(new Event('afterprint'));
    await waitFor(() => {
      expect(screen.queryByTestId('print-portal')).toBeNull();
    });
    printMock.mockRestore();
  });

  it('does not render «បញ្ជីបំពេញពិន្ទុ» button inside ScoresView', async () => {
    const classId = await db.classes.add({
      name: '7A',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: TEST_SUBJECTS,
      createdAt: Date.now(),
    });
    useAppStore.setState({ selectedClassId: classId, selectedMonth: '2026-12' });
    render(<ScoresView profile={TEST_PROFILE} />);
    await screen.findByRole('button', { name: 'មុខវិជ្ជា' });
    expect(screen.queryByRole('button', { name: 'បញ្ជីបំពេញពិន្ទុ' })).toBeNull();
  });
});
