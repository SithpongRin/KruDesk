// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MobileBottomNav } from '../MobileBottomNav';
import { AppleHeader } from '../AppleHeader';
import { App } from '../../../app/App';
import { db, saveProfile } from '../../../db/database';
import { useAppStore } from '../../../store/useAppStore';
import { useAuthStore } from '../../../features/auth/useAuthStore';
import { PHONE_MEDIA_QUERY, useIsPhone } from '../../../utils/useIsPhone';

function mockMatchMedia(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<(e: MediaQueryListEvent) => void>();

  const mql = {
    media: PHONE_MEDIA_QUERY,
    get matches() {
      return matches;
    },
    onchange: null,
    addEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => {
      listeners.add(cb);
    },
    removeEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => {
      listeners.delete(cb);
    },
    addListener: (cb: (e: MediaQueryListEvent) => void) => {
      listeners.add(cb);
    },
    removeListener: (cb: (e: MediaQueryListEvent) => void) => {
      listeners.delete(cb);
    },
    dispatchEvent: () => true,
  } as unknown as MediaQueryList;

  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(mql));

  return {
    setMatches(next: boolean) {
      matches = next;
      const evt = { matches: next, media: PHONE_MEDIA_QUERY } as MediaQueryListEvent;
      listeners.forEach((cb) => cb(evt));
    },
  };
}

const PhoneHookProbe: React.FC = () => {
  const isPhone = useIsPhone();
  return <span data-testid="is-phone-probe">{String(isPhone)}</span>;
};

describe('Phone-only navigation, header, and App guard', () => {
  beforeEach(async () => {
    await db.settings.clear();
    await db.classes.clear();
    await db.students.clear();
    useAppStore.setState({
      activeView: 'dashboard',
      selectedClassId: null,
      useKhmerNumerals: false,
      hasUnsavedAttendance: false,
    });
    useAuthStore.setState({
      authReady: true,
      authRequired: false,
      user: null,
      status: 'approved',
      isAdmin: false,
      pendingUsersCount: 0,
      userDbReady: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('useIsPhone returns false when matchMedia is missing and tracks viewport changes', () => {
    vi.stubGlobal('matchMedia', undefined);
    render(<PhoneHookProbe />);
    expect(screen.getByTestId('is-phone-probe').textContent).toBe('false');

    cleanup();
    const ctrl = mockMatchMedia(true);
    const { rerender } = render(<PhoneHookProbe />);
    expect(screen.getByTestId('is-phone-probe').textContent).toBe('true');

    act(() => {
      ctrl.setMatches(false);
    });
    rerender(<PhoneHookProbe />);
    expect(screen.getByTestId('is-phone-probe').textContent).toBe('false');
  });

  it('MobileBottomNav shows only attendance, students, settings (+ adminUsers for admin) and no More sheet', () => {
    mockMatchMedia(true);
    const { rerender } = render(<MobileBottomNav />);

    expect(screen.getByText('បញ្ជីវត្តមាន')).toBeTruthy();
    expect(screen.getByText('សិស្ស')).toBeTruthy();
    expect(screen.getByText('ការកំណត់')).toBeTruthy();
    expect(screen.queryByText('ច្រើនទៀត')).toBeNull();
    expect(screen.queryByText('ផ្ទាំងដើម')).toBeNull();
    expect(screen.queryByText('បញ្ជីពិន្ទុ')).toBeNull();
    expect(screen.queryByText('កាតសិស្ស')).toBeNull();
    expect(screen.queryByText('គ្រប់គ្រងអ្នកប្រើ')).toBeNull();

    act(() => {
      useAuthStore.setState({ isAdmin: true, pendingUsersCount: 3 });
    });
    rerender(<MobileBottomNav />);
    expect(screen.getByText('អ្នកប្រើ')).toBeTruthy();
    expect(screen.queryByText('គ្រប់គ្រងអ្នកប្រើ')).toBeNull();
    expect(screen.getByLabelText('ចំនួនអ្នករង់ចាំអនុញ្ញាត').textContent).toBe('3');
  });

  it('AppleHeader removes hamburger and page title on phone, and keeps class/month/logout usable', () => {
    mockMatchMedia(true);
    useAppStore.setState({ activeView: 'scores' });
    useAuthStore.setState({
      user: {
        uid: 'u1',
        email: 'teacher@example.com',
        displayName: 'Teacher',
        photoURL: null,
      } as any,
    });

    render(<AppleHeader />);

    expect(screen.queryByLabelText('បើកម៉ឺនុយរុករក')).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(screen.getByLabelText('ជ្រើសថ្នាក់')).toBeTruthy();
    expect(screen.getByLabelText('ជ្រើសខែ')).toBeTruthy();
    expect(screen.getByLabelText('ជ្រើសឆ្នាំ')).toBeTruthy();
    expect(screen.getByLabelText('ចាកចេញ')).toBeTruthy();
  });

  it('AppleHeader asks for confirmation before logging out on both phone and desktop', async () => {
    for (const isPhoneViewport of [true, false]) {
      mockMatchMedia(isPhoneViewport);
      const signOutSpy = vi.fn().mockResolvedValue(undefined);
      useAuthStore.setState({
        user: {
          uid: 'u1',
          email: 'teacher@example.com',
          displayName: 'Teacher',
          photoURL: null,
        } as any,
        signOut: signOutSpy,
      });

      render(<AppleHeader />);

      // Clicking logout opens confirmation modal without signing out immediately
      fireEvent.click(screen.getByLabelText('ចាកចេញ'));
      expect(screen.getByText('ចាកចេញពីគណនី?')).toBeTruthy();
      expect(signOutSpy).not.toHaveBeenCalled();

      // Clicking បោះបង់ cancels logout and keeps user signed in
      fireEvent.click(screen.getByRole('button', { name: 'បោះបង់' }));
      expect(screen.queryByText('ចាកចេញពីគណនី?')).toBeNull();
      expect(signOutSpy).not.toHaveBeenCalled();

      // Re-open and confirm logout
      fireEvent.click(screen.getByLabelText('ចាកចេញ'));
      const logoutButtons = screen.getAllByRole('button', { name: 'ចាកចេញ' });
      expect(logoutButtons.length).toBe(2);
      fireEvent.click(logoutButtons[1]);
      expect(signOutSpy).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('ចាកចេញពីគណនី?')).toBeNull();

      cleanup();
    }
  });

  it('App redirects disallowed views to attendance on phone and restores desktop view when resized back', async () => {
    const ctrl = mockMatchMedia(true);
    await saveProfile({
      teacherName: 'គ្រូ សាកល្បង',
      schoolName: 'សាលា សាកល្បង',
      directorName: 'នាយក សាកល្បង',
      academicYear: '2026-2027',
      province: 'កណ្ដាល',
    });
    useAppStore.setState({ activeView: 'scores' });

    render(<App />);

    await waitFor(
      () => {
        expect(screen.getByText('មិនទាន់មានថ្នាក់រៀននៅឡើយទេ')).toBeTruthy();
        expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
      },
      { timeout: 5000 }
    );
    // Stored desktop preference in store is not overwritten
    expect(useAppStore.getState().activeView).toBe('scores');

    act(() => {
      ctrl.setMatches(false);
    });

    await waitFor(
      () => {
        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('បញ្ជីពិន្ទុ');
      },
      { timeout: 5000 }
    );
  });
});
