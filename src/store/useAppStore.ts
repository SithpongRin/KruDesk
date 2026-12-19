import { create } from 'zustand';
import type { ThemeMode } from '../types/domain';
import { getSetting, setSetting } from '../db/database';
import { formatYearMonth, toLocalDateKey } from '../lib/khmerDate';

export type ActiveView =
  | 'dashboard'
  | 'students'
  | 'roster'
  | 'attendance'
  | 'scores'
  | 'subjectScoreEntry'
  | 'monthlyResults'
  | 'reportCards'
  | 'honorRoll'
  | 'certificates'
  | 'cards'
  | 'branchCommittee'
  | 'cleaningDuty'
  | 'dutyRoster'
  | 'classCommittee'
  | 'studentFillSheet'
  | 'adminUsers'
  | 'settings';

export const SIDEBAR_PINNED_STORAGE_KEY = 'krudesk.sidebarPinned';

function loadSidebarPinned(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_PINNED_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function saveSidebarPinned(pinned: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_PINNED_STORAGE_KEY, pinned ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message?: string;
  duration?: number;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
}

export function applyThemeToHtml(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);
}

interface AppState {
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  /** View shown behind the Settings pop-up; closing Settings returns here. */
  settingsReturnView: ActiveView | null;

  selectedClassId: number | null;
  setSelectedClassId: (classId: number | null) => void;

  selectedMonth: string; // YYYY-MM
  setSelectedMonth: (month: string) => void;

  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;

  useKhmerNumerals: boolean;
  sidebarPinned: boolean;
  setSidebarPinned: (pinned: boolean) => void;
  toggleSidebarPinned: () => void;
  setUseKhmerNumerals: (enabled: boolean) => void;

  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;

  isOnline: boolean;
  setIsOnline: (online: boolean) => void;

  isMobileSidebarOpen: boolean;
  setIsMobileSidebarOpen: (open: boolean) => void;
  toggleMobileSidebar: () => void;

  pendingOpenCreateClass: boolean;
  requestOpenCreateClass: () => void;
  clearPendingOpenCreateClass: () => void;

  pendingRollCallDate: string | null;
  requestOpenRollCall: (dateKey?: string) => void;
  clearPendingRollCallDate: () => void;

  /** A new app version has been downloaded and is waiting to be applied. */
  appUpdateReady: boolean;
  setAppUpdateReady: (ready: boolean) => void;
  /** The teacher closed the update pop-up (X / Later); it comes back when the app is reopened or shown again. */
  appUpdateDismissed: boolean;
  setAppUpdateDismissed: (dismissed: boolean) => void;

  hasUnsavedAttendance: boolean;
  setHasUnsavedAttendance: (dirty: boolean) => void;
  pendingViewAfterLeaveConfirm: ActiveView | null;
  confirmLeaveUnsavedAttendance: () => void;
  cancelLeaveUnsavedAttendance: () => void;

  hydratePreferences: () => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  activeView: 'dashboard',
  settingsReturnView: null,
  setActiveView: (view) =>
    set((state) => {
      // Settings and the user panel are pop-ups over the current view, which stays mounted underneath
      // (no unsaved-data guard needed).
      const isPopupView = (v: ActiveView) => v === 'settings' || v === 'adminUsers';
      if (isPopupView(view)) {
        if (state.activeView === view) return { isMobileSidebarOpen: false };
        if (isPopupView(state.activeView)) return { activeView: view, isMobileSidebarOpen: false };
        return { activeView: view, settingsReturnView: state.activeView, isMobileSidebarOpen: false };
      }
      if (state.activeView === 'attendance' && view !== 'attendance' && state.hasUnsavedAttendance) {
        return { pendingViewAfterLeaveConfirm: view, isMobileSidebarOpen: false };
      }
      return { activeView: view, isMobileSidebarOpen: false };
    }),

  selectedClassId: null,
  setSelectedClassId: (classId) => {
    set({ selectedClassId: classId });
    setSetting('selectedClassId', classId).catch(() => {});
  },

  selectedMonth: formatYearMonth(),
  setSelectedMonth: (month) => {
    set({ selectedMonth: month });
    setSetting('selectedMonth', month).catch(() => {});
  },

  theme: 'system',
  setTheme: (theme) => {
    set({ theme });
    applyThemeToHtml(theme);
    setSetting('theme', theme).catch(() => {});
  },

  useKhmerNumerals: false,
  sidebarPinned: loadSidebarPinned(),
  setSidebarPinned: (pinned) => {
    saveSidebarPinned(pinned);
    set({ sidebarPinned: pinned });
  },
  toggleSidebarPinned: () => {
    const next = !get().sidebarPinned;
    saveSidebarPinned(next);
    set({ sidebarPinned: next });
  },
  setUseKhmerNumerals: (enabled) => {
    set({ useKhmerNumerals: enabled });
    setSetting('useKhmerNumerals', enabled).catch(() => {});
  },

  toasts: [],
  addToast: (toast) => {
    const id = Math.random().toString(36).substring(2, 9);
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    if (toast.duration !== 0) {
      setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
      }, toast.duration ?? 4000);
    }
  },
  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  setIsOnline: (online) => set({ isOnline: online }),

  isMobileSidebarOpen: false,
  setIsMobileSidebarOpen: (open) => set({ isMobileSidebarOpen: open }),
  toggleMobileSidebar: () =>
    set((state) => ({ isMobileSidebarOpen: !state.isMobileSidebarOpen })),

  pendingOpenCreateClass: false,
  requestOpenCreateClass: () =>
    set({ activeView: 'students', pendingOpenCreateClass: true, isMobileSidebarOpen: false }),
  clearPendingOpenCreateClass: () => set({ pendingOpenCreateClass: false }),

  pendingRollCallDate: null,
  requestOpenRollCall: (dateKey) =>
    set({
      activeView: 'attendance',
      pendingRollCallDate: dateKey ?? toLocalDateKey(),
      isMobileSidebarOpen: false,
    }),
  clearPendingRollCallDate: () => set({ pendingRollCallDate: null }),

  appUpdateReady: false,
  setAppUpdateReady: (ready) => set({ appUpdateReady: ready }),
  appUpdateDismissed: false,
  setAppUpdateDismissed: (dismissed) => set({ appUpdateDismissed: dismissed }),

  hasUnsavedAttendance: false,
  setHasUnsavedAttendance: (dirty) => set({ hasUnsavedAttendance: dirty }),
  pendingViewAfterLeaveConfirm: null,
  confirmLeaveUnsavedAttendance: () =>
    set((state) => ({
      activeView: state.pendingViewAfterLeaveConfirm ?? state.activeView,
      pendingViewAfterLeaveConfirm: null,
      hasUnsavedAttendance: false,
    })),
  cancelLeaveUnsavedAttendance: () => set({ pendingViewAfterLeaveConfirm: null }),

  hydratePreferences: async () => {
    const [savedClassId, savedMonth, savedTheme, savedKhmerNumerals] = await Promise.all([
      getSetting<number | null>('selectedClassId'),
      getSetting<string>('selectedMonth'),
      getSetting<ThemeMode>('theme'),
      getSetting<boolean>('useKhmerNumerals'),
    ]);

    const theme: ThemeMode = savedTheme ?? 'system';
    applyThemeToHtml(theme);

    set({
      selectedClassId: savedClassId ?? null,
      selectedMonth: savedMonth || formatYearMonth(),
      theme,
      useKhmerNumerals: savedKhmerNumerals ?? false,
    });
  },
}));
