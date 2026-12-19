// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { db } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { StudentFillSheetView } from '../StudentFillSheetView';
import type { Profile } from '../../../types/domain';

const profile: Profile = {
  teacherName: 'គ្រូ', schoolName: 'សាលា', directorName: 'នាយក', province: 'កណ្ដាល', academicYear: '2026-2027',
};
let classId: number;

beforeEach(async () => {
  await db.delete();
  await db.open();
  classId = (await db.classes.add({
    name: '៨A', gradeLevel: 8, academicYear: '2026-2027', color: '#0071e3', subjects: [], createdAt: 1,
  })) as number;
  const base = { classId, gender: 'ស្រី' as const, status: 'active' as const, createdAt: 1, updatedAt: 1 };
  await db.students.bulkAdd([
    { ...base, order: 1, studentId: 'S1', nameKm: 'ពិសី តេពុង', dateOfBirth: '08/02/2012' },
    { ...base, order: 2, studentId: 'S2', nameKm: 'ចន្ទ្រា ចាន់រី', dateOfBirth: '01/03/2012' },
  ]);
  useAppStore.setState({ selectedClassId: classId });
});
afterEach(() => cleanup());

describe('StudentFillSheetView', () => {
  it('defaults to the whole class (one sheet per student) and can pick a single student', async () => {
    render(<StudentFillSheetView profile={profile} />);
    expect((await screen.findAllByText(/[2២] សន្លឹក/, undefined, { timeout: 4000 })).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('combobox', { name: 'ជ្រើសរើសសិស្ស' }));
    fireEvent.click(await screen.findByRole('option', { name: /ចន្ទ្រា ចាន់រី/ }));
    await waitFor(() => expect(screen.getAllByText(/[1១] សន្លឹក/).length).toBeGreaterThan(0));
    expect(document.querySelector('[data-fill-name]')?.textContent).toBe('ចន្ទ្រា ចាន់រី');
  }, 30000);

  it('offers a blank sheet (no name) as one sheet', async () => {
    render(<StudentFillSheetView profile={profile} />);
    fireEvent.click(await screen.findByRole('combobox', { name: 'ជ្រើសរើសសិស្ស' }, { timeout: 4000 }));
    fireEvent.click(await screen.findByRole('option', { name: /សន្លឹកទទេ \(គ្មានឈ្មោះ\)/ }));
    await waitFor(() => expect(screen.getAllByText(/[1១] សន្លឹក/).length).toBeGreaterThan(0));
    expect(document.querySelector('[data-fill-name]')).toBeNull();
    expect(document.querySelector('[data-fill-sheet]')).not.toBeNull();
  }, 30000);
});
