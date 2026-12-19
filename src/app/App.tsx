import React, { Suspense, lazy, useEffect, useState } from 'react';
import { KruDeskWordmark } from '../components/common/KruDeskWordmark';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { db, saveProfile } from '../db/database';
import { applyThemeToHtml, useAppStore } from '../store/useAppStore';
import type { Profile } from '../types/domain';
import { CAMBODIA_PROVINCES } from '../lib/provinces';
import { AppleSidebar, isPhoneAllowedView } from '../components/layout/AppleSidebar';
import { useIsPhone } from '../utils/useIsPhone';
import { AppleHeader } from '../components/layout/AppleHeader';
import { SyncErrorBanner } from '../components/layout/SyncStatusBadge';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { OnboardingView } from '../components/layout/OnboardingView';
import { AppleModal } from '../components/common/AppleModal';
import { AppleButton } from '../components/common/AppleButton';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { UpdatePrompt } from '../components/common/UpdatePrompt';
import { PdfPreviewModal } from '../components/common/PdfPreviewModal';
import { AuthStatusScreen } from '../features/auth/AuthStatusScreen';
import { LoginScreen } from '../features/auth/LoginScreen';
import { triggerPageReload, useAuthStore } from '../features/auth/useAuthStore';
import { FirstSignInConflictModal } from '../features/sync/FirstSignInConflictModal';
import { LegacyImportModal } from '../features/sync/LegacyImportModal';
import { useSyncStore } from '../services/sync/useSyncStore';
import { AiAssistant } from '../features/ai/AiAssistant';

