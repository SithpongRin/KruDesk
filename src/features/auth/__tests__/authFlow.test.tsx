// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  clearCachedAuthStatus,
  readCachedAuthStatus,
  writeCachedAuthStatus,
} from '../authCache';
import {
  isMobileOrTouchDevice,
  isStandalonePwa,
  sanitizeDisplayName,
  sanitizePhotoURL,
  signInWithGoogle,
} from '../authService';
import { LoginScreen } from '../LoginScreen';
import { AuthStatusScreen } from '../AuthStatusScreen';
import { AdminUsersView } from '../AdminUsersView';
import {
  activateUserDatabase,
  deactivateUserDatabase,
  getOpenedDbUid,
  handleRevokedOrUnapprovedStatus,
  setPageReloadHandlerForTest,
  useAuthStore,
} from '../useAuthStore';
import { useTemplateStore } from '../../../store/useTemplateStore';
import { AppleSidebar } from '../../../components/layout/AppleSidebar';

const {
  mockSignInWithPopup,
  mockSignInWithRedirect,
  MockGoogleAuthProvider,
  mockOnAuthStateChanged,
  mockGetRedirectResult,
  mockIsFirebaseConfigured,
} = vi.hoisted(() => {
  const popupMock = vi.fn();
  const redirectMock = vi.fn();
  const onAuthStateChangedMock = vi.fn();
  const getRedirectResultMock = vi.fn().mockResolvedValue(null);
  const isFirebaseConfiguredMock = vi.fn().mockReturnValue(false);
  class ProviderMock {
    setCustomParameters = vi.fn();
  }
  return {
    mockSignInWithPopup: popupMock,
    mockSignInWithRedirect: redirectMock,
    MockGoogleAuthProvider: ProviderMock,
    mockOnAuthStateChanged: onAuthStateChangedMock,
    mockGetRedirectResult: getRedirectResultMock,
    mockIsFirebaseConfigured: isFirebaseConfiguredMock,
  };
});

vi.mock('../../../services/firebase/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../services/firebase/client')>();
  return {
    ...actual,
    isFirebaseConfigured: mockIsFirebaseConfigured,
    getFirebaseServices: vi.fn().mockResolvedValue({ auth: { currentUser: null } }),
  };
});

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: MockGoogleAuthProvider,
  signInWithPopup: mockSignInWithPopup,
  signInWithRedirect: mockSignInWithRedirect,
  onAuthStateChanged: mockOnAuthStateChanged,
  getRedirectResult: mockGetRedirectResult,
}));

