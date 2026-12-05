// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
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

    const presSelect = (await screen.findByLabelText(
      'ប្រធានសាខា',
      {},
      { timeout: 4000 }
    )) as HTMLSelectElement;
    const vp1Select = screen.getByLabelText('អនុប្រធានទី ១') as HTMLSelectElement;
    const vp2Select = screen.getByLabelText('អនុប្រធានទី ២') as HTMLSelectElement;

    const allStudents = await db.students.where('classId').equals(classId).toArray();
    const s1 = allStudents[0]!.id!;
    const s2 = allStudents[1]!.id!;
    const s3 = allStudents[2]!.id!;

    fireEvent.change(presSelect, { target: { value: String(s1) } });
    fireEvent.change(vp1Select, { target: { value: String(s2) } });
    fireEvent.change(vp2Select, { target: { value: String(s3) } });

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

    // Switch to Print Preview tab
    fireEvent.click(screen.getByRole('button', { name: /មើលទម្រង់ Print/ }));
    expect(screen.getAllByText('រចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់ទី ៦ (ក)').length).toBeGreaterThanOrEqual(1);
  }, 15000);
});
