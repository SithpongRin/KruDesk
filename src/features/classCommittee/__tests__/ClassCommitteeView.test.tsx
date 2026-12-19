// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import type { Profile } from '../../../types/domain';
import { ClassCommitteeView } from '../ClassCommitteeView';

const profile: Profile = {
  teacherName: 'សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ គំរូ',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

describe('ClassCommitteeView', () => {
  let classId: number;

  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
    classId = await db.classes.add({
      name: '៧ក', gradeLevel: 7, academicYear: '2026-2027', color: '#0071e3', subjects: [], createdAt: 1000,
    });
    useAppStore.setState({ selectedClassId: classId, useKhmerNumerals: false });
    await db.students.bulkAdd(
      ['ពិសី តេពុង', 'ចន្ទ្រា ចាន់រី'].map((nameKm, i) => ({
        classId, order: i + 1, studentId: `S${i + 1}`, nameKm,
        gender: (i === 0 ? 'ប្រុស' : 'ស្រី') as 'ប្រុស' | 'ស្រី',
        dateOfBirth: '2013-04-10', status: 'active' as const, createdAt: 1, updatedAt: 1,
      }))
    );
  });
  afterEach(() => cleanup());

  it('saves a typed chair name, a picked student member, a coloured plan cell and a custom intro', async () => {
    render(<ClassCommitteeView profile={profile} />);

    fireEvent.change(await screen.findByLabelText('ឈ្មោះសមាជិកទី 1', undefined, { timeout: 4000 }), {
      target: { value: 'យន រដ្ឋ' },
    });
    await waitFor(async () => {
      expect((await db.classes.get(classId))?.classCommittee?.members[0].name).toBe('យន រដ្ឋ');
    });

    // member index 4 is the first student-council seat
    fireEvent.click(await screen.findByRole('combobox', { name: /ជ្រើសសិស្សសមាជិកទី 5/ }));
    fireEvent.click(await screen.findByRole('option', { name: /ពិសី តេពុង/ }));
    await waitFor(async () => {
      const m = (await db.classes.get(classId))!.classCommittee!.members[4];
      expect(m.name).toBe('ពិសី តេពុង');
      expect(m.gender).toBe('ប្រុស');
      expect(m.studentId).not.toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'សកម្មភាពទី 7 ខែទី 2' }));
    fireEvent.change(screen.getByLabelText('អត្ថបទណែនាំ'), { target: { value: 'អត្ថបទផ្ទាល់ខ្លួន' } });
    await waitFor(async () => {
      const c = (await db.classes.get(classId))!.classCommittee!;
      expect(c.activities[6].months).toEqual([2]);
      expect(c.intro).toBe('អត្ថបទផ្ទាល់ខ្លួន');
    });

    fireEvent.click(screen.getByRole('button', { name: 'បន្ថែមសកម្មភាព' }));
    await waitFor(async () => expect((await db.classes.get(classId))!.classCommittee!.activities).toHaveLength(8));
  });
});
