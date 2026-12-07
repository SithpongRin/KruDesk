// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import type { Profile } from '../../../types/domain';
import { BranchCommitteeView } from '../BranchCommitteeView';

const profile: Profile = {
  teacherName: 'ណាង សុភណាង',
  schoolName: 'សាលាបឋមសិក្សា កុយតិប',
  directorName: 'នាយក សាលា',
  province: 'កណ្ដាល',
  district: 'ស្រុក អង្គស្នួល',
  academicYear: '2026-2027',
};

describe('BranchCommitteeView', () => {
  let classId: number;

  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
    classId = await db.classes.add({
      name: '៦ (ក)',
      gradeLevel: 6,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1000,
    });
    useAppStore.setState({ selectedClassId: classId, useKhmerNumerals: false });

    const students = Array.from({ length: 15 }, (_, i) => ({
      classId,
      order: i + 1,
      studentId: `S${String(i + 1).padStart(3, '0')}`,
      nameKm: `សិស្ស ទី${i + 1}`,
      gender: (i % 2 === 0 ? 'ប្រុស' : 'ស្រី') as 'ប្រុស' | 'ស្រី',
      dateOfBirth: '2014-05-10',
      status: 'active' as const,
      createdAt: 1000,
      updatedAt: 1000,
    }));
    await db.students.bulkAdd(students);
  });

  afterEach(() => {
    cleanup();
  });

  it('lets teacher pick top 3 leaders, randomize remaining students, manually assign/remove, and preview print sheet', async () => {
    render(<BranchCommitteeView profile={profile} />);

    await screen.findByRole('button', { name: 'ប្រធានសាខា' }, { timeout: 4000 });

    const allStudents = await db.students.where('classId').equals(classId).toArray();
    const idOf = (name: string) => allStudents.find((s) => s.nameKm === name)!.id!;
    const s1 = idOf('សិស្ស ទី1');
    const s2 = idOf('សិស្ស ទី2');
    const s3 = idOf('សិស្ស ទី3');

    const pickLeader = (slot: string, name: string) => {
      fireEvent.click(screen.getByRole('button', { name: slot }));
      const list = screen.getByRole('listbox', { name: `បញ្ជីសិស្ស ${slot}` });
      fireEvent.click(within(list).getByRole('button', { name: new RegExp(`^${name} \\(`) }));
    };

    pickLeader('ប្រធានសាខា', 'សិស្ស ទី1');
    await waitFor(async () => {
      expect((await db.classes.get(classId))?.branchCommittee?.presidentId).toBe(s1);
    });
    pickLeader('អនុប្រធានទី ១', 'សិស្ស ទី2');
    await waitFor(async () => {
      expect((await db.classes.get(classId))?.branchCommittee?.vicePresident1Id).toBe(s2);
    });
    pickLeader('អនុប្រធានទី ២', 'សិស្ស ទី3');

    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      expect(cls?.branchCommittee?.presidentId).toBe(s1);
      expect(cls?.branchCommittee?.vicePresident1Id).toBe(s2);
      expect(cls?.branchCommittee?.vicePresident2Id).toBe(s3);
    });

    // Click Random to distribute remaining 12 students across 6 sub-branches
    fireEvent.click(screen.getByRole('button', { name: /Random ចែកអនុសាខា/ }));

    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      const groups = cls?.branchCommittee?.subBranches ?? [];
      expect(groups).toHaveLength(6);
      const placed = groups.flatMap((g) => [
        ...(g.leaderId !== null ? [g.leaderId] : []),
        ...(g.deputyId !== null ? [g.deputyId] : []),
        ...g.memberIds,
      ]);
      expect(new Set(placed).size).toBe(12);
      expect(placed).not.toContain(s1);
      expect(placed).not.toContain(s2);
      expect(placed).not.toContain(s3);
    });

    // Manual move: click a member chip in sub-branch 1 and move it to sub-branch 2
    const before = (await db.classes.get(classId))!.branchCommittee!;
    const movingId = before.subBranches[0]!.leaderId!;
    const movingName = allStudents.find((s) => s.id === movingId)!.nameKm;
    await waitFor(() => screen.getByRole('button', { name: new RegExp(`^${movingName}`) }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${movingName}`) }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'ផ្លាស់ទៅអនុសាខា 2' }));
    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      expect(cls?.branchCommittee?.subBranches[1]?.memberIds).toContain(movingId);
      expect(cls?.branchCommittee?.subBranches[0]?.leaderId).toBeNull();
    });

    // Drag that student onto the "unassigned" tray to take them out
    const data = new Map<string, string>();
    const dataTransfer = {
      getData: (k: string) => data.get(k) ?? '',
      setData: (k: string, v: string) => void data.set(k, v),
      dropEffect: 'move',
      effectAllowed: 'move',
    };
    fireEvent.dragStart(screen.getByRole('button', { name: new RegExp(`^${movingName}`) }), { dataTransfer });
    fireEvent.drop(screen.getByLabelText('សិស្សមិនទាន់ចែក'), { dataTransfer });
    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      const all = (cls?.branchCommittee?.subBranches ?? []).flatMap((g) => [g.leaderId, g.deputyId, ...g.memberIds]);
      expect(all).not.toContain(movingId);
    });
    expect(screen.getByText(/សិស្សមិនទាន់ចែក \(1 នាក់\)/)).toBeTruthy();

    // Switch to Print Preview tab
    fireEvent.click(screen.getByRole('button', { name: /មើលទម្រង់ Print/ }));
    expect(screen.getAllByText('រចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់ទី ៦ (ក)').length).toBeGreaterThanOrEqual(1);
  }, 15000);

  it('toggles «ដាក់ស៊ុម» to hide the preview border and persists branchCommitteeBorder', async () => {
    render(<BranchCommitteeView profile={profile} />);
    const toggle = (await screen.findByTestId('branch-border-toggle', {}, { timeout: 5000 })) as HTMLInputElement;
    expect(toggle.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /មើលទម្រង់ Print/ }));
    await waitFor(() => expect(document.querySelector('[data-page-border]')).toBeTruthy());

    fireEvent.click(toggle);
    await waitFor(async () => {
      expect((await db.settings.get('branchCommitteeBorder'))?.value).toBe(false);
      expect(document.querySelector('[data-page-border]')).toBeNull();
    });
    expect((screen.getByTestId('branch-border-toggle') as HTMLInputElement).checked).toBe(false);

    fireEvent.click(screen.getByTestId('branch-border-toggle'));
    await waitFor(async () => {
      expect((await db.settings.get('branchCommitteeBorder'))?.value).toBe(true);
      expect(document.querySelector('[data-page-border]')).toBeTruthy();
    });
  }, 15000);

  it('opens DocumentSignDialog with បោះពុម្ព confirm and prints A4 landscape via PrintPortal', async () => {
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});
    render(<BranchCommitteeView profile={profile} />);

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
      'size: A4 landscape'
    );

    window.dispatchEvent(new Event('afterprint'));
    await waitFor(() => {
      expect(document.body.classList.contains('krudesk-printing')).toBe(false);
      expect(screen.queryByTestId('print-portal')).toBeNull();
    });
    printMock.mockRestore();
  });
});
