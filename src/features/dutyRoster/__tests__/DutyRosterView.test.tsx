// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import type { Profile } from '../../../types/domain';
import { DutyRosterView } from '../DutyRosterView';

const profile: Profile = {
  teacherName: 'សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ គំរូ',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

describe('DutyRosterView', () => {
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

  it('adds a row, picks a student (gender fills in), fills duty from a role, saves to Dexie, removes the row', async () => {
    render(<DutyRosterView profile={profile} />);
    fireEvent.click(await screen.findByRole('button', { name: /បន្ថែមជួរ/ }, { timeout: 4000 }));

    fireEvent.click(await screen.findByRole('combobox', { name: /ឈ្មោះសិស្សជួរទី 1/ }));
    fireEvent.click(await screen.findByRole('option', { name: /ពិសី តេពុង/ }));
    await waitFor(() => expect(document.querySelector('[data-duty-gender]')?.textContent).toBe('ប្រុស'));

    fireEvent.change(screen.getByLabelText('តួនាទីជួរទី 1'), { target: { value: 'ប្រធាន' } });
    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      expect(cls?.dutyRoster).toHaveLength(1);
      expect(cls!.dutyRoster![0].role).toBe('ប្រធាន');
      expect(cls!.dutyRoster![0].duty).toContain('តាមដានវត្តមាន');
      expect(cls!.dutyRoster![0].studentId).not.toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'លុបជួរទី 1' }));
    await waitFor(async () => expect((await db.classes.get(classId))?.dutyRoster).toEqual([]));
  });

  it('allows picking an already-picked student in another row, allows more rows than students, and keeps both after reload', async () => {
    const view = render(<DutyRosterView profile={profile} />);
    const add = await screen.findByRole('button', { name: /បន្ថែមជួរ/ }, { timeout: 4000 });
    fireEvent.click(add);
    await screen.findByRole('combobox', { name: /ឈ្មោះសិស្សជួរទី 1/ });
    await waitFor(async () => expect((await db.classes.get(classId))?.dutyRoster).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: /បន្ថែមជួរ/ }));
    await screen.findByRole('combobox', { name: /ឈ្មោះសិស្សជួរទី 2/ });
    // Even with 2 students in the class, adding a 3rd row stays enabled
    expect((screen.getByRole('button', { name: /បន្ថែមជួរ/ }) as HTMLButtonElement).disabled).toBe(false);

    // Pick ពិសី តេពុង in row 1
    fireEvent.click(await screen.findByRole('combobox', { name: /ឈ្មោះសិស្សជួរទី 1/ }));
    fireEvent.click(await screen.findByRole('option', { name: /ពិសី តេពុង/ }));
    await waitFor(async () => expect((await db.classes.get(classId))?.dutyRoster?.[0]?.studentId).toBeTruthy());
    const pickedId = (await db.classes.get(classId))!.dutyRoster![0].studentId;

    // Row 2 still lists both students and lets us pick ពិសី តេពុង again
    fireEvent.click(screen.getByRole('combobox', { name: /ឈ្មោះសិស្សជួរទី 2/ }));
    const names = screen.getAllByRole('option').map((o) => o.textContent);
    expect(names).toEqual(['ពិសី តេពុង', 'ចន្ទ្រា ចាន់រី']);
    fireEvent.click(screen.getByRole('option', { name: /ពិសី តេពុង/ }));

    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      expect(cls?.dutyRoster?.map((e) => e.studentId)).toEqual([pickedId, pickedId]);
    });

    // Reload (unmount + remount) and verify both rows keep the same student
    view.unmount();
    render(<DutyRosterView profile={profile} />);
    const row1 = await screen.findByRole('combobox', { name: /ឈ្មោះសិស្សជួរទី 1/ });
    const row2 = await screen.findByRole('combobox', { name: /ឈ្មោះសិស្សជួរទី 2/ });
    await waitFor(() => {
      expect(row1.textContent).toContain('ពិសី តេពុង');
      expect(row2.textContent).toContain('ពិសី តេពុង');
    });
  });

  it('Enter keeps a new line in the duties box and typed \\dotc / \\dotsq codes become bullets that carry on', async () => {
    render(<DutyRosterView profile={profile} />);
    fireEvent.click(await screen.findByRole('button', { name: /បន្ថែមជួរ/ }, { timeout: 4000 }));
    const box = (await screen.findByLabelText('ភារកិច្ចជួរទី 1')) as HTMLTextAreaElement;
    expect(screen.queryByRole('button', { name: /ចំណុចមូល/ })).toBeNull();
    fireEvent.change(box, { target: { value: '\\dotc' } });
    await waitFor(() => expect(box.value).toBe('● '));
    await waitFor(async () => expect((await db.classes.get(classId))!.dutyRoster![0].duty).toBe('● '));
    fireEvent.change(box, { target: { value: '● មួយ' } });
    await waitFor(async () => expect((await db.classes.get(classId))!.dutyRoster![0].duty).toBe('● មួយ'));
    // let the live query echo the saved text back before Enter (typing is never this fast for a person)
    await new Promise((r) => setTimeout(r, 300));
    box.setSelectionRange(box.value.length, box.value.length);
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(box.value).toBe('● មួយ\n● '));
    await waitFor(async () => expect((await db.classes.get(classId))!.dutyRoster![0].duty).toBe('● មួយ\n● '));
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(box.value).toBe('● មួយ\n'));
    await waitFor(async () => {
      const cls = await db.classes.get(classId);
      expect(cls!.dutyRoster![0].duty).toBe('● មួយ\n');
    });
  });

  it('\\dotsq gives ■ and \\dots does not fire early', async () => {
    render(<DutyRosterView profile={profile} />);
    fireEvent.click(await screen.findByRole('button', { name: /បន្ថែមជួរ/ }, { timeout: 4000 }));
    const box = (await screen.findByLabelText('ភារកិច្ចជួរទី 1')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: '\\dots' } });
    expect(box.value).toBe('\\dots');
    fireEvent.change(box, { target: { value: '\\dotsq' } });
    await waitFor(() => expect(box.value).toBe('■ '));
  });

  it('the one info button opens a help pop-up that closes with Esc', async () => {
    render(<DutyRosterView profile={profile} />);
    fireEvent.click(await screen.findByRole('button', { name: /បន្ថែមជួរ/ }, { timeout: 4000 }));
    fireEvent.click(await screen.findByRole('button', { name: 'របៀបសរសេរភារកិច្ច' }));
    expect(await screen.findByText(/ដើម្បីចុះបន្ទាត់ថ្មី/)).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText(/ដើម្បីចុះបន្ទាត់ថ្មី/)).toBeNull());
  });

  it('the help pop-up lists every code with a copy button that copies the symbol', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<DutyRosterView profile={profile} />);
    fireEvent.click(await screen.findByRole('button', { name: /បន្ថែមជួរ/ }, { timeout: 4000 }));
    fireEvent.click(await screen.findByRole('button', { name: 'របៀបសរសេរភារកិច្ច' }));
    for (const code of ['\\hand', '\\check', '\\star', '\\arrow', '\\diam', '\\circ', '\\sq']) {
      expect(await screen.findByText(code)).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('button', { name: 'ចម្លង ☞' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('☞'));
    expect(await screen.findByText('បានចម្លង')).toBeTruthy();
  });
});
