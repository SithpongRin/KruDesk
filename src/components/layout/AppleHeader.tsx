import React, { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Calendar, BookOpen, LogOut } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore, type ActiveView } from '../../store/useAppStore';
import { useAuthStore } from '../../features/auth/useAuthStore';
import { KHMER_MONTHS, parseYearMonth } from '../../lib/khmerDate';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { useIsPhone } from '../../utils/useIsPhone';
import { isPhoneAllowedView } from './AppleSidebar';
import { SyncStatusBadge } from './SyncStatusBadge';

const VIEW_TITLES: Record<ActiveView, string> = {
  dashboard: 'ផ្ទាំងដើម',
  students: 'សិស្ស',
  roster: 'បញ្ជីហៅឈ្មោះ',
  attendance: 'បញ្ជីវត្តមាន',
  scores: 'បញ្ជីពិន្ទុ',
  monthlyResults: 'លទ្ធផលប្រចាំខែ',
  honorRoll: 'តារាងកិត្តិយស',
  certificates: 'ប័ណ្ណសរសើរ',
  cards: 'កាតសិស្ស',
  adminUsers: 'គ្រប់គ្រងអ្នកប្រើ',
  settings: 'ការកំណត់',
};

const PHONE_VIEW_TITLES: Partial<Record<ActiveView, string>> = {
  attendance: 'វត្តមាន',
  students: 'សិស្ស',
  settings: 'កំណត់',
  adminUsers: 'អ្នកប្រើ',
};

export const AppleHeader: React.FC = () => {
  const {
    activeView,
    selectedClassId,
    setSelectedClassId,
    selectedMonth,
    setSelectedMonth,
    useKhmerNumerals,
  } = useAppStore();
  const { user, isAdmin, signOut } = useAuthStore();
  const isPhone = useIsPhone();
  const effectiveView =
    isPhone && !isPhoneAllowedView(activeView, isAdmin) ? 'attendance' : activeView;
  const headerTitle = isPhone
    ? PHONE_VIEW_TITLES[effectiveView] ?? VIEW_TITLES[effectiveView]
    : VIEW_TITLES[effectiveView];

  const classes = useLiveQuery(async () => {
    const list = await db.classes.toArray();
    return list.sort((a, b) => a.createdAt - b.createdAt);
  }, []);

  // Ensure selectedClassId stays valid if classes exist
  useEffect(() => {
    if (!classes) return;
    if (classes.length === 0) {
      if (selectedClassId !== null) setSelectedClassId(null);
      return;
    }
    const exists = classes.some((c) => c.id === selectedClassId);
    if (!exists && classes[0]?.id !== undefined) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId, setSelectedClassId]);

  const { year, month } = parseYearMonth(selectedMonth);
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 7 }, (_, i) => currentYear - 3 + i);

  const handleMonthChange = (newMonth: number) => {
    const mStr = String(newMonth).padStart(2, '0');
    setSelectedMonth(`${year}-${mStr}`);
  };

  const handleYearChange = (newYear: number) => {
    const mStr = String(month).padStart(2, '0');
    setSelectedMonth(`${newYear}-${mStr}`);
  };

  const formatNum = (val: number | string) =>
    useKhmerNumerals ? toKhmerNumerals(val) : toArabicNumerals(String(val));

  return (
    <header className="h-14 sm:h-16 px-3 sm:px-6 lg:px-8 bg-white/80 dark:bg-[#1c1c1e]/80 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-10 shrink-0 print:hidden">
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        <h2 className="text-sm sm:text-base font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] tracking-tight font-battambang truncate">
          {headerTitle}
        </h2>

        <SyncStatusBadge />
      </div>

      {/* Class picker & Month picker */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
        {/* Class Picker */}
        <div className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-full bg-[#f5f5f7] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.08] min-w-0">
          <BookOpen size={14} className="text-[#0071e3] shrink-0 hidden sm:block" />
          <select
            aria-label="ជ្រើសថ្នាក់"
            value={selectedClassId ?? ''}
            onChange={(e) =>
              setSelectedClassId(e.target.value ? Number(e.target.value) : null)
            }
            className="bg-transparent text-[11px] sm:text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none cursor-pointer max-w-[82px] sm:max-w-[160px] truncate"
          >
            {!classes || classes.length === 0 ? (
              <option value="" className="dark:bg-[#1c1c1e]">
                មិនទាន់មានថ្នាក់
              </option>
            ) : (
              classes.map((cls) => (
                <option key={cls.id} value={cls.id} className="dark:bg-[#1c1c1e]">
                  ថ្នាក់ {cls.name}
                </option>
              ))
            )}
          </select>
        </div>

        {/* Month & Year Picker */}
        <div className="flex items-center gap-0.5 sm:gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-full bg-[#f5f5f7] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.08] shrink-0">
          <Calendar size={14} className="text-[#0071e3] shrink-0 hidden sm:block" />
          <select
            aria-label="ជ្រើសខែ"
            value={month}
            onChange={(e) => handleMonthChange(Number(e.target.value))}
            className="bg-transparent text-[11px] sm:text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none cursor-pointer"
          >
            {KHMER_MONTHS.map((mName, idx) => (
              <option key={mName} value={idx + 1} className="dark:bg-[#1c1c1e]">
                {mName}
              </option>
            ))}
          </select>
          <select
            aria-label="ជ្រើសឆ្នាំ"
            value={year}
            onChange={(e) => handleYearChange(Number(e.target.value))}
            className="bg-transparent text-[11px] sm:text-xs font-medium text-[#6e6e73] dark:text-[#98989d] focus:outline-none cursor-pointer"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y} className="dark:bg-[#1c1c1e]">
                {formatNum(y)}
              </option>
            ))}
          </select>
        </div>

        {/* Signed-in account pill & Sign out (§4.6) */}
        {user && (
          <div className="flex items-center gap-1.5 sm:gap-2 pl-1.5 sm:pl-2 border-l border-black/[0.06] dark:border-white/[0.08] shrink-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || user.email}
                referrerPolicy="no-referrer"
                className="hidden sm:block w-7 h-7 rounded-full object-cover shrink-0 border border-black/[0.08] dark:border-white/[0.1]"
              />
            ) : (
              <div className="hidden sm:flex w-7 h-7 rounded-full bg-[#0071e3]/15 text-[#0071e3] font-bold text-xs items-center justify-center shrink-0">
                {(user.displayName || user.email || '?').slice(0, 1).toUpperCase()}
              </div>
            )}
            <span
              title={user.email}
              className="hidden lg:inline-block text-xs text-[#6e6e73] dark:text-[#98989d] max-w-[150px] truncate"
            >
              {user.email}
            </span>
            <button
              type="button"
              onClick={() => void signOut()}
              title="ចាកចេញ"
              aria-label="ចាកចេញ"
              className="inline-flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-full bg-[#f5f5f7] dark:bg-white/[0.08] hover:bg-red-50 dark:hover:bg-red-500/15 text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] hover:text-[#ff3b30] dark:hover:text-red-300 border border-black/[0.05] dark:border-white/[0.08] transition-colors shrink-0"
            >
              <LogOut size={13} />
              <span className="hidden sm:inline">ចាកចេញ</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
