import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Calendar, BookOpen, PanelLeft } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore, type ActiveView } from '../../store/useAppStore';
import { KHMER_MONTHS, parseYearMonth } from '../../lib/khmerDate';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { useIsPhone } from '../../utils/useIsPhone';
import { AppleSelect } from '../common/AppleSelect';
import { SyncStatusBadge } from './SyncStatusBadge';

const VIEW_TITLES: Record<ActiveView, string> = {
  dashboard: 'ផ្ទាំងដើម',
  students: 'សិស្ស',
  roster: 'បញ្ជីហៅឈ្មោះ',
  attendance: 'បញ្ជីវត្តមាន',
  scores: 'បញ្ជីពិន្ទុ',
  subjectScoreEntry: 'បញ្ជីបំពេញពិន្ទុ',
  monthlyResults: 'លទ្ធផលប្រចាំខែ',
  reportCards: 'សិក្សាបត្រ',
  honorRoll: 'តារាងកិត្តិយស',
  certificates: 'ប័ណ្ណសរសើរ',
  cards: 'កាតសិស្ស',
  branchCommittee: 'រចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់',
  cleaningDuty: 'វេនសម្អាតថ្នាក់',
  dutyRoster: 'បំណែងចែកភារកិច្ច',
  classCommittee: 'គណៈកម្មការថ្នាក់',
  studentFillSheet: 'ផែនការរៀនសូត្រសិស្ស',
  adminUsers: 'គ្រប់គ្រងអ្នកប្រើ',
  settings: 'ការកំណត់',
};

export const AppleHeader: React.FC = () => {
  const sidebarPinned = useAppStore((st) => st.sidebarPinned);
  const setSidebarPinned = useAppStore((st) => st.setSidebarPinned);
  const {
    activeView,
    selectedClassId,
    setSelectedClassId,
    selectedMonth,
    setSelectedMonth,
    useKhmerNumerals,
  } = useAppStore();
  const isPhone = useIsPhone();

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
    <>
    <header className="ui-header h-14 sm:h-16 px-3 sm:px-6 lg:px-8 bg-white/80 dark:bg-[#1c1c1e]/80 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-10 shrink-0 print:hidden">
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        {!sidebarPinned && !isPhone && (
          <button
            type="button"
            onClick={() => setSidebarPinned(true)}
            aria-label="ខ្ទាស់របារចំហៀងឲ្យបើក"
            title="ខ្ទាស់របារចំហៀងឲ្យបើក"
            data-testid="header-sidebar-toggle"
            className="hidden md:inline-flex shrink-0 p-1.5 rounded-lg text-[#6e6e73] dark:text-[#98989d] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors motion-reduce:transition-none"
          >
            <PanelLeft size={18} />
          </button>
        )}
        {!isPhone && (
          <h2 className="text-sm sm:text-base font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] tracking-tight font-kantumruy truncate">
            {VIEW_TITLES[activeView]}
          </h2>
        )}

        <SyncStatusBadge />
      </div>

      {/* Class picker & Month picker */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
        {/* Class Picker */}
        <div className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-full bg-[#f5f5f7] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.08] min-w-0">
          <BookOpen size={14} className="text-[#0071e3] shrink-0 hidden sm:block" />
          <AppleSelect
            aria-label="ជ្រើសថ្នាក់"
            value={classes && classes.length > 0 ? selectedClassId : null}
            options={(classes ?? []).map((cls) => ({ value: cls.id as number, label: `ថ្នាក់ ${cls.name}` }))}
            onChange={(v) => setSelectedClassId(v)}
            placeholder="មិនទាន់មានថ្នាក់"
            className="text-[11px] sm:text-xs max-w-[96px] sm:max-w-[170px]"
          />
        </div>

        {/* Month & Year Picker */}
        <div className="flex items-center gap-1 px-2.5 py-1 sm:py-1.5 rounded-full bg-[#f5f5f7] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.08] shrink-0">
          <Calendar size={14} className="text-[#0071e3] shrink-0 hidden sm:block" />
          <AppleSelect
            aria-label="ជ្រើសខែ"
            value={month}
            options={KHMER_MONTHS.map((mName, idx) => ({ value: idx + 1, label: mName }))}
            onChange={handleMonthChange}
            className="text-[11px] sm:text-xs"
          />
          <AppleSelect
            aria-label="ជ្រើសឆ្នាំ"
            value={year}
            options={yearOptions.map((y) => ({ value: y, label: formatNum(y) }))}
            onChange={handleYearChange}
            align="right"
            className="text-[11px] sm:text-xs !text-[#6e6e73] dark:!text-[#98989d]"
          />
        </div>
      </div>
    </header>
    </>
  );
};
