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
  printWithPageSetup,
} from '../../services/pdfExport';

interface CleaningDutyViewProps {
  profile: Profile;
}

type ViewTab = 'edit' | 'preview';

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

  const [isSignOpen, setIsSignOpen] = useState(false);
  const [printSignOptions, setPrintSignOptions] = useState<DocumentSignOptions | null>(null);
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
    setIsSignOpen(false);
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

  const handleDirectPrint = async () => {
    await ensurePrintFontsReady();
    printWithPageSetup('A4', 'portrait');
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

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1500px] mx-auto space-y-5 print:p-0 print:m-0 print:max-w-none print:space-y-0">
      {/* Screen UI */}
      <div className="space-y-5 print:hidden">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy tracking-wide">
              វេនសម្អាតថ្នាក់ទី {currentClass.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className="text-xs text-[#86868b] dark:text-[#98989d]">
                ឆ្នាំសិក្សា {fmt(currentClass.academicYear)}
              </span>
              <AppleBadge variant="green" size="sm">
                បានចាត់ {fmt(slotAssignedIds.size)}/{fmt(activeStudents.length)}
              </AppleBadge>
              {unassignedIds.length > 0 && (
                <AppleBadge variant="orange" size="sm">
                  នៅសល់ {fmt(unassignedIds.length)}
                </AppleBadge>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              value={tab}
              onChange={setTab}
              options={[
                { value: 'edit', label: 'រៀបចំ', icon: <SlidersHorizontal size={13} /> },
                { value: 'preview', label: 'មើលទម្រង់ Print', icon: <Eye size={13} /> },
              ]}
            />

            <AppleButton
              type="button"
              variant="primary"
              size="sm"
              icon={<Shuffle size={14} />}
              disabled={activeStudents.length === 0 || activeCells.length === 0}
              onClick={() => void handleRandomize()}
            >
              ចាត់ដោយចៃដន្យ
            </AppleButton>

            <AppleButton
              type="button"
              variant="ghost"
              size="sm"
              icon={<RotateCcw size={14} />}
              disabled={slotAssignedIds.size === 0}
              onClick={() => void handleClearAll()}
            >
              សម្អាតទាំងអស់
            </AppleButton>

            <AppleButton
              type="button"
              variant="secondary"
              size="sm"
              icon={<Printer size={14} />}
              disabled={activeStudents.length === 0}
              onClick={() => void handleDirectPrint()}
            >
              បោះពុម្ព
            </AppleButton>

            <AppleButton
              type="button"
              variant="secondary"
              size="sm"
              icon={<Download size={14} />}
              disabled={activeStudents.length === 0}
              onClick={() => setIsSignOpen(true)}
            >
              នាំចេញ PDF
            </AppleButton>
          </div>
        </div>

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
          <div className="space-y-5">
            {/* Settings Strip */}
            <section className={sectionClass}>
              <div className="flex flex-col gap-3.5">
                {/* Active Days per Session */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {DUTY_SESSIONS.map((session) => (
                    <div
                      key={session}
                      className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f5f5f7] dark:bg-white/[0.04] px-3 py-2"
                    >
                      <span className="text-xs font-bold text-[#1d1d1f] dark:text-[#f5f5f7] w-20 shrink-0">
                        {SESSION_LABELS[session]}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {DUTY_WEEKDAYS.map((day) => {
                          const checked = roster.activeDays[session].includes(day);
                          return (
                            <label
                              key={`${session}-${day}`}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer select-none border transition-colors ${
                                checked
                                  ? 'bg-[#0071e3]/10 border-[#0071e3]/40 text-[#0071e3] dark:text-[#60a5fa]'
                                  : 'bg-white dark:bg-[#1c1c1e] border-black/[0.08] dark:border-white/[0.1] text-[#6e6e73] dark:text-[#98989d]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                aria-label={`${SESSION_LABELS[session]} ${WEEKDAY_LABELS[day]}`}
                                onChange={() => void handleToggleDay(session, day)}
                                className="w-3.5 h-3.5 accent-[#0071e3]"
                              />
                              <span>{WEEKDAY_LABELS[day]}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Randomizer & Officer Options */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <label className="inline-flex items-center gap-2 text-xs text-[#1d1d1f] dark:text-[#f5f5f7]">
                    <span className="font-semibold text-[#6e6e73] dark:text-[#98989d]">
                      របៀបចែក៖
                    </span>
                    <select
                      aria-label="របៀបចែកវេន"
                      value={fillMode}
                      onChange={(e) => setFillMode(e.target.value as CleaningDutyFillMode)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#f5f5f7] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12]"
                    >
                      <option value="even" className="dark:bg-[#1c1c1e]">
                        ចែកស្មើគ្នាគ្រប់ថ្ងៃ
                      </option>
                      <option value="morningFirst" className="dark:bg-[#1c1c1e]">
                        បំពេញពេលព្រឹកមុន
                      </option>
                    </select>
                  </label>

                  {fillMode === 'morningFirst' && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-[#1d1d1f] dark:text-[#f5f5f7]">
                      <span className="text-[#6e6e73] dark:text-[#98989d]">
                        អតិបរមាក្នុង១ថ្ងៃ (ព្រឹក)៖
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        aria-label="អតិបរមាក្នុង១ថ្ងៃពេលព្រឹក"
                        value={maxPerMorningDay}
                        onChange={(e) =>
                          setMaxPerMorningDay(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-16 px-2.5 py-1 rounded-xl text-xs font-semibold bg-[#f5f5f7] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12]"
                      />
                    </label>
                  )}

                  <label className="inline-flex items-center gap-2 text-xs text-[#1d1d1f] dark:text-[#f5f5f7] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={roster.excludeOfficers}
                      onChange={(e) => void handleToggleExcludeOfficers(e.target.checked)}
                      className="w-4 h-4 accent-[#0071e3]"
                    />
                    <span>មិនដាក់ប្រធាន/អនុប្រធានក្នុងវេន</span>
                  </label>

                  <label className="inline-flex items-center gap-2 text-xs text-[#1d1d1f] dark:text-[#f5f5f7] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={balanceGender}
                      onChange={(e) => setBalanceGender(e.target.checked)}
                      className="w-4 h-4 accent-[#0071e3]"
                    />
                    <span>ចែកប្រុស/ស្រីឲ្យស្មើគ្នា</span>
                  </label>
                </div>
              </div>
            </section>

            {/* Officers Card (3 rows) */}
            <section className={sectionClass}>
              <div className="mb-3">
                <h2 className="text-sm font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy">
                  ថ្នាក់ដឹកនាំថ្នាក់ (ប្រធាន / អនុប្រធាន)
                </h2>
                <p className="text-[11px] text-[#86868b]">
                  យកលំនាំដើមពីគណៈកម្មាធិការសាខាថ្នាក់ — អាចជ្រើសឈ្មោះ និងកែតួនាទី ឬភារកិច្ចបាន
                </p>
              </div>
              <div className="space-y-2.5">
                {roster.officers.map((officer, idx) => (
                  <div
                    key={`officer-${idx}`}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                  >
                    <div className="md:col-span-5">
                      <LeaderSlot
                        title={officer.roleLabel || `ថ្នាក់ដឹកនាំទី ${fmt(idx + 1)}`}
                        accent={idx === 0 ? 'red' : 'blue'}
                        showPhoto={false}
                        selected={
                          officer.studentId !== null
                            ? studentMap.get(officer.studentId)
                            : undefined
                        }
                        students={activeStudents}
                        placementOf={placementOf}
                        onPick={(id) => void handleOfficerPick(idx, id)}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <input
                        type="text"
                        aria-label={`តួនាទីទី ${idx + 1}`}
                        value={officer.roleLabel}
                        onChange={(e) => handleOfficerTextChange(idx, 'roleLabel', e.target.value)}
                        placeholder="តួនាទី..."
                        className="w-full px-3 py-2.5 rounded-xl text-xs font-medium bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <input
                        type="text"
                        aria-label={`ភារកិច្ចទី ${idx + 1}`}
                        value={officer.dutyLabel}
                        onChange={(e) => handleOfficerTextChange(idx, 'dutyLabel', e.target.value)}
                        placeholder="ភារកិច្ច..."
                        className="w-full px-3 py-2.5 rounded-xl text-xs font-medium bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Main Grid + Unassigned Side Panel */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Session Grids */}
              <div className="xl:col-span-9 space-y-5">
                {activeCells.length === 0 ? (
                  <section className={sectionClass}>
                    <div className="py-8 text-center text-xs text-[#86868b]">
                      មិនទាន់មានថ្ងៃសម្អាតណាត្រូវបានបើកទេ។ សូមធីកជ្រើសថ្ងៃនៅផ្នែកខាងលើ។
                    </div>
                  </section>
                ) : (
                  DUTY_SESSIONS.map((session) => {
                    const days = roster.activeDays[session];
                    if (days.length === 0) return null;
                    const sessionTotal = days.reduce(
                      (acc, day) => acc + (roster.slots[session]?.[day]?.length ?? 0),
                      0
                    );
                    return (
                      <section key={session} className={sectionClass}>
                        <div className="flex items-center justify-between gap-2 mb-3.5">
                          <div>
                            <h2 className="text-sm font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy">
                              {SESSION_LABELS[session]}
                            </h2>
                            <p className="text-[11px] text-[#86868b]">
                              អូសឈ្មោះសិស្សទៅថ្ងៃផ្សេង ឬចុចលើឈ្មោះដើម្បីផ្លាស់ប្ដូរ / ដកចេញ
                            </p>
                          </div>
                          <AppleBadge variant="blue" size="sm">
                            {fmt(sessionTotal)} នាក់
                          </AppleBadge>
                        </div>

                        <div
                          className="grid gap-2.5"
                          style={{
                            gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))',
                          }}
                        >
                          {days.map((day) => {
                            const slotIds = roster.slots[session]?.[day] ?? [];
                            return (
                              <DropZone
                                key={`${session}-${day}`}
                                label={`${SESSION_LABELS[session]} ${WEEKDAY_LABELS[day]}`}
                                onDropStudent={(id) => handleMoveToCell(id, session, day)}
                                className="rounded-2xl bg-[#f5f5f7] dark:bg-white/[0.04] p-2.5 flex flex-col gap-1.5 min-h-[120px] transition-shadow"
                              >
                                <div className="flex items-center justify-between px-0.5 pb-1 border-b border-black/[0.06] dark:border-white/[0.08]">
                                  <h3 className="text-[13px] font-bold text-[#1e3a8a] dark:text-[#60a5fa] font-kantumruy">
                                    {WEEKDAY_LABELS[day]}
                                  </h3>
                                  <span className="text-[11px] text-[#86868b]">
                                    {fmt(slotIds.length)} នាក់
                                  </span>
                                </div>

                                <div className="flex flex-col gap-1.5 flex-1">
                                  {slotIds.map((studentId, rowIdx) => {
                                    const st = studentMap.get(studentId);
                                    if (!st) return null;

                                    const actions: ChipMenuAction[] = [];
                                    if (rowIdx > 0) {
                                      actions.push({
                                        label: 'រំកិលឡើងលើ',
                                        onSelect: () =>
                                          handleMoveToCell(studentId, session, day, rowIdx - 1),
                                      });
                                    }
                                    if (rowIdx < slotIds.length - 1) {
                                      actions.push({
                                        label: 'រំកិលចុះក្រោម',
                                        onSelect: () =>
                                          handleMoveToCell(studentId, session, day, rowIdx + 1),
                                      });
                                    }
                                    actions.push({
                                      label: 'ដកចេញ',
                                      danger: true,
                                      onSelect: () => handleUnassign(studentId),
                                    });

                                    const moveTargets = activeCells
                                      .filter(
                                        (c) => !(c.session === session && c.day === day)
                                      )
                                      .map((c) => ({
                                        label: formatCellLabel(c.session, c.day),
                                        onSelect: () =>
                                          handleMoveToCell(studentId, c.session, c.day),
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
                                            <span className="text-[11px] font-semibold text-[#86868b] w-4 shrink-0 text-right">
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
                                    <div className="text-[11px] text-[#86868b] italic px-1 py-3 text-center">
                                      អូសឈ្មោះមកទីនេះ
                                    </div>
                                  )}
                                </div>
                              </DropZone>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })
                )}
              </div>

              {/* Unassigned Students Panel */}
              <div className="xl:col-span-3 xl:sticky xl:top-20">
                <DropZone
                  label="សិស្សមិនទាន់ចាត់"
                  onDropStudent={handleUnassign}
                  className={`rounded-2xl border border-dashed p-4 transition-shadow ${
                    unassignedIds.length > 0
                      ? 'border-amber-500/50 bg-amber-50/70 dark:bg-amber-500/[0.06]'
                      : 'border-black/[0.12] dark:border-white/[0.12] bg-white dark:bg-[#1c1c1e]'
                  }`}
                  activeClassName="ring-2 ring-amber-500"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h2 className="text-xs font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
                      សិស្សមិនទាន់ចាត់ ({fmt(unassignedIds.length)})
                    </h2>
                    <span className="text-[11px] font-semibold text-[#0071e3]">
                      បានចាត់ {fmt(slotAssignedIds.size)}/{fmt(activeStudents.length)}
                    </span>
                  </div>

                  <div className="relative mb-2.5">
                    <Search
                      size={13}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#86868b]"
                    />
                    <input
                      type="text"
                      aria-label="ស្វែងរកសិស្សមិនទាន់ចាត់"
                      value={unassignedSearch}
                      onChange={(e) => setUnassignedSearch(e.target.value)}
                      placeholder="ស្វែងរកឈ្មោះសិស្ស..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-white dark:bg-[#1c1c1e] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                    />
                  </div>

                  {unassignedIds.length === 0 ? (
                    <div className="text-[11px] text-[#86868b] py-2">
                      សិស្សទាំងអស់ត្រូវបានចាត់វេនហើយ។ អូសឈ្មោះមកទីនេះ ដើម្បីដកចេញពីវេន។
                    </div>
                  ) : filteredUnassignedIds.length === 0 ? (
                    <div className="text-[11px] text-[#86868b] py-2">រកមិនឃើញឈ្មោះសិស្ស</div>
                  ) : (
                    <div className="flex flex-col gap-1.5 max-h-[520px] overflow-y-auto pr-0.5">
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
                                void updateRoster((prev) =>
                                  assignStudentToSlot(prev, id, c.session, c.day)
                                ),
                            }))}
                          />
                        );
                      })}
                    </div>
                  )}
                </DropZone>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Browser Direct Print Sheet */}
      <div className="fixed left-[-10000px] top-0 pointer-events-none print:static print:pointer-events-auto">
        <CleaningDutySheet
          cls={currentClass}
          profile={profile}
          roster={roster}
          students={activeStudents}
          signOptions={previewSignOptions}
        />
      </div>

      <DocumentSignDialog
        isOpen={isSignOpen}
        onClose={() => setIsSignOpen(false)}
        title="នាំចេញតារាងវេនសម្អាតថ្នាក់ (PDF)"
        subtitle={`ថ្នាក់ទី ${currentClass.name} · ឆ្នាំសិក្សា ${fmt(currentClass.academicYear)}`}
        month={selectedMonth}
        onConfirm={handleConfirmExport}
      />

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