describe('Auth & Admin UI and offline cache (§4)', () => {
  beforeEach(() => {
    clearCachedAuthStatus();
    useAuthStore.setState({
      authReady: true,
      authRequired: true,
      user: null,
      status: null,
      isAdmin: false,
      isChecking: false,
      isSigningIn: false,
      authError: null,
      pendingUsersCount: 0,
      managedUsers: [],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    mockIsFirebaseConfigured.mockReturnValue(false);
    mockGetRedirectResult.mockResolvedValue(null);
    setPageReloadHandlerForTest(null);
    deactivateUserDatabase();
    cleanup();
  });

  it('caches offline auth status per-uid only and never returns it for a different uid', () => {
    writeCachedAuthStatus({
      uid: 'uid-teacher-1',
      email: 't1@example.com',
      status: 'approved',
      isAdmin: false,
      checkedAt: 1700000000000,
    });

    const hit = readCachedAuthStatus('uid-teacher-1');
    expect(hit).toEqual({
      uid: 'uid-teacher-1',
      email: 't1@example.com',
      status: 'approved',
      isAdmin: false,
      checkedAt: 1700000000000,
    });

    // Different uid on the same computer must NEVER inherit uid-teacher-1's approved cache
    expect(readCachedAuthStatus('uid-teacher-2')).toBeNull();

    clearCachedAuthStatus();
    expect(readCachedAuthStatus('uid-teacher-1')).toBeNull();
  });

  it('sanitizes displayName (<= 200 chars) and photoURL (<= 2048 chars)', () => {
    expect(sanitizeDisplayName('  គ្រូ សុខា  ')).toBe('គ្រូ សុខា');
    expect(sanitizeDisplayName('')).toBeNull();
    expect(sanitizeDisplayName('ក'.repeat(500))?.length).toBe(200);

    expect(sanitizePhotoURL('https://example.com/a.png')).toBe('https://example.com/a.png');
    expect(sanitizePhotoURL('https://example.com/' + 'a'.repeat(2100))).toBeNull();
  });

  it('detects standalone PWA (Android and iOS) vs normal browser tabs', () => {
    // iPhone in standalone PWA mode (navigator.standalone = true)
    expect(
      isStandalonePwa({ standalone: true }, false)
    ).toBe(true);

    // Android installed PWA (display-mode: standalone)
    expect(
      isStandalonePwa({ standalone: false }, true)
    ).toBe(true);

    // Normal mobile/desktop browser tab (not standalone)
    expect(
      isStandalonePwa({ standalone: false }, false)
    ).toBe(false);
    expect(isStandalonePwa(undefined, false)).toBe(false);

    // Mobile vs desktop touch detection for popup-closed error hint
    expect(
      isMobileOrTouchDevice(
        { userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36', maxTouchPoints: 5 },
        false
      )
    ).toBe(true);
    expect(
      isMobileOrTouchDevice(
        { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0 },
        false
      )
    ).toBe(false);
  });

  it('signInWithGoogle uses signInWithRedirect in Android/iOS standalone PWA and signInWithPopup in normal browser tab', async () => {
    mockSignInWithRedirect.mockResolvedValueOnce(undefined);
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: query === '(display-mode: standalone)' }))
    );
    await signInWithGoogle();
    expect(mockSignInWithRedirect).toHaveBeenCalledTimes(1);
    expect(mockSignInWithPopup).not.toHaveBeenCalled();

    vi.clearAllMocks();

    // iOS navigator.standalone === true
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    vi.stubGlobal('navigator', { standalone: true, userAgent: 'iPhone', maxTouchPoints: 5 });
    mockSignInWithRedirect.mockResolvedValueOnce(undefined);
    await signInWithGoogle();
    expect(mockSignInWithRedirect).toHaveBeenCalledTimes(1);
    expect(mockSignInWithPopup).not.toHaveBeenCalled();

    vi.clearAllMocks();

    // Normal browser tab
    vi.stubGlobal('navigator', { standalone: false, userAgent: 'Chrome', maxTouchPoints: 0 });
    mockSignInWithPopup.mockResolvedValueOnce(undefined);
    await signInWithGoogle();
    expect(mockSignInWithPopup).toHaveBeenCalledTimes(1);
    expect(mockSignInWithRedirect).not.toHaveBeenCalled();
  });

  it('shows mobile Chrome hint when popup is closed on mobile/touch device, and concise error on desktop', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    vi.stubGlobal('navigator', {
      standalone: false,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile',
      maxTouchPoints: 5,
    });
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' });

    await useAuthStore.getState().signIn();
    expect(useAuthStore.getState().authError).toBe(
      'ការចូលប្រើត្រូវបានបោះបង់។ សូមព្យាយាមម្ដងទៀត ឬបើក krudesk.vercel.app ក្នុង Chrome'
    );

    vi.stubGlobal('navigator', {
      standalone: false,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      maxTouchPoints: 0,
    });
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' });

    await useAuthStore.getState().signIn();
    expect(useAuthStore.getState().authError).toBe('ការចូលប្រើត្រូវបានបោះបង់។');
  });

  it('initAuth sets authReady=true with Khmer error after 15 s if onAuthStateChanged never fires, and normal handler still wins if it fires later', async () => {
    vi.useFakeTimers();
    mockIsFirebaseConfigured.mockReturnValue(true);
    useAuthStore.setState({
      authReady: false,
      authRequired: true,
      user: null,
      status: null,
      isAdmin: false,
      authError: null,
      userDbReady: false,
    });

    let capturedCallback: ((user: unknown) => Promise<void>) | null = null;
    mockOnAuthStateChanged.mockImplementation((_auth, cb) => {
      capturedCallback = cb;
      return vi.fn();
    });

    const cleanupAuth = useAuthStore.getState().initAuth();
    // Flush Promise.all([getFirebaseServices(), import('firebase/auth')])
    await vi.advanceTimersByTimeAsync(0);
    expect(useAuthStore.getState().authReady).toBe(false);

    // Advance 14.9 s -> still waiting
    await vi.advanceTimersByTimeAsync(14_900);
    expect(useAuthStore.getState().authReady).toBe(false);

    // Advance past 15 s -> safety timeout shows LoginScreen with Khmer message
    await vi.advanceTimersByTimeAsync(200);
    expect(useAuthStore.getState().authReady).toBe(true);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().authError).toBeTruthy();

    // If Firebase fires later (e.g. signed-out null event), normal handler still wins and clears error
    expect(capturedCallback).toBeTypeOf('function');
    await capturedCallback!(null);
    expect(useAuthStore.getState().authReady).toBe(true);
    expect(useAuthStore.getState().authError).toBeNull();

    cleanupAuth();
  });

  it('renders LoginScreen with Google sign-in button and admin approval notice', () => {
    const signInSpy = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ signIn: signInSpy, authError: 'ការចូលប្រើត្រូវបានបោះបង់។' });

    render(<LoginScreen />);

    expect(screen.getByText('ចូលប្រើដោយ Google')).toBeTruthy();
    expect(screen.getByText('ត្រូវការការអនុញ្ញាតពី Admin')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('ការចូលប្រើត្រូវបានបោះបង់។');

    fireEvent.click(screen.getByText('ចូលប្រើដោយ Google'));
    expect(signInSpy).toHaveBeenCalledTimes(1);
  });

  it('renders pending, rejected, and disabled status screens with email and sign-out button', () => {
    const recheckSpy = vi.fn().mockResolvedValue(undefined);
    const signOutSpy = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({
      user: {
        uid: 'u1',
        email: 'teacher@example.com',
        displayName: 'គ្រូ សាកល្បង',
        photoURL: null,
      },
      recheckStatus: recheckSpy,
      signOut: signOutSpy,
    });

    const { rerender } = render(<AuthStatusScreen status="pending" />);
    expect(
      screen.getByText('គណនីរបស់អ្នកកំពុងរង់ចាំការអនុញ្ញាតពី Admin')
    ).toBeTruthy();
    expect(screen.getByText('teacher@example.com')).toBeTruthy();
    fireEvent.click(screen.getByText('ពិនិត្យម្ដងទៀត'));
    expect(recheckSpy).toHaveBeenCalledTimes(1);

    rerender(<AuthStatusScreen status="rejected" />);
    expect(screen.getByText('សំណើរបស់អ្នកមិនត្រូវបានអនុញ្ញាតទេ')).toBeTruthy();
    expect(screen.queryByText('ពិនិត្យម្ដងទៀត')).toBeNull();

    rerender(<AuthStatusScreen status="disabled" />);
    expect(
      screen.getByText('គណនីរបស់អ្នកត្រូវបានផ្អាក សូមទាក់ទង Admin')
    ).toBeTruthy();

    fireEvent.click(screen.getByText('ចាកចេញ'));
    expect(signOutSpy).toHaveBeenCalledTimes(1);
  });

  it('renders AdminUsersView and Sidebar menu item only for admin, hides action buttons on admin own row, and shows pending badge on គ្រប់គ្រងអ្នកប្រើ', () => {
    // Non-admin: AdminUsersView renders nothing and Sidebar hides គ្រប់គ្រងអ្នកប្រើ
    useAuthStore.setState({
      isAdmin: false,
      user: {
        uid: 'u-normal',
        email: 'teacher@example.com',
        displayName: 'គ្រូ ធម្មតា',
        photoURL: null,
      },
    });
    const { container, unmount } = render(
      <>
        <AppleSidebar
          profile={{
            teacherName: 'គ្រូ ធម្មតា',
            schoolName: 'សាលាសាកល្បង',
            directorName: 'នាយក',
            academicYear: '2026-2027',
          }}
        />
        <AdminUsersView onClose={() => {}} />
      </>
    );
    expect(screen.queryByText('គ្រប់គ្រងអ្នកប្រើ')).toBeNull();
    expect(container.querySelector('aside h1, h1')?.textContent).toBe('KruDesk');
    unmount();

    // Admin user with pending, approved (including own admin doc), and disabled users
    useAuthStore.setState({
      isAdmin: true,
      pendingUsersCount: 1,
      user: {
        uid: 'u-admin',
        email: 'admin@example.com',
        displayName: 'Admin Teacher',
        photoURL: null,
      },
      managedUsers: [
        {
          uid: 'u-pending',
          email: 'pending@example.com',
          displayName: 'គ្រូ រង់ចាំ',
          photoURL: null,
          status: 'pending',
          createdAtMs: 1700000000000,
          reviewedAtMs: null,
          reviewedBy: null,
        },
        {
          uid: 'u-admin',
          email: 'admin@example.com',
          displayName: 'Admin Teacher',
          photoURL: null,
          status: 'approved',
          createdAtMs: 1700000000000,
          reviewedAtMs: null,
          reviewedBy: null,
        },
        {
          uid: 'u-approved',
          email: 'approved@example.com',
          displayName: 'គ្រូ អនុញ្ញាត',
          photoURL: null,
          status: 'approved',
          createdAtMs: 1700000000000,
          reviewedAtMs: null,
          reviewedBy: 'admin@example.com',
        },
        {
          uid: 'u-disabled',
          email: 'disabled@example.com',
          displayName: 'គ្រូ ផ្អាក',
          photoURL: null,
          status: 'disabled',
          createdAtMs: 1700000000000,
          reviewedAtMs: null,
          reviewedBy: 'admin@example.com',
        },
      ],
    });

    render(
      <>
        <AppleSidebar
          profile={{
            teacherName: 'Admin Teacher',
            schoolName: 'សាលាសាកល្បង',
            directorName: 'នាយក',
            academicYear: '2026-2027',
          }}
        />
        <AdminUsersView onClose={() => {}} />
      </>
    );

    // Sidebar pending count badge is visible on គ្រប់គ្រងអ្នកប្រើ
    const badges = screen.getAllByLabelText('ចំនួនអ្នករង់ចាំអនុញ្ញាត');
    expect(badges.length).toBeGreaterThanOrEqual(1);
    expect(badges[0]?.closest('button')?.getAttribute('aria-label')).toBe('គ្រប់គ្រងអ្នកប្រើ');

    // Pending tab shows pending user with «អនុញ្ញាត» and «បដិសេធ»
    expect(screen.getByText('គ្រូ រង់ចាំ')).toBeTruthy();
    expect(screen.getByText('អនុញ្ញាត')).toBeTruthy();
    expect(screen.getByText('បដិសេធ')).toBeTruthy();

    // Switch to «បានអនុញ្ញាត» tab: both Admin Teacher and គ្រូ អនុញ្ញាត are listed,
    // but only 1 «ផ្អាក» button is rendered (Admin's own row has no «ផ្អាក» button!)
    fireEvent.click(screen.getByRole('button', { name: /បានអនុញ្ញាត/ }));
    expect(screen.getByText('គ្រូ អនុញ្ញាត')).toBeTruthy();
    expect(screen.getAllByText('ផ្អាក').length).toBe(1);

    // Switch to «បានបដិសេធ/ផ្អាក» tab: shows «បើកវិញ»
    fireEvent.click(screen.getByRole('button', { name: /បានបដិសេធ\/ផ្អាក/ }));
    expect(screen.getByText('គ្រូ ផ្អាក')).toBeTruthy();
    expect(screen.getByText('បើកវិញ')).toBeTruthy();
  });

  it('reloads page and resets in-memory stores on account switch or status downgrade from approved without looping', async () => {
    const reloadSpy = vi.fn();
    setPageReloadHandlerForTest(reloadSpy);

    // 1. User A opens their database and initializes useTemplateStore in memory
    const first = await activateUserDatabase('uid-user-a');
    expect(first.reloaded).toBe(false);
    expect(getOpenedDbUid()).toBe('uid-user-a');

    useTemplateStore.setState({
      isInitialized: true,
      isCustomized: true,
    });

    // 2. Switching directly to User B while User A's DB is open resets stores and reloads
    const second = await activateUserDatabase('uid-user-b');
    expect(second.reloaded).toBe(true);
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(getOpenedDbUid()).toBeNull();
    expect(useTemplateStore.getState().isInitialized).toBe(false);
    expect(useTemplateStore.getState().isCustomized).toBe(false);

    // After reload, User B opens cleanly as the first account of the new page load (no loop)
    reloadSpy.mockClear();
    const afterReloadB = await activateUserDatabase('uid-user-b');
    expect(afterReloadB.reloaded).toBe(false);
    expect(reloadSpy).toHaveBeenCalledTimes(0);
    expect(getOpenedDbUid()).toBe('uid-user-b');

    // 3. Status downgrade from approved -> disabled updates cache, resets stores, and reloads once
    useTemplateStore.setState({ isInitialized: true });
    const didReloadOnDisable = handleRevokedOrUnapprovedStatus(
      'uid-user-b',
      'b@example.com',
      'disabled',
      true
    );
    expect(didReloadOnDisable).toBe(true);
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(getOpenedDbUid()).toBeNull();
    expect(useTemplateStore.getState().isInitialized).toBe(false);
    expect(readCachedAuthStatus('uid-user-b')?.status).toBe('disabled');

    // On the reloaded page, cached status is already 'disabled' (wasPreviouslyApprovedInSession = false) -> no loop!
    reloadSpy.mockClear();
    const didReloadAgain = handleRevokedOrUnapprovedStatus(
      'uid-user-b',
      'b@example.com',
      'disabled',
      false
    );
    expect(didReloadAgain).toBe(false);
    expect(reloadSpy).toHaveBeenCalledTimes(0);
  });
});
