import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  Eye,
  Printer,
  RotateCcw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type {
  CleaningDutyRoster,
  DutySession,
  DutyWeekday,
  Profile,
  SchoolClass,
  Student,
} from '../../types/domain';
import { getActiveStudentsOrdered } from '../../lib/attendance';
import { buildExportFileName } from '../../lib/exportFilename';
import {
  DEFAULT_MAX_PER_MORNING_DAY,
  DUTY_SESSIONS,
  DUTY_WEEKDAYS,
  SESSION_LABELS,
  WEEKDAY_LABELS,
  assignStudentToSlot,
  clearRoster,
  getActiveCells,
  getSlotAssignedStudentIds,
  getUnassignedStudentIds,
  moveStudent,
  normalizeCleaningDuty,
  randomizeCleaningDuty,
  removeStudentFromSlot,
  setExcludeOfficers,
  toggleActiveDay,
  updateOfficer,
  type CleaningDutyFillMode,
} from '../../lib/cleaningDuty';
import {
  DropZone,
  LeaderSlot,
  StudentChip,
  type ChipMenuAction,
} from '../branchCommittee/CommitteeEditorParts';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import { AppleBadge } from '../../components/common/AppleBadge';
import { AppleSegmentedControl } from '../../components/common/AppleSegmentedControl';
import { EmptyState } from '../../components/common/EmptyState';
import { DocumentSignDialog } from '../../components/common/DocumentSignDialog';
import {
  createDefaultSignOptions,
  type DocumentSignOptions,
} from '../../print/DocumentSignature';
import { CleaningDutySheet } from '../../print/CleaningDutySheet';
import {
  ensurePrintFontsReady,
  exportPrintNodesToPdf,
  nextPaint,
} from '../../services/pdfExport';
import { printPortalContent } from '../../services/directPrint';
import { PrintPortal } from '../../components/common/PrintPortal';
import { PageHeader } from '../../components/layout/PageHeader';

interface CleaningDutyViewProps {
  profile: Profile;
}

type ViewTab = 'edit' | 'preview';

