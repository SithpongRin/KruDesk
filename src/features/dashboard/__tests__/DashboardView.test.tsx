// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { db, clearAllAppData, setSetting } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { useSyncStore } from '../../../services/sync/useSyncStore';
import { toLocalDateKey } from '../../../lib/khmerDate';
import { DashboardView } from '../DashboardView';
import type { Profile } from '../../../types/domain';

const TEST_PROFILE: Profile = {
  teacherName: 'លោកគ្រូ សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ ដំណាក់ព្រីង',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

describe('DashboardView stats & backup reminder', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData();
    useSyncStore.setState({
      enabled: false,
      status: { state: 'synced', pendingCount: 0, lastSyncedAt: null, errorMessage: null },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('displays class counts, today absences, top 3 monthly absentees, and turns backup reminder orange after 7 days', async () => {
    const todayKey = toLocalDateKey();
    const ym = todayKey.slice(0, 7);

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

    // Seed taken sessions + today's absence for s1 and monthly absences
    await db.attendanceSessions.bulkPut([
      { classId, date: todayKey, savedAt: 1000 },
      { classId, date: `${ym}-02`, savedAt: 1000 },
      { classId, date: `${ym}-03`, savedAt: 1000 },
    ]);
    await db.attendance.bulkPut([
      { classId, studentRef: s1, date: todayKey, status: 'អច្ប' },
      { classId, studentRef: s1, date: `${ym}-02`, status: 'ច្ប' },
      { classId, studentRef: s2, date: `${ym}-03`, status: 'ឈ' },
    ]);

    // Backup was 10 days ago -> overdue (>= 7 days -> orange card)
    const tenDaysAgo = Date.now() - 10 * 86_400_000;
    await setSetting('lastBackupAt', tenDaysAgo);

    useAppStore.setState({
      selectedClassId: classId,
      selectedMonth: ym,
      useKhmerNumerals: false,
    });

    render(<DashboardView profile={TEST_PROFILE} />);

    await waitFor(() => {
      const card = screen.getByTestId('backup-reminder-card');
      expect(card.className).toContain('bg-orange-50');
      expect(card.textContent).toContain('10 ថ្ងៃមុន');
      expect(card.textContent).toContain('ថ្ងៃទី ');
      expect(card.textContent).toContain('ម៉ោង ');
      expect(screen.getAllByText('កែវ ម៉ាលី').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByTestId('today-absences-count').className).toContain('text-[#ff3b30]');
    }, { timeout: 5000 });
  });

  it('shows មិនទាន់ហៅឈ្មោះ when today has no session, green 0 when taken with 0 absences, and storage persistence helper', async () => {
    const persistMock = vi.fn().mockResolvedValue(true);
    const persistedMock = vi.fn().mockResolvedValue(false);
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: { persisted: persistedMock, persist: persistMock },
    });

    const classId = await db.classes.add({
      name: '៧ក',
      gradeLevel: 7,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      createdAt: 1,
    });

    useAppStore.setState({
      selectedClassId: classId,
      useKhmerNumerals: false,
    });

    render(<DashboardView profile={TEST_PROFILE} />);

    await waitFor(() => {
      expect(screen.getByTestId('today-absences-untaken').textContent).toContain('មិនទាន់ហៅឈ្មោះ');
      expect(screen.getByTestId('storage-persist-warning').textContent).toContain(
        'Chrome → Install KruDesk'
      );
    });

    // Save today's session with 0 absences -> turns into green 0 នាក់
    await db.attendanceSessions.put({
      classId,
      date: toLocalDateKey(),
      savedAt: Date.now(),
    });
    await waitFor(() => {
      expect(screen.getByTestId('today-absences-count').className).toContain('text-[#34c759]');
    });

    fireEvent.click(screen.getByText('ស្នើសុំរក្សាទុកអចិន្ត្រៃយ៍'));
    await waitFor(() => {
      expect(persistMock).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('storage-persist-warning')).toBeNull();
    });
  });

  it('shows no Cloud sync banner and no local-backup warning when Cloud Sync is enabled', async () => {
    useSyncStore.setState({
      enabled: true,
      status: {
        state: 'synced',
        pendingCount: 0,
        lastSyncedAt: Date.now(),
        errorMessage: null,
      },
    });

    render(<DashboardView profile={TEST_PROFILE} />);

    await waitFor(() => {
      expect(screen.getByText(/សួស្ដី/)).toBeTruthy();
    });
    expect(screen.queryByTestId('backup-reminder-card')).toBeNull();
    expect(document.body.textContent).not.toContain('ទិន្នន័យត្រូវបានរក្សាទុកលើ Cloud ដោយស្វ័យប្រវត្តិ');
    expect(document.body.textContent).not.toContain('ទាញយក .json បន្ថែម');
    expect(screen.queryByTestId('storage-persist-warning')).toBeNull();
  });

  it('shows the school-year graph and opens the roll call of the clicked day', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 9) });
    try {
      const classId = await db.classes.add({
        name: '៨A',
        gradeLevel: 8,
        academicYear: '2026-2027',
        color: '#0071e3',
        subjects: [],
        createdAt: 1,
      });
      await db.attendanceSessions.put({ classId, date: '2026-12-21', savedAt: 1 });
      await db.holidays.put({ date: '2026-11-09', label: 'បុណ្យឯករាជ្យ' });
      useAppStore.setState({
        selectedClassId: classId,
        selectedMonth: '2026-12',
        useKhmerNumerals: false,
        pendingRollCallDate: null,
        activeView: 'dashboard',
      });

      const { container } = render(<DashboardView profile={TEST_PROFILE} />);
      const cell = (key: string) => container.querySelector<HTMLElement>(`[data-date="${key}"]`);

      await waitFor(() => {
        expect(cell('2026-12-21')?.dataset.state).toBe('taken');
        expect(cell('2026-11-09')?.dataset.state).toBe('holiday');
      }, { timeout: 5000 });
      // A class without students has no average (never NaN)
      expect(screen.getByTestId('attendance-year-average').textContent).toContain('—');
      expect(screen.getByTestId('attendance-year-days').textContent).toContain('1');
      expect(screen.getByTestId('attendance-year-tip').textContent).toContain('ថ្ងៃនេះ 22 ធ្នូ');

      // Holidays and future days cannot be opened
      fireEvent.click(cell('2026-11-09')!);
      fireEvent.click(cell('2026-12-23')!);
      expect(useAppStore.getState().pendingRollCallDate).toBeNull();

      fireEvent.click(cell('2026-12-18')!);
      expect(useAppStore.getState().pendingRollCallDate).toBe('2026-12-18');
      expect(useAppStore.getState().activeView).toBe('attendance');
    } finally {
      vi.useRealTimers();
    }
  });
});
