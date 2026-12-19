// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { db, clearAllAppData } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { toLocalDateKey } from '../../../lib/khmerDate';
import { PHONE_MEDIA_QUERY } from '../../../utils/useIsPhone';
import { AttendanceView } from '../AttendanceView';
import type { Profile } from '../../../types/domain';
import { pickDate } from '../../../test-utils/pickDate';

const TEST_PROFILE: Profile = {
  teacherName: 'លោកគ្រូ សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ ដំណាក់ព្រីង',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

function findRecentWeekdayDateKey(base: Date): string {
  // Pick a non-Sunday date <= base so Sunday rest-day guard never blocks the test
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  if (d.getDay() === 0) {
    d.setDate(d.getDate() - 1);
  }
  return toLocalDateKey(d);
}

describe('AttendanceView Roll Call & Session workflow', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('keeps draft unsaved until Save, writes session+absences atomically, shows មក in grid, and deletes cleanly', async () => {
    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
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
      nameKm: 'ចាន់ ដារ៉ា',
      gender: 'ប្រុស',
      dateOfBirth: '02/01/2013',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });

    const testDate = findRecentWeekdayDateKey(new Date());
    const testYm = testDate.slice(0, 7);

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: testYm,
      useKhmerNumerals: false,
      pendingRollCallDate: testDate,
    });

    const { container } = render(<AttendanceView profile={TEST_PROFILE} />);

    // Wait for Roll Call students & initial liveQuery sync; mark student 1 as អច្ប WITHOUT clicking Save
    const s1AbsentBtn = await waitFor(() => {
      const btn = container.querySelector<HTMLButtonElement>(`[data-rollcall-btn="${s1}-អច្ប"]`);
      expect(btn).toBeTruthy();
      expect(screen.getByText('មិនទាន់ហៅឈ្មោះ (ព្រាង)')).toBeTruthy();
      return btn!;
    });

    fireEvent.click(s1AbsentBtn);

    await waitFor(() => {
      expect(screen.getByText('មានការកែប្រែមិនទាន់រក្សាទុក')).toBeTruthy();
    });

    // Draft must NOT write to DB until Save is pressed
    expect(await db.attendanceSessions.toArray()).toHaveLength(0);
    expect(await db.attendance.toArray()).toHaveLength(0);

    // Trying to switch to Monthly Grid warns about unsaved changes
    fireEvent.click(screen.getByText('តារាងប្រចាំខែ'));
    await waitFor(() => {
      expect(screen.getByText('មិនទាន់បានរក្សាទុកការហៅឈ្មោះ')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('ត្រឡប់ក្រោយ'));

    // Click Save -> writes session + 1 absence in 1 transaction
    fireEvent.click(screen.getByText('រក្សាទុក'));

    await waitFor(async () => {
      const sessions = await db.attendanceSessions.toArray();
      const rows = await db.attendance.toArray();
      expect(sessions).toHaveLength(1);
      expect(sessions[0].date).toBe(testDate);
      expect(rows).toHaveLength(1);
      expect(rows[0].studentRef).toBe(s1);
      expect(rows[0].status).toBe('អច្ប');
    });

    // Switch to Monthly Grid -> shows taken days = 1, ✓ only for s2 on testDate, empty on untaken days
    fireEvent.click(screen.getByText('តារាងប្រចាំខែ'));

    await waitFor(() => {
      expect(screen.getByTestId('taken-days-banner').textContent).toContain('1 ថ្ងៃ');
    });

    // Click a taken cell -> opens Roll Call for that date
    const cells = container.querySelectorAll<HTMLButtonElement>('[data-att-cell]');
    const takenCellWithAbsence = Array.from(cells).find((c) => c.textContent?.trim() === 'អច្ប');
    expect(takenCellWithAbsence).toBeTruthy();
    // Present count '✓' appears only once (for s2 on the single taken day; untaken days have no ✓)
    const presentCheckCells = Array.from(cells).filter((c) => c.textContent?.trim() === '✓');
    expect(presentCheckCells).toHaveLength(1);

    fireEvent.click(takenCellWithAbsence!);

    // Back in Roll Call: Delete session removes both session and absence rows
    await waitFor(() => {
      expect(screen.getByText('លុបការហៅឈ្មោះថ្ងៃនេះ')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('លុបការហៅឈ្មោះថ្ងៃនេះ'));
    fireEvent.click(screen.getByText('លុបចោល'));

    await waitFor(async () => {
      expect(await db.attendanceSessions.toArray()).toHaveLength(0);
      expect(await db.attendance.toArray()).toHaveLength(0);
    });
    void s2;
  });

  it('shows only the blocking banner on Sunday and future dates without draft badges or subtitle', async () => {
    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });

    const today = new Date();
    const lastSunday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    lastSunday.setDate(lastSunday.getDate() - lastSunday.getDay());
    const sundayKey = toLocalDateKey(lastSunday);

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: sundayKey.slice(0, 7),
      useKhmerNumerals: false,
      pendingRollCallDate: sundayKey,
    });

    render(<AttendanceView profile={TEST_PROFILE} />);

    await waitFor(() => {
      expect(screen.getByTestId('rollcall-blocked-banner')).toBeTruthy();
    });
    expect(screen.queryByText('មិនទាន់ហៅឈ្មោះ (ព្រាង)')).toBeNull();
    expect(
      screen.queryByText('មិនទាន់ហៅឈ្មោះសម្រាប់ថ្ងៃនេះទេ (ព្រាង — មិនទាន់រក្សាទុក)')
    ).toBeNull();

    // Future date
    cleanup();
    const future = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3);
    const futureKey = toLocalDateKey(future);

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: futureKey.slice(0, 7),
      useKhmerNumerals: false,
      pendingRollCallDate: futureKey,
    });

    render(<AttendanceView profile={TEST_PROFILE} />);

    await waitFor(() => {
      expect(screen.getByTestId('rollcall-blocked-banner')).toBeTruthy();
    });
    expect(screen.queryByText('មិនទាន់ហៅឈ្មោះ (ព្រាង)')).toBeNull();
    expect(
      screen.queryByText('មិនទាន់ហៅឈ្មោះសម្រាប់ថ្ងៃនេះទេ (ព្រាង — មិនទាន់រក្សាទុក)')
    ).toBeNull();
  });

  it('renders migrated subtitle without time and normal subtitle with time', async () => {
    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });

    const d1 = new Date();
    if (d1.getDay() === 0) d1.setDate(d1.getDate() - 1);
    const migratedDate = toLocalDateKey(d1);

    const d2 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate() - 1);
    if (d2.getDay() === 0) d2.setDate(d2.getDate() - 1);
    const normalDate = toLocalDateKey(d2);

    await db.attendanceSessions.bulkPut([
      { classId, date: migratedDate, savedAt: 1731800000000, migrated: true },
      { classId, date: normalDate, savedAt: 1731900000000 },
    ]);

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: migratedDate.slice(0, 7),
      useKhmerNumerals: false,
      pendingRollCallDate: migratedDate,
    });

    render(<AttendanceView profile={TEST_PROFILE} />);

    await waitFor(() => {
      expect(screen.getByText('បានរក្សាទុក (ពីទិន្នន័យចាស់)')).toBeTruthy();
    });
    expect(screen.queryByText(/បានរក្សាទុកនៅ/)).toBeNull();

    cleanup();
    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: normalDate.slice(0, 7),
      useKhmerNumerals: false,
      pendingRollCallDate: normalDate,
    });

    render(<AttendanceView profile={TEST_PROFILE} />);

    await waitFor(() => {
      expect(screen.getByText(/បានរក្សាទុកនៅ/)).toBeTruthy();
    });
    expect(screen.queryByText('បានរក្សាទុក (ពីទិន្នន័យចាស់)')).toBeNull();
  });

  it('filters roll-call students by Khmer/English name or studentId and saves all absences even while filtered', async () => {
    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });

    const s1 = await db.students.add({
      classId,
      order: 1,
      studentId: 'KD-01',
      nameKm: 'កែវ ម៉ាលី',
      nameEn: 'Keo Maly',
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
      nameKm: 'ចាន់ ដារ៉ា',
      nameEn: 'Chan Dara',
      gender: 'ប្រុស',
      dateOfBirth: '02/01/2013',
      status: 'active',
      createdAt: 1,
      updatedAt: 1,
    });

    const testDate = findRecentWeekdayDateKey(new Date());
    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: testDate.slice(0, 7),
      useKhmerNumerals: false,
      pendingRollCallDate: testDate,
    });

    const { container } = render(<AttendanceView profile={TEST_PROFILE} />);

    const searchInput = await waitFor(() => {
      const input = screen.getByLabelText('ស្វែងរកឈ្មោះសិស្ស') as HTMLInputElement;
      expect(screen.getByText('កែវ ម៉ាលី')).toBeTruthy();
      expect(screen.getByText('ចាន់ ដារ៉ា')).toBeTruthy();
      return input;
    });

    // Mark s1 absent before filtering
    fireEvent.click(container.querySelector<HTMLButtonElement>(`[data-rollcall-btn="${s1}-ច្ប"]`)!);

    // Filter by s2's Khmer name -> only s2 shown, preserving original index 2
    fireEvent.change(searchInput, { target: { value: 'ដារ៉ា' } });
    expect(screen.queryByText('កែវ ម៉ាលី')).toBeNull();
    expect(screen.getByText('ចាន់ ដារ៉ា')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('រកឃើញ 1 / 2 នាក់')).toBeTruthy();

    // Mark s2 absent while filtered and save WHILE STILL FILTERED
    fireEvent.click(container.querySelector<HTMLButtonElement>(`[data-rollcall-btn="${s2}-អច្ប"]`)!);
    fireEvent.click(screen.getByText('រក្សាទុក'));

    await waitFor(async () => {
      const rows = await db.attendance.toArray();
      expect(rows).toHaveLength(2);
      expect(rows.find((r) => r.studentRef === s1)?.status).toBe('ច្ប');
      expect(rows.find((r) => r.studentRef === s2)?.status).toBe('អច្ប');
    });

    // Search by English name and studentId (including Khmer digits)
    fireEvent.change(searchInput, { target: { value: 'maly' } });
    expect(screen.getByText('កែវ ម៉ាលី')).toBeTruthy();
    expect(screen.queryByText('ចាន់ ដារ៉ា')).toBeNull();

    fireEvent.change(searchInput, { target: { value: '០២' } });
    expect(screen.getByText('ចាន់ ដារ៉ា')).toBeTruthy();
    expect(screen.queryByText('កែវ ម៉ាលី')).toBeNull();

    // No match state + reset button restores full list
    fireEvent.change(searchInput, { target: { value: 'មិនមានឈ្មោះនេះ' } });
    expect(screen.getByText('រកមិនឃើញសិស្សឈ្មោះ «មិនមានឈ្មោះនេះ» ទេ')).toBeTruthy();
    fireEvent.click(screen.getByText('បង្ហាញសិស្សទាំងអស់'));
    expect(searchInput.value).toBe('');
    expect(screen.getByText('កែវ ម៉ាលី')).toBeTruthy();
    expect(screen.getByText('ចាន់ ដារ៉ា')).toBeTruthy();
  });

  it('displays Khmer month name in the roll-call date picker label (e.g. 2 តុលា 2026) and respects Khmer numerals', async () => {
    const classId = await db.classes.add({
      name: '៩A',
      gradeLevel: 9,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: '2026-10',
      useKhmerNumerals: false,
      pendingRollCallDate: '2026-10-02',
    });

    render(<AttendanceView profile={TEST_PROFILE} />);

    await waitFor(() => {
      expect(screen.getByTestId('rollcall-date-label').textContent).toBe('2 តុលា 2026');
    });

    // Changing the underlying native date input updates the Khmer month label
    const dateInput = screen.getByLabelText('ជ្រើសរើសកាលបរិច្ឆេទហៅឈ្មោះ') as HTMLButtonElement;
    pickDate(dateInput, '2026-11-02');
    await waitFor(() => {
      expect(screen.getByTestId('rollcall-date-label').textContent).toBe('2 វិច្ឆិកា 2026');
    });

    // Respects Khmer numerals setting
    cleanup();
    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: '2026-10',
      useKhmerNumerals: true,
      pendingRollCallDate: '2026-10-02',
    });

    render(<AttendanceView profile={TEST_PROFILE} />);
    await waitFor(() => {
      expect(screen.getByTestId('rollcall-date-label').textContent).toBe('២ តុលា ២០២៦');
    });
  });

  it('renders single-row student cards, fixed sticky save bar, and hides export/legend/monthly-tab/holiday button on phone', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        media: PHONE_MEDIA_QUERY,
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })
    );

    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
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

    const testDate = findRecentWeekdayDateKey(new Date());
    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: testDate.slice(0, 7),
      useKhmerNumerals: false,
      pendingRollCallDate: testDate,
    });

    const { container } = render(<AttendanceView profile={TEST_PROFILE} />);

    const row = await waitFor(() => {
      const r = container.querySelector<HTMLElement>(`[data-rollcall-row="${s1}"]`);
      expect(r).toBeTruthy();
      return r!;
    });

    // Phone row: full student name on top (never clamped), 4 roll-call buttons below
    expect(row.className).toContain('flex-col');
    expect(screen.getByText('កែវ ម៉ាលី').className).not.toContain('line-clamp');
    expect(container.querySelector(`[data-rollcall-btn="${s1}-present"]`)).toBeTruthy();
    expect(container.querySelector(`[data-rollcall-btn="${s1}-ច្ប"]`)).toBeTruthy();
    expect(container.querySelector(`[data-rollcall-btn="${s1}-អច្ប"]`)).toBeTruthy();
    expect(container.querySelector(`[data-rollcall-btn="${s1}-ឈ"]`)).toBeTruthy();

    // Chrome hidden on phone: monthly tab, holiday button, export button, legend chips
    expect(screen.queryByText('តារាងប្រចាំខែ')).toBeNull();
    expect(screen.queryByText('ថ្ងៃឈប់សម្រាក')).toBeNull();
    expect(screen.queryByText('នាំចេញ')).toBeNull();
    expect(screen.queryByText('✓ មករៀន')).toBeNull();

    // Date picker and search remain usable
    expect(screen.getByTestId('rollcall-date-label')).toBeTruthy();
    expect(screen.getByLabelText('ស្វែងរកឈ្មោះសិស្ស')).toBeTruthy();

    // Sticky save bar fixed above mobile bottom nav with 2-line tidy summary and saves cleanly
    const stickyBar = screen.getByTestId('rollcall-sticky-save-bar');
    expect(stickyBar.className).toContain('fixed');
    expect(stickyBar.className).toContain('--mobile-nav-height');
    expect(screen.getByText('សិស្ស 1 នាក់')).toBeTruthy();
    fireEvent.click(container.querySelector<HTMLButtonElement>(`[data-rollcall-btn="${s1}-ច្ប"]`)!);
    expect(screen.getByText('មក 0')).toBeTruthy();
    expect(screen.getByText('អវត្តមាន 1')).toBeTruthy();
    fireEvent.click(screen.getByText('រក្សាទុក'));

    await waitFor(async () => {
      const rows = await db.attendance.toArray();
      expect(rows).toHaveLength(1);
      expect(rows[0].studentRef).toBe(s1);
      expect(rows[0].status).toBe('ច្ប');
    });
  });

  it('prints current class and month directly via PrintPortal with A4 landscape setup and cleans up on afterprint', async () => {
    const printMock = vi.spyOn(window, 'print').mockImplementation(() => {});
    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });
    await db.students.add({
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

    const testDate = findRecentWeekdayDateKey(new Date());
    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: testDate.slice(0, 7),
      useKhmerNumerals: false,
      pendingRollCallDate: testDate,
    });

    render(<AttendanceView profile={TEST_PROFILE} />);
    const printBtn = await screen.findByRole('button', { name: 'បោះពុម្ព' }, { timeout: 5000 });
    await waitFor(() => expect((printBtn as HTMLInputElement).disabled).toBe(false));
    fireEvent.click(printBtn);

    const dialog = await screen.findByRole('dialog');
    const dateInput = within(dialog).getByLabelText('កាលបរិច្ឆេទសុរិយគតិ') as HTMLButtonElement;
    expect(dateInput.dataset.value).toBe(toLocalDateKey());
    fireEvent.change(within(dialog).getByLabelText('ទីកន្លែង'), { target: { value: 'ភ្នំពេញ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'បោះពុម្ព' }));

    await waitFor(() => {
      expect(printMock).toHaveBeenCalledTimes(1);
    });
    expect(document.body.classList.contains('krudesk-printing')).toBe(true);
    expect(screen.getByTestId('print-portal')).toBeTruthy();
    expect(within(screen.getByTestId('print-portal')).getAllByText(/ភ្នំពេញ/).length).toBeGreaterThan(0);
    const pageStyle = document.getElementById('krudesk-dynamic-print-page-style');
    expect(pageStyle?.textContent).toContain('size: A4 landscape');

    window.dispatchEvent(new Event('afterprint'));
    await waitFor(() => {
      expect(document.body.classList.contains('krudesk-printing')).toBe(false);
      expect(document.getElementById('krudesk-dynamic-print-page-style')).toBeNull();
      expect(screen.queryByTestId('print-portal')).toBeNull();
    });
    printMock.mockRestore();
  });
});
