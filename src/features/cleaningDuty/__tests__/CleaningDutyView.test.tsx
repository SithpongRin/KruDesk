// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import type { Profile } from '../../../types/domain';
import { CleaningDutyView } from '../CleaningDutyView';

const profile: Profile = {
  teacherName: 'សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ គំរូ',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

describe('CleaningDutyView', () => {
  let classId: number;

  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
    classId = await db.classes.add({
      name: '៨ (ក)',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1000,
    });
    useAppStore.setState({ selectedClassId: classId, useKhmerNumerals: false });

    const students = Array.from({ length: 13 }, (_, i) => ({
      classId,
      order: i + 1,
      studentId: `S${String(i + 1).padStart(3, '0')}`,
      nameKm: `សិស្ស ទី${i + 1}`,
      gender: (i % 2 === 0 ? 'ប្រុស' : 'ស្រី') as 'ប្រុស' | 'ស្រី',
      dateOfBirth: '2013-04-10',
      status: 'active' as const,
      createdAt: 1000,
      updatedAt: 1000,
    }));
    await db.students.bulkAdd(students);

    const saved = await db.students.where('classId').equals(classId).toArray();
    const idOf = (name: string) => saved.find((s) => s.nameKm === name)!.id!;
    await db.classes.update(classId, {
      branchCommittee: {
        presidentId: idOf('សិស្ស ទី1'),
        vicePresident1Id: idOf('សិស្ស ទី2'),
        vicePresident2Id: idOf('សិស្ស ទី3'),
        subBranches: [],
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('randomizes roster, toggles afternoon days, removes a student, and opens print preview', async () => {
    render(<CleaningDutyView profile={profile} />);

    // Wait for class & students to load
    const tueAfternoonCheckbox = await screen.findByRole(
      'checkbox',
      { name: 'ពេលរសៀល អង្គារ' },
      { timeout: 4000 }
    );

    const allStudents = await db.students.where('classId').equals(classId).toArray();
    const idOf = (name: string) => allStudents.find((s) => s.nameKm === name)!.id!;
    const p1 = idOf('សិស្ស ទី1');
    const p2 = idOf('សិស្ស ទី2');
    const p3 = idOf('សិស្ស ទី3');

    // Toggle afternoon Tuesday on
    fireEvent.click(tueAfternoonCheckbox);

    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      expect(cls?.cleaningDuty?.activeDays.afternoon).toEqual(['tue']);
    });

    // Click random button to fill 13 - 3 = 10 students across 6 active cells
    fireEvent.click(screen.getByRole('button', { name: /ចាត់ដោយចៃដន្យ/ }));

    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      const duty = cls?.cleaningDuty;
      expect(duty).toBeTruthy();
      const placed = [
        ...Object.values(duty!.slots.morning).flatMap((v) => v ?? []),
        ...Object.values(duty!.slots.afternoon).flatMap((v) => v ?? []),
      ];
      expect(new Set(placed).size).toBe(10);
      expect(placed).not.toContain(p1);
      expect(placed).not.toContain(p2);
      expect(placed).not.toContain(p3);
    });

    // Remove the first student from Monday morning via chip menu
    const afterRandom = (await db.classes.get(classId))!.cleaningDuty!;
    const removedId = afterRandom.slots.morning.mon![0]!;
    const removedName = allStudents.find((s) => s.id === removedId)!.nameKm;

    fireEvent.click(screen.getByRole('button', { name: new RegExp(removedName) }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'ដកចេញ' }));

    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      const duty = cls!.cleaningDuty!;
      const placed = [
        ...Object.values(duty.slots.morning).flatMap((v) => v ?? []),
        ...Object.values(duty.slots.afternoon).flatMap((v) => v ?? []),
      ];
      expect(placed).not.toContain(removedId);
      expect(placed).toHaveLength(9);
    });

    expect(screen.getByText('សិស្សមិនទាន់ចាត់ (1)')).toBeTruthy();

    // Switch to print preview
    fireEvent.click(screen.getByRole('button', { name: /មើលទម្រង់ Print/ }));
    expect(screen.getAllByText('វេនសម្អាតថ្នាក់ទី ៨ (ក)').length).toBeGreaterThanOrEqual(1);
  }, 15000);

  it('opens DocumentSignDialog with បោះពុម្ព confirm and prints A4 portrait via PrintPortal', async () => {
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});
    render(<CleaningDutyView profile={profile} />);

    const printBtn = await screen.findByRole('button', { name: 'បោះពុម្ព' }, { timeout: 5000 });
    await waitFor(() => expect((printBtn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(printBtn);

    const dialog = await screen.findByRole('dialog');
    const confirmBtn = within(dialog).getByRole('button', { name: 'បោះពុម្ព' });
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(printMock).toHaveBeenCalledTimes(1));
    expect(document.body.classList.contains('krudesk-printing')).toBe(true);
    expect(screen.getByTestId('print-portal')).toBeTruthy();
    expect(document.getElementById('krudesk-dynamic-print-page-style')?.textContent).toContain(
      'size: A4 portrait'
    );

    window.dispatchEvent(new Event('afterprint'));
    await waitFor(() => {
      expect(document.body.classList.contains('krudesk-printing')).toBe(false);
      expect(screen.queryByTestId('print-portal')).toBeNull();
    });
    printMock.mockRestore();
  });
});
