// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import { db, getUserDbName, openDbForUser, saveProfile } from '../../db/database';
import {
  deactivateUserDatabase,
  setPageReloadHandlerForTest,
  useAuthStore,
} from '../../features/auth/useAuthStore';
import { useAppStore } from '../../store/useAppStore';

describe('App startup diagnostics & 12 s escape hatch', () => {
  beforeEach(async () => {
    await db.settings.clear();
    useAppStore.setState({
      activeView: 'dashboard',
      toasts: [],
      theme: 'light',
      hydratePreferences: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    setPageReloadHandlerForTest(null);
    deactivateUserDatabase();
    cleanup();
  });

  it('shows diagnostic gate line without personal info, and reveals reload + sign-in retry buttons after 12 s while preserving IndexedDB data', async () => {
    // Seed user DB in IndexedDB before enabling fake timers (fake-indexeddb schedules microtasks/timers)
    const uid = 'uid-secret-teacher-123';
    await openDbForUser(uid);
    const userDbName = getUserDbName(uid);
    await saveProfile({
      teacherName: 'គ្រូ សុខា',
      schoolName: 'វិទ្យាល័យ សាកល្បង',
      directorName: 'នាយក សាកល្បង',
      academicYear: '2026-2027',
      province: 'កណ្ដាល',
    });

    vi.useFakeTimers();

    const reloadSpy = vi.fn();
    setPageReloadHandlerForTest(reloadSpy);

    const signOutSpy = vi.fn(async () => {
      // Simulate store clearing without deleting IndexedDB
      deactivateUserDatabase();
      useAuthStore.setState({ user: null, status: null, authReady: true, userDbReady: false });
    });

    useAuthStore.setState({
      authReady: true,
      authRequired: true,
      user: {
        uid,
        email: 'teacher-secret@example.com',
        displayName: 'Teacher Secret',
        photoURL: null,
      },
      status: 'approved',
      isAdmin: true,
      userDbReady: false,
      activeDbName: userDbName,
      initAuth: vi.fn(() => () => {}),
      signOut: signOutSpy,
    });

    render(<App />);

    expect(
      screen.getByText('កំពុងរៀបចំប្រព័ន្ធ និងទិន្នន័យក្នុងម៉ាស៊ីន (IndexedDB)...')
    ).toBeTruthy();

    const diag = screen.getByTestId('startup-diagnostics').textContent || '';
    expect(diag).toBe('auth:✓ user:✓ approved:✓ db:✗ profile:✗ prefs:✓');
    // Must contain no personal data (no uid, email, or name)
    expect(diag).not.toContain('teacher-secret@example.com');
    expect(diag).not.toContain(uid);
    expect(diag).not.toContain('Teacher Secret');

    // Escape controls stay hidden before 12 s
    expect(screen.queryByRole('button', { name: 'ព្យាយាមម្ដងទៀត' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'ចូលប្រើម្ដងទៀត' })).toBeNull();

    // Advance 12 s -> hint and both recovery buttons appear
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12_000);
    });

    expect(
      screen.getByText('បើនៅតែជាប់ សូមថតអេក្រង់នេះផ្ញើមកអ្នកគ្រប់គ្រង')
    ).toBeTruthy();
    const retryBtn = screen.getByRole('button', { name: 'ព្យាយាមម្ដងទៀត' });
    const reloginBtn = screen.getByRole('button', { name: 'ចូលប្រើម្ដងទៀត' });

    fireEvent.click(retryBtn);
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.click(reloginBtn);
    });
    expect(signOutSpy).toHaveBeenCalledTimes(1);

    // IndexedDB profile in KruDeskDB_<uid> must NOT have been deleted
    vi.useRealTimers();
    await openDbForUser(uid);
    const savedProfile = await db.settings.get('profile');
    expect((savedProfile?.value as { teacherName?: string } | undefined)?.teacherName).toBe('គ្រូ សុខា');
  });

  it('shows auth:✗ on loading screen when !authReady', () => {
    useAuthStore.setState({
      authReady: false,
      authRequired: true,
      user: null,
      status: null,
      isAdmin: false,
      userDbReady: false,
      initAuth: vi.fn(() => () => {}),
    });

    render(<App />);
    const diag = screen.getByTestId('startup-diagnostics').textContent || '';
    expect(diag).toBe('auth:✗ user:✗ approved:✗ db:✗ profile:✗ prefs:✓');
  });
});