/** Small on/off pill used in the options row instead of a bare checkbox. */
const OptionPill: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <label
    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer select-none transition-colors ${
      checked
        ? 'bg-[#0071e3]/10 text-[#0071e3] dark:text-[#60a5fa]'
        : 'bg-[#f5f5f7] dark:bg-white/[0.06] text-[#6e6e73] dark:text-[#98989d]'
    }`}
  >
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-3.5 h-3.5 accent-[#0071e3]"
    />
    {label}
  </label>
);

export const CleaningDutyView: React.FC<CleaningDutyViewProps> = ({ profile }) => {
  const {
    selectedClassId,
    setSelectedClassId,
    selectedMonth,
    useKhmerNumerals,
    setActiveView,
    addToast,
  } = useAppStore();

  const fmt = (val: number | string) =>
    useKhmerNumerals ? toKhmerNumerals(val) : toArabicNumerals(String(val));

  const [tab, setTab] = useState<ViewTab>('edit');
  const [fillMode, setFillMode] = useState<CleaningDutyFillMode>('even');
  const [maxPerMorningDay, setMaxPerMorningDay] = useState<number>(DEFAULT_MAX_PER_MORNING_DAY);
  const [balanceGender, setBalanceGender] = useState<boolean>(false);
  const [unassignedSearch, setUnassignedSearch] = useState<string>('');
  const [showSaturday, setShowSaturday] = useState<boolean>(false);

  const classes = useLiveQuery(async () => {
    const list = await db.classes.toArray();
    return list.sort((a, b) => a.createdAt - b.createdAt);
  }, []);

  const currentClass: SchoolClass | undefined = useMemo(() => {
    if (!classes || classes.length === 0) return undefined;
    return classes.find((c) => c.id === selectedClassId) ?? classes[0];
  }, [classes, selectedClassId]);

  const rawStudents = useLiveQuery(async () => {
    if (!currentClass?.id) return [] as Student[];
    return db.students.where('classId').equals(currentClass.id).toArray();
  }, [currentClass?.id]);

  const activeStudents = useMemo(
    () => (rawStudents ? getActiveStudentsOrdered(rawStudents) : []),
    [rawStudents]
  );

  const activeStudentIds = useMemo(
    () =>
      activeStudents
        .map((s) => s.id)
        .filter((id): id is number => typeof id === 'number'),
    [activeStudents]
  );

  const studentMap = useMemo(() => {
    const map = new Map<number, Student>();
    for (const s of activeStudents) {
      if (s.id !== undefined) map.set(s.id, s);
    }
    return map;
  }, [activeStudents]);

  const genderById = useMemo(() => {
    const map = new Map<number, 'ប្រុស' | 'ស្រី'>();
    for (const s of activeStudents) {
      if (s.id !== undefined) map.set(s.id, s.gender);
    }
    return map;
  }, [activeStudents]);

  const roster: CleaningDutyRoster = useMemo(
    () =>
      normalizeCleaningDuty(
        currentClass?.cleaningDuty,
        activeStudentIds,
        currentClass?.branchCommittee
      ),
    [currentClass?.cleaningDuty, currentClass?.branchCommittee, activeStudentIds]
  );

  const updateQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  const slotAssignedIds = useMemo(() => getSlotAssignedStudentIds(roster), [roster]);
  const unassignedIds = useMemo(
    () => getUnassignedStudentIds(roster, activeStudentIds),
    [roster, activeStudentIds]
  );
  const activeCells = useMemo(() => getActiveCells(roster), [roster]);
  const hasBothSessionsActive =
    roster.activeDays.morning.length > 0 && roster.activeDays.afternoon.length > 0;

  const filteredUnassignedIds = useMemo(() => {
    const q = unassignedSearch.trim().toLowerCase();
    if (!q) return unassignedIds;
    return unassignedIds.filter((id) => {
      const st = studentMap.get(id);
      if (!st) return false;
      return (
        st.nameKm.toLowerCase().includes(q) ||
        (st.nameEn ?? '').toLowerCase().includes(q) ||
        st.studentId.toLowerCase().includes(q)
      );
    });
  }, [unassignedIds, unassignedSearch, studentMap]);

  const savedPlaceRow = useLiveQuery(() => db.settings.get('documentPlace'), []);
  const savedLunarRow = useLiveQuery(() => db.settings.get('documentLunarDate'), []);

  const [signAction, setSignAction] = useState<'pdf' | 'print' | null>(null);
  const [printSignOptions, setPrintSignOptions] = useState<DocumentSignOptions | null>(null);
  const [directPrintSignOptions, setDirectPrintSignOptions] = useState<DocumentSignOptions | null>(
    null
  );
  const pdfStageRef = useRef<HTMLDivElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(0.75);

  useEffect(() => {
    if (tab !== 'preview') return;
    const el = previewWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const SHEET_W_PX = 793.7; // 210mm at 96dpi
    const updateScale = () => {
      const avail = Math.max(240, el.clientWidth - 24);
      setPreviewScale(Math.min(1, avail / SHEET_W_PX));
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tab, currentClass?.id]);

  const previewSignOptions = useMemo(
    () => ({
      ...createDefaultSignOptions(selectedMonth, (savedPlaceRow?.value as string) ?? ''),
      lunarDate: (savedLunarRow?.value as string) ?? '',
    }),
    [selectedMonth, savedPlaceRow, savedLunarRow]
  );

  const updateRoster = (
    updater: (prev: CleaningDutyRoster) => CleaningDutyRoster
  ): Promise<CleaningDutyRoster | null> => {
    const classId = currentClass?.id;
    if (!classId) return Promise.resolve(null);
    const run = async (): Promise<CleaningDutyRoster> => {
      const [freshCls, freshStudents] = await Promise.all([
        db.classes.get(classId),
        db.students.where('classId').equals(classId).toArray(),
      ]);
      const freshActiveIds = getActiveStudentsOrdered(freshStudents)
        .map((s) => s.id)
        .filter((id): id is number => typeof id === 'number');
      const base = normalizeCleaningDuty(
        freshCls?.cleaningDuty,
        freshActiveIds,
        freshCls?.branchCommittee
      );
      const rawNext = updater(base);
      const normalized = normalizeCleaningDuty(
        rawNext,
        freshActiveIds,
        freshCls?.branchCommittee
      );
      await db.classes.update(classId, { cleaningDuty: normalized });
      return normalized;
    };
    const nextPromise = updateQueueRef.current.then(run, run);
    updateQueueRef.current = nextPromise;
    return nextPromise;
  };

  const handleRandomize = async () => {
    if (activeCells.length === 0) {
      addToast({ type: 'info', title: 'សូមធីកជ្រើសថ្ងៃយ៉ាងតិច ១ ជាមុនសិន' });
      return;
    }
    const next = await updateRoster((prev) =>
      randomizeCleaningDuty(prev, activeStudentIds, {
        mode: fillMode,
        maxPerMorningDay,
        balanceGender,
        genderById,
      })
    );
    if (!next) return;
    const assignedCount = getSlotAssignedStudentIds(next).size;
    addToast({
      type: 'success',
      title: 'បានចាត់វេនសម្អាតដោយចៃដន្យរួចរាល់!',
      message: `បានចាត់សិស្ស ${fmt(assignedCount)} នាក់ តាម ${fmt(getActiveCells(next).length)} ថ្ងៃ។`,
    });
  };

  const handleClearAll = async () => {
    await updateRoster((prev) => clearRoster(prev));
    addToast({ type: 'info', title: 'បានសម្អាតតារាងវេនសម្អាតទាំងអស់' });
  };

  const handleToggleDay = async (session: DutySession, day: DutyWeekday) => {
    await updateRoster((prev) => toggleActiveDay(prev, session, day));
  };

  const handleToggleExcludeOfficers = async (checked: boolean) => {
    await updateRoster((prev) => setExcludeOfficers(prev, checked));
  };

  const handleOfficerPick = async (index: number, studentId: number | null) => {
    await updateRoster((prev) => updateOfficer(prev, index, { studentId }));
  };

  const handleOfficerTextChange = (
    index: number,
    field: 'roleLabel' | 'dutyLabel',
    value: string
  ) => {
    void updateRoster((prev) => updateOfficer(prev, index, { [field]: value }));
  };

  const handleConfirmExport = async (signOptions: DocumentSignOptions) => {
    if (!currentClass) return;
    const action = signAction;
    setSignAction(null);
    if (action === 'print') {
      try {
        setDirectPrintSignOptions(signOptions);
        await new Promise((r) => setTimeout(r, 80));
        await nextPaint();
        await printPortalContent('A4', 'portrait', () => setDirectPrintSignOptions(null));
      } catch (err) {
        setDirectPrintSignOptions(null);
        console.error('CleaningDuty print failed:', err);
        addToast({
          type: 'error',
          title: 'បោះពុម្ពមិនបានសម្រេច',
          message: err instanceof Error ? err.message : undefined,
        });
      }
      return;
    }

    try {
      setPrintSignOptions(signOptions);
      await new Promise((r) => setTimeout(r, 80));
      await nextPaint();
      await ensurePrintFontsReady();
      const stage = pdfStageRef.current;
      if (!stage) return;
      const pageNodes = Array.from(stage.querySelectorAll<HTMLElement>('[data-print-page]'));
      const fileName = buildExportFileName({
        document: 'វេនសម្អាតថ្នាក់',
        className: currentClass.name,
        year: currentClass.academicYear,
        ext: 'pdf',
        useKhmerDigits: useKhmerNumerals,
      });
      const exported = await exportPrintNodesToPdf(pageNodes, {
        fileName,
        orientation: 'portrait',
        pixelRatio: 3,
      });
      if (exported) {
        addToast({ type: 'success', title: 'នាំចេញ PDF ជោគជ័យ!', message: fileName });
      }
    } catch (err) {
      console.error('CleaningDuty export failed:', err);
      addToast({
        type: 'error',
        title: 'នាំចេញមិនបានសម្រេច',
        message: err instanceof Error ? err.message : 'មានបញ្ហាក្នុងការបង្កើត PDF',
      });
    } finally {
      setPrintSignOptions(null);
    }
  };

  if (!classes || classes.length === 0 || !currentClass) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
        <EmptyState
          icon={<Sparkles size={28} />}
          title="មិនទាន់មានថ្នាក់រៀននៅឡើយទេ"
          hint="សូមបង្កើតថ្នាក់រៀន និងបញ្ចូលឈ្មោះសិស្សជាមុនសិន។"
          actionLabel="ទៅកាន់ សិស្ស"
          onAction={() => setActiveView('students')}
        />
      </div>
    );
  }

  const formatCellLabel = (session: DutySession, day: DutyWeekday): string => {
    if (!hasBothSessionsActive) return WEEKDAY_LABELS[day];
    const shortSession = session === 'morning' ? 'ព្រឹក' : 'រសៀល';
    return `${shortSession}·${WEEKDAY_LABELS[day]}`;
  };

  const placementOf = (id: number): string | null => {
    const officer = roster.officers.find((o) => o.studentId === id);
    if (officer) return officer.roleLabel || 'ថ្នាក់ដឹកនាំ';
    for (const session of DUTY_SESSIONS) {
      for (const day of roster.activeDays[session]) {
        if ((roster.slots[session]?.[day] ?? []).includes(id)) {
          return `${SESSION_LABELS[session]} ${WEEKDAY_LABELS[day]}`;
        }
      }
    }
    return null;
  };

  const handleMoveToCell = (
    studentId: number,
    session: DutySession,
    day: DutyWeekday,
    targetIndex?: number
  ) => {
    void updateRoster((prev) => moveStudent(prev, studentId, session, day, targetIndex));
  };

  const handleUnassign = (studentId: number) => {
    void updateRoster((prev) => removeStudentFromSlot(prev, studentId));
  };

  const sectionClass =
    'rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_2px_12px_rgba(0,0,0,0.04)] p-4 sm:p-5';
  const controlClass =
    'px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#f5f5f7] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-transparent focus:outline-none focus:ring-2 focus:ring-[#0071e3]';
  const inlineInputClass =
    'px-2 py-1 rounded-md text-[11px] bg-transparent text-[#6e6e73] dark:text-[#98989d] border border-transparent hover:border-black/[0.08] dark:hover:border-white/[0.12] focus:outline-none focus:border-[#0071e3] focus:text-[#1d1d1f] dark:focus:text-[#f5f5f7]';

  const satVisible =
    showSaturday ||
    roster.activeDays.morning.includes('sat') ||
    roster.activeDays.afternoon.includes('sat');
  const visibleDays = satVisible ? DUTY_WEEKDAYS : DUTY_WEEKDAYS.filter((d) => d !== 'sat');

  const handleToggleSaturday = (on: boolean) => {
    setShowSaturday(on);
    if (!on) {
      void updateRoster((prev) => {
        let next = prev;
        for (const session of DUTY_SESSIONS) {
          if (next.activeDays[session].includes('sat')) {
            next = toggleActiveDay(next, session, 'sat');
          }
        }
        return next;
      });
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1500px] mx-auto space-y-5 print:p-0 print:m-0 print:max-w-none print:space-y-0">
      {/* Screen UI */}
      <div className="space-y-5 print:hidden">
        {/* Top Toolbar */}
        <PageHeader
          title={`វេនសម្អាតថ្នាក់ទី ${currentClass.name}`}
          subtitle={
            <>
              <span>ឆ្នាំសិក្សា {fmt(currentClass.academicYear)}</span>
              <AppleBadge variant="green" size="sm">
                បានចាត់ {fmt(slotAssignedIds.size)}/{fmt(activeStudents.length)}
              </AppleBadge>
              {unassignedIds.length > 0 && (
                <AppleBadge variant="orange" size="sm">
                  នៅសល់ {fmt(unassignedIds.length)}
                </AppleBadge>
              )}
            </>
          }
          actions={
            <>
              {classes.length > 1 && (
                <select
                  aria-label="ជ្រើសរើសថ្នាក់"
                  value={currentClass.id ?? ''}
                  onChange={(e) => setSelectedClassId(Number(e.target.value))}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#1c1c1e] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12]"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id} className="dark:bg-[#1c1c1e]">
                      ថ្នាក់ {cls.name}
                    </option>
                  ))}
                </select>
              )}

              <AppleSegmentedControl<ViewTab>
                size="sm"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'edit', label: 'រៀបចំ', icon: <SlidersHorizontal size={13} /> },
                  { value: 'preview', label: 'មើលទម្រង់ Print', icon: <Eye size={13} /> },
                ]}
              />

              <AppleButton
                type="button"
                variant="secondary"
                size="sm"
                icon={<Shuffle size={14} />}
                disabled={activeStudents.length === 0 || activeCells.length === 0}
                onClick={() => void handleRandomize()}
              >
                ចាត់ដោយចៃដន្យ
              </AppleButton>

              <AppleButton
                type="button"
                variant="secondary"
                size="sm"
                icon={<Printer size={14} />}
                disabled={activeStudents.length === 0}
                onClick={() => setSignAction('print')}
              >
                បោះពុម្ព
              </AppleButton>

              <AppleButton
                type="button"
                variant="primary"
                size="sm"
                icon={<Download size={14} />}
                disabled={activeStudents.length === 0}
                onClick={() => setSignAction('pdf')}
              >
                នាំចេញ PDF
              </AppleButton>
            </>
          }
        />

        {rawStudents === undefined ? (
          <div className="p-8 text-center text-xs text-[#86868b]">កំពុងផ្ទុកទិន្នន័យសិស្ស...</div>
        ) : activeStudents.length === 0 ? (
          <EmptyState
            icon={<Sparkles size={28} />}
            title="មិនទាន់មានសិស្សក្នុងថ្នាក់នេះទេ"
            hint="សូមបញ្ចូលឈ្មោះសិស្សជាមុនសិន ដើម្បីរៀបចំវេនសម្អាតថ្នាក់។"
            actionLabel="ទៅកាន់ សិស្ស"
            onAction={() => setActiveView('students')}
          />
        ) : tab === 'preview' ? (
          <AppleCard className="bg-[#f5f5f7] dark:bg-white/[0.02]">
            <div ref={previewWrapRef} className="w-full overflow-x-auto flex justify-center py-2">
              <div
                style={{
                  width: `${210 * previewScale}mm`,
                  height: `${297 * previewScale}mm`,
                }}
                className="relative shrink-0"
              >
                <div
                  className="shadow-xl origin-top-left"
                  style={{ transform: `scale(${previewScale})` }}
                >
                  <CleaningDutySheet
                    cls={currentClass}
                    profile={profile}
                    roster={roster}
                    students={activeStudents}
                    signOptions={previewSignOptions}
                  />
                </div>
              </div>
            </div>
          </AppleCard>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-5 items-start">
            {/* Roster: one card, both sessions, same columns as the printed sheet */}
            <section className={sectionClass}>
              {/* Options row */}
              <div className="flex flex-wrap items-center gap-2 pb-4 mb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
                <select
                  aria-label="របៀបចែកវេន"
                  value={fillMode}
                  onChange={(e) => setFillMode(e.target.value as CleaningDutyFillMode)}
                  className={controlClass}
                >
                  <option value="even" className="dark:bg-[#1c1c1e]">
                    ចែកស្មើគ្នាគ្រប់ថ្ងៃ
                  </option>
                  <option value="morningFirst" className="dark:bg-[#1c1c1e]">
                    បំពេញពេលព្រឹកមុន
                  </option>
                </select>
                {fillMode === 'morningFirst' && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#6e6e73] dark:text-[#98989d]">
                    ព្រឹក ១ថ្ងៃ
                    <input
                      type="number"
                      min={1}
                      max={20}
                      aria-label="អតិបរមាក្នុង១ថ្ងៃពេលព្រឹក"
                      value={maxPerMorningDay}
                      onChange={(e) => setMaxPerMorningDay(Math.max(1, Number(e.target.value) || 1))}
                      className={`${controlClass} w-14 text-center`}
                    />
                    នាក់
                  </label>
                )}
                <span className="w-px h-5 bg-black/[0.08] dark:bg-white/[0.1] mx-1" aria-hidden="true" />
                <OptionPill
                  checked={roster.excludeOfficers}
                  onChange={(v) => void handleToggleExcludeOfficers(v)}
                  label="មិនដាក់ប្រធាន/អនុប្រធានក្នុងវេន"
                />
                <OptionPill
                  checked={balanceGender}
                  onChange={setBalanceGender}
                  label="ចែកប្រុស/ស្រីឲ្យស្មើ"
                />
                <OptionPill checked={satVisible} onChange={handleToggleSaturday} label="មានថ្ងៃសៅរ៍" />
                <button
                  type="button"
                  onClick={() => void handleClearAll()}
                  disabled={slotAssignedIds.size === 0}
                  className="ml-auto inline-flex items-center gap-1.5 text-xs text-[#86868b] hover:text-[#ff3b30] disabled:opacity-40 disabled:hover:text-[#86868b] transition-colors"
                >
                  <RotateCcw size={13} />
                  សម្អាតទាំងអស់
                </button>
              </div>

              <p className="text-[11px] text-[#86868b] mb-3">
                ចុចប្រអប់ធីកលើថ្ងៃ ដើម្បីបើក/បិទវេន · អូសឈ្មោះទៅថ្ងៃផ្សេង ឬចុចលើឈ្មោះដើម្បីផ្លាស់ប្ដូរ
              </p>

              <div className="space-y-5">
                {DUTY_SESSIONS.map((session) => {
                  const days = roster.activeDays[session];
                  const sessionTotal = days.reduce(
                    (acc, day) => acc + (roster.slots[session]?.[day]?.length ?? 0),
                    0
                  );
                  return (
                    <div key={session}>
                      <div className="flex items-baseline gap-2 mb-2">
                        <h2 className="text-sm font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy">
                          {SESSION_LABELS[session]}
                        </h2>
                        <span className="text-[11px] text-[#86868b]">
                          {days.length === 0 ? 'គ្មានវេន' : `${fmt(sessionTotal)} នាក់`}
                        </span>
                      </div>
                      <div
                        className="grid gap-2"
                        style={{ gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))` }}
                      >
                        {visibleDays.map((day) => {
                          const isActive = days.includes(day);
                          const slotIds = isActive ? (roster.slots[session]?.[day] ?? []) : [];
                          const header = (
                            <label className="flex items-center gap-1.5 px-1 pb-1.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={isActive}
                                aria-label={`${SESSION_LABELS[session]} ${WEEKDAY_LABELS[day]}`}
                                onChange={() => void handleToggleDay(session, day)}
                                className="w-3.5 h-3.5 accent-[#0071e3] shrink-0"
                              />
                              <span
                                className={`text-[13px] font-bold font-kantumruy truncate ${
                                  isActive ? 'text-[#1d1d1f] dark:text-[#f5f5f7]' : 'text-[#86868b]'
                                }`}
                              >
                                {WEEKDAY_LABELS[day]}
                              </span>
                              {isActive && (
                                <span className="ml-auto text-[11px] text-[#86868b] shrink-0">
                                  {fmt(slotIds.length)}
                                </span>
                              )}
                            </label>
                          );

                          if (!isActive) {
                            return (
                              <div
                                key={`${session}-${day}`}
                                className="self-start rounded-xl border border-dashed border-black/[0.1] dark:border-white/[0.1] p-2"
                              >
                                {header}
                              </div>
                            );
                          }

                          return (
                            <DropZone
                              key={`${session}-${day}`}
                              label={`${SESSION_LABELS[session]} ${WEEKDAY_LABELS[day]}`}
                              onDropStudent={(id) => handleMoveToCell(id, session, day)}
                              className="rounded-xl bg-[#f5f5f7] dark:bg-white/[0.04] p-2 flex flex-col min-h-[64px] transition-shadow"
                            >
                              {header}
                              <div className="flex flex-col gap-1 flex-1">
                                {slotIds.map((studentId, rowIdx) => {
                                  const st = studentMap.get(studentId);
                                  if (!st) return null;
                                  const actions: ChipMenuAction[] = [];
                                  if (rowIdx > 0) {
                                    actions.push({
                                      label: 'រំកិលឡើងលើ',
                                      onSelect: () => handleMoveToCell(studentId, session, day, rowIdx - 1),
                                    });
                                  }
                                  if (rowIdx < slotIds.length - 1) {
                                    actions.push({
                                      label: 'រំកិលចុះក្រោម',
                                      onSelect: () => handleMoveToCell(studentId, session, day, rowIdx + 1),
                                    });
                                  }
                                  actions.push({
                                    label: 'ដកចេញ',
                                    danger: true,
                                    onSelect: () => handleUnassign(studentId),
                                  });
                                  const moveTargets = activeCells
                                    .filter((c) => !(c.session === session && c.day === day))
                                    .map((c) => ({
                                      label: formatCellLabel(c.session, c.day),
                                      onSelect: () => handleMoveToCell(studentId, c.session, c.day),
                                    }));
                                  return (
                                    <DropZone
                                      key={`slot-${session}-${day}-${studentId}`}
                                      onDropStudent={(draggedId) =>
                                        handleMoveToCell(draggedId, session, day, rowIdx)
                                      }
                                      activeClassName="ring-2 ring-[#0071e3] rounded-xl"
                                    >
                                      <StudentChip
                                        student={st}
                                        role="member"
                                        title="ចុចដើម្បីកែ ឬអូសទៅថ្ងៃផ្សេង"
                                        prefix={
                                          <span className="text-[11px] text-[#86868b] w-3.5 shrink-0 text-right tabular-nums">
                                            {fmt(rowIdx + 1)}
                                          </span>
                                        }
                                        actions={actions}
                                        moveLabel="ផ្លាស់ទៅថ្ងៃ"
                                        moveTargets={moveTargets}
                                        moveTargetAutoWidth
                                      />
                                    </DropZone>
                                  );
                                })}
                                {slotIds.length === 0 && (
                                  <div className="flex-1 flex items-center justify-center text-[11px] text-[#86868b] py-2">
                                    អូសឈ្មោះមកទីនេះ
                                  </div>
                                )}
                              </div>
                            </DropZone>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Right column: officers + unassigned students */}
            <div className="space-y-5 lg:sticky lg:top-20">
              <section className={sectionClass}>
                <h2 className="text-sm font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy">
                  ប្រធាន និងអនុប្រធាន
                </h2>
                <p className="text-[11px] text-[#86868b] mb-3">យកពីគណៈកម្មាធិការសាខាថ្នាក់</p>
                <div className="space-y-3">
                  {roster.officers.map((officer, idx) => (
                    <div key={`officer-${idx}`} className="space-y-1">
                      <LeaderSlot
                        title={officer.roleLabel || `ថ្នាក់ដឹកនាំទី ${fmt(idx + 1)}`}
                        accent={idx === 0 ? 'red' : 'blue'}
                        showPhoto={false}
                        selected={
                          officer.studentId !== null ? studentMap.get(officer.studentId) : undefined
                        }
                        students={activeStudents}
                        placementOf={placementOf}
                        onPick={(id) => void handleOfficerPick(idx, id)}
                      />
                      <div className="flex gap-1.5 px-1">
                        <input
                          type="text"
                          aria-label={`តួនាទីទី ${idx + 1}`}
                          value={officer.roleLabel}
                          onChange={(e) => handleOfficerTextChange(idx, 'roleLabel', e.target.value)}
                          placeholder="តួនាទី"
                          className={`${inlineInputClass} w-[38%]`}
                        />
                        <input
                          type="text"
                          aria-label={`ភារកិច្ចទី ${idx + 1}`}
                          value={officer.dutyLabel}
                          onChange={(e) => handleOfficerTextChange(idx, 'dutyLabel', e.target.value)}
                          placeholder="ភារកិច្ច"
                          className={`${inlineInputClass} flex-1 min-w-0`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <DropZone
                label="សិស្សមិនទាន់ចាត់"
                onDropStudent={handleUnassign}
                className={`${sectionClass} transition-shadow`}
                activeClassName="ring-2 ring-amber-500"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h2 className="text-sm font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy">
                    សិស្សមិនទាន់ចាត់ ({fmt(unassignedIds.length)})
                  </h2>
                </div>
                {unassignedIds.length === 0 ? (
                  <div className="text-[11px] text-[#86868b]">
                    សិស្សទាំងអស់មានវេនហើយ។ អូសឈ្មោះមកទីនេះ ដើម្បីដកចេញពីវេន។
                  </div>
                ) : (
                  <>
                    <div className="relative mb-2">
                      <Search
                        size={13}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#86868b]"
                      />
                      <input
                        type="text"
                        aria-label="ស្វែងរកសិស្សមិនទាន់ចាត់"
                        value={unassignedSearch}
                        onChange={(e) => setUnassignedSearch(e.target.value)}
                        placeholder="ស្វែងរកឈ្មោះ..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-transparent focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                      />
                    </div>
                    {filteredUnassignedIds.length === 0 ? (
                      <div className="text-[11px] text-[#86868b] py-2">រកមិនឃើញឈ្មោះសិស្ស</div>
                    ) : (
                      <div className="flex flex-col gap-1 max-h-[420px] overflow-y-auto pr-0.5">
                        {filteredUnassignedIds.map((id) => {
                          const st = studentMap.get(id);
                          if (!st) return null;
                          return (
                            <StudentChip
                              key={`unassigned-${id}`}
                              student={st}
                              role="unassigned"
                              title="អូសទៅថ្ងៃ ឬចុចដើម្បីជ្រើសថ្ងៃ"
                              actions={[]}
                              moveLabel="ដាក់ចូលថ្ងៃ"
                              moveTargetAutoWidth
                              moveTargets={activeCells.map((c) => ({
                                label: formatCellLabel(c.session, c.day),
                                onSelect: () =>
                                  void updateRoster((prev) => assignStudentToSlot(prev, id, c.session, c.day)),
                              }))}
                            />
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </DropZone>
            </div>
          </div>
        )}
      </div>

      <DocumentSignDialog
        isOpen={signAction !== null}
        onClose={() => setSignAction(null)}
        title={
          signAction === 'print'
            ? 'បោះពុម្ពតារាងវេនសម្អាតថ្នាក់'
            : 'នាំចេញតារាងវេនសម្អាតថ្នាក់ (PDF)'
        }
        subtitle={`ថ្នាក់ទី ${currentClass.name} · ឆ្នាំសិក្សា ${fmt(currentClass.academicYear)}`}
        month={selectedMonth}
        intent={signAction === 'print' ? 'print' : 'export'}
        onConfirm={handleConfirmExport}
      />

      {directPrintSignOptions && (
        <PrintPortal>
          <CleaningDutySheet
            cls={currentClass}
            profile={profile}
            roster={roster}
            students={activeStudents}
            signOptions={directPrintSignOptions}
          />
        </PrintPortal>
      )}

      {printSignOptions && (
        <div
          ref={pdfStageRef}
          aria-hidden="true"
          style={{ position: 'fixed', left: '-10000px', top: 0, pointerEvents: 'none' }}
        >
          <CleaningDutySheet
            cls={currentClass}
            profile={profile}
            roster={roster}
            students={activeStudents}
            signOptions={printSignOptions}
          />
        </div>
      )}
    </div>
  );
};