const DashboardView = lazy(() =>
  import('../features/dashboard/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const SettingsView = lazy(() =>
  import('../features/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const StudentsView = lazy(() =>
  import('../features/students/StudentsView').then((m) => ({ default: m.StudentsView }))
);
const RosterView = lazy(() =>
  import('../features/roster/RosterView').then((m) => ({ default: m.RosterView }))
);
const AttendanceView = lazy(() =>
  import('../features/attendance/AttendanceView').then((m) => ({ default: m.AttendanceView }))
);
const ScoresView = lazy(() =>
  import('../features/scores/ScoresView').then((m) => ({ default: m.ScoresView }))
);
const SubjectScoreEntryView = lazy(() =>
  import('../features/scores/SubjectScoreEntryView').then((m) => ({
    default: m.SubjectScoreEntryView,
  }))
);
const MonthlyResultsView = lazy(() =>
  import('../features/results/MonthlyResultsView').then((m) => ({
    default: m.MonthlyResultsView,
  }))
);
const ReportCardsView = lazy(() =>
  import('../features/results/ReportCardsView').then((m) => ({
    default: m.ReportCardsView,
  }))
);
const HonorRollView = lazy(() =>
  import('../features/results/HonorRollView').then((m) => ({
    default: m.HonorRollView,
  }))
);
const CertificatesView = lazy(() =>
  import('../features/results/CertificatesView').then((m) => ({
    default: m.CertificatesView,
  }))
);
const CardsView = lazy(() =>
  import('../features/cards/CardsView').then((m) => ({ default: m.CardsView }))
);
const BranchCommitteeView = lazy(() =>
  import('../features/branchCommittee/BranchCommitteeView').then((m) => ({
    default: m.BranchCommitteeView,
  }))
);
const CleaningDutyView = lazy(() =>
  import('../features/cleaningDuty/CleaningDutyView').then((m) => ({
    default: m.CleaningDutyView,
  }))
);
const DutyRosterView = lazy(() =>
  import('../features/dutyRoster/DutyRosterView').then((m) => ({
    default: m.DutyRosterView,
  }))
);
const StudentFillSheetView = lazy(() =>
  import('../features/studentFillSheet/StudentFillSheetView').then((m) => ({
    default: m.StudentFillSheetView,
  }))
);
const ClassCommitteeView = lazy(() =>
  import('../features/classCommittee/ClassCommitteeView').then((m) => ({
    default: m.ClassCommitteeView,
  }))
);
const AdminUsersView = lazy(() =>
  import('../features/auth/AdminUsersView').then((m) => ({ default: m.AdminUsersView }))
);

export const App: React.FC = () => {
  const { activeView, toasts, removeToast, theme, hydratePreferences, setIsOnline } =
    useAppStore();
  const {
    authReady,
    authRequired,
    user,
    status,
    isAdmin,
    activeDbName,
    userDbReady,
    initAuth,
    signOut,
  } = useAuthStore();
  const {
    enabled: syncEnabled,
    firstSignInPhase,
    firstSignInSlow,
    retryFirstSignIn,
    deferFirstSignInToLocal,
  } = useSyncStore();
  const [isReady, setIsReady] = useState(false);

  const canAccessUserDb =
    !authRequired || (Boolean(user) && (isAdmin || status === 'approved') && userDbReady);

  const profileQuery = useLiveQuery(async () => {
    if (!canAccessUserDb) {
      return { loaded: false, profile: undefined };
    }
    const row = await db.settings.get('profile');
    return { loaded: true, profile: row?.value as Profile | undefined };
  }, [canAccessUserDb, activeDbName]);
  const isProfileLoaded = profileQuery?.loaded === true;
  const profile = profileQuery?.profile;

  useEffect(() => {
    return initAuth();
  }, [initAuth]);

  useEffect(() => {
    if (authRequired && !canAccessUserDb) {
      setIsReady(true);
      return;
    }
    hydratePreferences()
      .catch((e) => console.error('Failed to hydrate preferences:', e))
      .finally(() => setIsReady(true));
  }, [authRequired, canAccessUserDb, activeDbName, hydratePreferences]);

  // Keep system dark-mode listener active when theme === 'system'
  useEffect(() => {
    applyThemeToHtml(theme);
    if (theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeToHtml('system');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [setIsOnline]);

  const toastPortal = (
    <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-start gap-3 p-4 bg-white/95 dark:bg-[#2c2c2e]/95 backdrop-blur-xl rounded-2xl shadow-[0_10px_30px_rgba(0,0,0,0.14)] border border-black/[0.06] dark:border-white/[0.1]"
        >
          {toast.type === 'success' && (
            <CheckCircle2 size={18} className="text-[#34c759] shrink-0 mt-0.5" />
          )}
          {toast.type === 'error' && (
            <AlertCircle size={18} className="text-[#ff3b30] shrink-0 mt-0.5" />
          )}
          {toast.type === 'info' && (
            <Info size={18} className="text-[#0071e3] shrink-0 mt-0.5" />
          )}

          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
              {toast.title}
            </div>
            {toast.message && (
              <div className="text-[11px] text-[#86868b] dark:text-[#98989d] mt-0.5 leading-snug">
                {toast.message}
              </div>
            )}
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  const fn = toast.onAction;
                  removeToast(toast.id);
                  if (fn) void fn();
                }}
                className="mt-2 px-3 py-1 rounded-full bg-[#0071e3] text-white text-[11px] font-semibold hover:bg-[#0077ed] transition-colors"
              >
                {toast.actionLabel}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => removeToast(toast.id)}
            aria-label="បិទការជូនដំណឹង"
            className="text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );

  if (authReady && authRequired) {
    if (!user) {
      return (
        <>
          <LoginScreen />
          {toastPortal}
        </>
      );
    }
    if (!isAdmin && status !== 'approved') {
      return (
        <>
          <AuthStatusScreen status={status ?? 'pending'} />
          {toastPortal}
        </>
      );
    }
  }

  if (
    canAccessUserDb &&
    syncEnabled &&
    (firstSignInPhase === 'checking' ||
      firstSignInPhase === 'pulling' ||
      firstSignInPhase === 'uploading')
  ) {
    const progressLabel =
      firstSignInPhase === 'pulling'
        ? 'កំពុងទាញទិន្នន័យពី Cloud…'
        : firstSignInPhase === 'uploading'
          ? 'កំពុងបញ្ជូនទិន្នន័យទៅ Cloud…'
          : 'កំពុងពិនិត្យទិន្នន័យ Cloud…';

    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#f5f5f7] dark:bg-[#111214] px-6">
        <h2>
          <KruDeskWordmark className="text-4xl" />
        </h2>
        <p className="text-xs text-[#6e6e73] dark:text-[#98989d] mt-2 font-kantumruy">
          {firstSignInSlow ? 'អ៊ីនធឺណិតយឺត…' : progressLabel}
        </p>
        <div className="w-56 h-1.5 mt-4 rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-[#0071e3] animate-pulse" />
        </div>
        {firstSignInSlow && (
          <div className="mt-5 flex flex-col sm:flex-row items-center gap-2.5">
            <AppleButton
              variant="primary"
              size="sm"
              onClick={() => void retryFirstSignIn()}
            >
              ព្យាយាមម្ដងទៀត
            </AppleButton>
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={deferFirstSignInToLocal}
            >
              ប្រើក្នុងឧបករណ៍នេះសិន (sync ពេលក្រោយ)
            </AppleButton>
          </div>
        )}
        {toastPortal}
      </div>
    );
  }

  if (
    canAccessUserDb &&
    syncEnabled &&
    (firstSignInPhase === 'legacy-import' || firstSignInPhase === 'importing-legacy')
  ) {
    return (
      <div className="h-screen w-screen bg-[#f5f5f7] dark:bg-[#111214]">
        <LegacyImportModal />
        {toastPortal}
      </div>
    );
  }

  if (
    canAccessUserDb &&
    syncEnabled &&
    (firstSignInPhase === 'conflict' || firstSignInPhase === 'resolving')
  ) {
    return (
      <div className="h-screen w-screen bg-[#f5f5f7] dark:bg-[#111214]">
        <FirstSignInConflictModal />
        {toastPortal}
      </div>
    );
  }

  const diagnostics: StartupDiagnostics = {
    auth: authReady,
    user: !authRequired || Boolean(user),
    approved: !authRequired || isAdmin || status === 'approved',
    db: !authRequired || userDbReady,
    profile: isProfileLoaded,
    prefs: isReady,
  };

  return (
    <AppInner
      key={activeDbName}
      isReady={isReady && isProfileLoaded && authReady && canAccessUserDb}
      diagnostics={diagnostics}
      onSignOutAndRetry={signOut}
      profile={profile}
      activeView={activeView}
      isAdmin={isAdmin}
      toastPortal={toastPortal}
    />
  );
};

export interface StartupDiagnostics {
  auth: boolean;
  user: boolean;
  approved: boolean;
  db: boolean;
  profile: boolean;
  prefs: boolean;
}

export function formatStartupDiagnostics(d: StartupDiagnostics): string {
  return [
    `auth:${d.auth ? '✓' : '✗'}`,
    `user:${d.user ? '✓' : '✗'}`,
    `approved:${d.approved ? '✓' : '✗'}`,
    `db:${d.db ? '✓' : '✗'}`,
    `profile:${d.profile ? '✓' : '✗'}`,
    `prefs:${d.prefs ? '✓' : '✗'}`,
  ].join(' ');
}

const AppInner: React.FC<{
  isReady: boolean;
  diagnostics: StartupDiagnostics;
  onSignOutAndRetry: () => Promise<void>;
  profile: Profile | undefined;
  activeView: ReturnType<typeof useAppStore.getState>['activeView'];
  isAdmin: boolean;
  toastPortal: React.ReactNode;
}> = ({
  isReady,
  diagnostics,
  onSignOutAndRetry,
  profile,
  activeView,
  isAdmin,
  toastPortal,
}) => {
  const [provinceDismissed, setProvinceDismissed] = useState(false);
  const [selectedProvince, setSelectedProvince] = useState('កណ្ដាល');
  const [savingProvince, setSavingProvince] = useState(false);
  const [stuckTimedOut, setStuckTimedOut] = useState(false);
  const [retryingSignOut, setRetryingSignOut] = useState(false);
  const isPhone = useIsPhone();
  const {
    setActiveView,
    pendingViewAfterLeaveConfirm,
    confirmLeaveUnsavedAttendance,
    cancelLeaveUnsavedAttendance,
    settingsReturnView,
  } = useAppStore();

  const guardedView =
    isPhone && !isPhoneAllowedView(activeView, isAdmin)
      ? 'attendance'
      : activeView === 'adminUsers' && !isAdmin
        ? 'dashboard'
        : activeView;

  useEffect(() => {
    if (activeView === 'adminUsers' && !isAdmin) {
      setActiveView(isPhone ? 'attendance' : 'dashboard');
    }
  }, [activeView, isAdmin, isPhone, setActiveView]);

  useEffect(() => {
    if (isReady) {
      setStuckTimedOut(false);
      return;
    }
    const timer = setTimeout(() => {
      setStuckTimedOut(true);
    }, 12_000);
    return () => clearTimeout(timer);
  }, [isReady]);

  if (!isReady) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#f5f5f7] dark:bg-[#111214] px-6">
        <h2 className="animate-pulse">
          <KruDeskWordmark className="text-4xl" />
        </h2>
        <p className="text-xs text-[#86868b] mt-1 font-kantumruy text-center">
          កំពុងរៀបចំប្រព័ន្ធ និងទិន្នន័យក្នុងម៉ាស៊ីន (IndexedDB)...
        </p>
        <p
          data-testid="startup-diagnostics"
          className="text-[11px] font-mono text-[#86868b] dark:text-[#98989d] mt-1.5 text-center select-all"
        >
          {formatStartupDiagnostics(diagnostics)}
        </p>
        {stuckTimedOut && (
          <div className="mt-5 flex flex-col items-center gap-3 max-w-sm">
            <p className="text-xs text-[#6e6e73] dark:text-[#98989d] text-center font-kantumruy">
              បើនៅតែជាប់ សូមថតអេក្រង់នេះផ្ញើមកអ្នកគ្រប់គ្រង
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-2.5">
              <AppleButton
                variant="primary"
                size="sm"
                onClick={() => triggerPageReload()}
              >
                ព្យាយាមម្ដងទៀត
              </AppleButton>
              <AppleButton
                variant="secondary"
                size="sm"
                disabled={retryingSignOut}
                onClick={() => {
                  setRetryingSignOut(true);
                  void onSignOutAndRetry().finally(() => setRetryingSignOut(false));
                }}
              >
                ចូលប្រើម្ដងទៀត
              </AppleButton>
            </div>
          </div>
        )}
      </div>
    );
  }

  const hasValidProfile =
    profile &&
    profile.teacherName?.trim() &&
    profile.schoolName?.trim() &&
    profile.directorName?.trim();

  if (!hasValidProfile) {
    return (
      <>
        <OnboardingView />
        {toastPortal}
      </>
    );
  }

  // Settings is a pop-up: the view it was opened from stays rendered underneath.
  const baseView =
    guardedView === 'settings' || (guardedView === 'adminUsers' && isAdmin)
      ? (settingsReturnView ?? 'dashboard')
      : guardedView;

  const renderActiveView = () => {
    switch (baseView) {
      case 'dashboard':
        return <DashboardView profile={profile} />;
      case 'students':
        return <StudentsView profile={profile} />;
      case 'roster':
        return <RosterView profile={profile} />;
      case 'attendance':
        return <AttendanceView profile={profile} />;
      case 'scores':
        return <ScoresView profile={profile} />;
      case 'subjectScoreEntry':
        return <SubjectScoreEntryView profile={profile} />;
      case 'monthlyResults':
        return <MonthlyResultsView profile={profile} />;
      case 'reportCards':
        return <ReportCardsView profile={profile} />;
      case 'honorRoll':
        return <HonorRollView profile={profile} />;
      case 'certificates':
        return <CertificatesView profile={profile} />;
      case 'cards':
        return <CardsView profile={profile} />;
      case 'branchCommittee':
        return <BranchCommitteeView profile={profile} />;
      case 'cleaningDuty':
        return <CleaningDutyView profile={profile} />;
      case 'classCommittee':
        return <ClassCommitteeView profile={profile} />;
      case 'studentFillSheet':
        return <StudentFillSheetView profile={profile} />;
      case 'dutyRoster':
        return <DutyRosterView profile={profile} />;
      case 'adminUsers':
        return <DashboardView profile={profile} />;
      case 'settings':
        return <DashboardView profile={profile} />;
      default:
        return <DashboardView profile={profile} />;
    }
  };

  const showProvincePrompt = !profile.province?.trim() && !provinceDismissed;

  const handleSaveMissingProvince = async () => {
    if (!selectedProvince.trim()) return;
    setSavingProvince(true);
    try {
      await saveProfile({ ...profile, province: selectedProvince.trim() });
      setProvinceDismissed(true);
    } finally {
      setSavingProvince(false);
    }
  };

  return (
    <div className="ui-app-root flex h-screen w-screen overflow-hidden bg-[#f5f5f7] dark:bg-[#111214] print:block print:h-auto print:overflow-visible print:bg-white">
      <AppleSidebar profile={profile} />

      <div className="flex-1 flex flex-col h-screen overflow-hidden print:block print:h-auto print:overflow-visible">
        <AppleHeader />
        <SyncErrorBanner />

        <main style={{ scrollbarGutter: 'stable' }} className="flex-1 overflow-y-auto overflow-x-hidden pb-20 md:pb-6 print:overflow-visible print:pb-0">
          <Suspense
            fallback={
              <div className="p-8 text-center text-xs text-[#86868b]">កំពុងផ្ទុក...</div>
            }
          >
            <div key={baseView} className="motion-page">
              {renderActiveView()}
            </div>
          </Suspense>
        </main>
      </div>

      <MobileBottomNav />
      <AiAssistant />
      {guardedView === 'adminUsers' && isAdmin && (
        <Suspense fallback={null}>
          <AdminUsersView onClose={() => setActiveView(settingsReturnView ?? 'dashboard')} />
        </Suspense>
      )}
      {guardedView === 'settings' && (
        <Suspense fallback={null}>
          <SettingsView profile={profile} onClose={() => setActiveView(settingsReturnView ?? 'dashboard')} />
        </Suspense>
      )}
      {toastPortal}
      <PdfPreviewModal />

      {/* One-time prompt for existing profiles created before province field existed */}
      <AppleModal
        isOpen={showProvincePrompt}
        onClose={() => setProvinceDismissed(true)}
        title="ជ្រើសរើសខេត្ត / រាជធានី"
        subtitle="ប្រើសម្រាប់ក្បាលកាតសិស្ស (មន្ទីរអប់រំ យុវជន និងកីឡា...)"
        maxWidth="sm"
        footer={
          <>
            <AppleButton
              variant="secondary"
              size="sm"
              onClick={() => setProvinceDismissed(true)}
            >
              ពេលក្រោយ
            </AppleButton>
            <AppleButton
              variant="primary"
              size="sm"
              onClick={() => void handleSaveMissingProvince()}
              disabled={!selectedProvince.trim() || savingProvince}
            >
              រក្សាទុក
            </AppleButton>
          </>
        }
      >
        <div className="space-y-3">
          <label
            htmlFor="prompt-province-select"
            className="block text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]"
          >
            ខេត្ត ឬរាជធានី
          </label>
          <select
            id="prompt-province-select"
            value={selectedProvince}
            onChange={(e) => setSelectedProvince(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1]"
          >
            {CAMBODIA_PROVINCES.map((prov) => (
              <option key={prov} value={prov} className="dark:bg-[#1c1c1e]">
                {prov}
              </option>
            ))}
          </select>
        </div>
      </AppleModal>

      <ConfirmDialog
        isOpen={pendingViewAfterLeaveConfirm !== null}
        onClose={cancelLeaveUnsavedAttendance}
        onConfirm={confirmLeaveUnsavedAttendance}
        title="មិនទាន់បានរក្សាទុកការហៅឈ្មោះ"
        message="អ្នកមានការកែប្រែវត្តមានដែលមិនទាន់បានចុច «រក្សាទុក» ទេ។ តើអ្នកពិតជាចង់ចាកចេញដោយបោះបង់ការកែប្រែទាំងនោះមែនទេ?"
        confirmLabel="ចាកចេញដោយមិនរក្សាទុក"
        cancelLabel="ត្រឡប់ក្រោយ"
        variant="danger"
      />

      <UpdatePrompt />
    </div>
  );
};

export default App;
