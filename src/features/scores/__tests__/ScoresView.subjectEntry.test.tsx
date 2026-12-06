// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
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

describe('ScoresView subject score-entry sheet flow', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows «បញ្ជីបំពេញពិន្ទុ» on all tabs and prints A4 portrait via options modal and DocumentSignDialog', async () => {
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});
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
      selectedMonth: '2026-12',
      useKhmerNumerals: true,
    });

    render(<ScoresView profile={TEST_PROFILE} />);

    // Visible on monthly tab and also on subjects tab
    const entryBtn = await screen.findByRole('button', { name: 'បញ្ជីបំពេញពិន្ទុ' }, { timeout: 5000 });
    await waitFor(() => expect((entryBtn as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(screen.getByRole('button', { name: 'មុខវិជ្ជា' }));
    const entryBtnOnSubjects = await screen.findByRole('button', { name: 'បញ្ជីបំពេញពិន្ទុ' });
    expect((entryBtnOnSubjects as HTMLButtonElement).disabled).toBe(false);

    // Open options modal
    fireEvent.click(entryBtnOnSubjects);
    const optionsDialog = await screen.findByRole('dialog');
    const subjectSelect = within(optionsDialog).getByLabelText('មុខវិជ្ជា') as HTMLSelectElement;
    expect(subjectSelect.value).toBe('');
    fireEvent.change(subjectSelect, { target: { value: 'គណិតវិទ្យា' } });
    fireEvent.click(within(optionsDialog).getByRole('button', { name: 'ខែធ្នូ ២០២៦' }));
    fireEvent.click(within(optionsDialog).getByRole('button', { name: 'បន្ត' }));

    // Opens DocumentSignDialog (without teacher signature checkbox)
    const signDialog = await screen.findByRole('dialog');
    expect(within(signDialog).queryByText('ដាក់ហត្ថលេខាគ្រូ')).toBeNull();
    fireEvent.click(within(signDialog).getByRole('button', { name: 'បោះពុម្ព' }));

    await waitFor(() => expect(printMock).toHaveBeenCalledTimes(1));
    const portal = screen.getByTestId('print-portal');
    expect(portal.textContent).toContain('បញ្ជីពិន្ទុសិស្ស');
    expect(portal.textContent).toContain('មុខវិជ្ជា៖ គណិតវិទ្យា');
    expect(portal.textContent).toContain('ខែ/ឆមាស៖ ខែធ្នូ ២០២៦');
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
});
