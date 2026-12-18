import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Printer,
  Search,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { Profile, SchoolClass } from '../../types/domain';
import { formatAverage } from '../../lib/grading';
import { formatKhmerMonthYear, toLocalDateKey } from '../../lib/khmerDate';
import { buildExportFileName } from '../../lib/exportFilename';
import {
  GRADE_COLOR_CLASSES,
  type ReportOrderMode,
  type SemesterResultRow,
} from '../../lib/monthlyResults';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import { AppleBadge } from '../../components/common/AppleBadge';
import { AppleSegmentedControl } from '../../components/common/AppleSegmentedControl';
import { EmptyState } from '../../components/common/EmptyState';
import { DocumentSignDialog } from '../../components/common/DocumentSignDialog';
import { PrintPortal } from '../../components/common/PrintPortal';
import { PageHeader } from '../../components/layout/PageHeader';
import type { DocumentSignOptions } from '../../print/DocumentSignature';
import {
  StudentReportSheet,
  type StudentReportEntry,
} from '../../print/StudentReportSheet';
import { SemesterReportSheet } from '../../print/SemesterReportSheet';
import { ensurePrintFontsReady, exportPrintNodesToPdf, nextPaint } from '../../services/pdfExport';
import { printPortalContent } from '../../services/directPrint';
import {
  buildAcademicMonthOptions,
  buildMonthlyReportEntries,
  orderSemesterReportRows,
  type ReportCardPeriodMode,
  useMonthlyReportData,
  useScoreConfig,
  useSemesterReportData,
  useSyncMonthToAcademicYear,
} from './reportCardData';

interface ReportCardsViewProps {
  profile: Profile;
}

const A4_PORTRAIT_WIDTH_PX = (210 * 96) / 25.4;
const A4_PORTRAIT_HEIGHT_PX = (297 * 96) / 25.4;

type ExportStageState =
  | {
      kind: 'monthly';
      entries: StudentReportEntry[];
      totalStudents: number;
      signOptions: DocumentSignOptions;
    }
  | {
      kind: 'semester';
      semester: 1 | 2;
      rows: SemesterResultRow[];
      totalStudents: number;
      signOptions: DocumentSignOptions;
    };

export const ReportCardsView: React.FC<ReportCardsViewProps> = ({ profile }) => {
  const {
    selectedClassId,
    setSelectedClassId,
    selectedMonth,
    setSelectedMonth,
    useKhmerNumerals,
    setActiveView,
    addToast,
  } = useAppStore();

  const fmt = (val: number | string) =>
    useKhmerNumerals ? toKhmerNumerals(val) : toArabicNumerals(String(val));

  const [periodMode, setPeriodMode] = useState<ReportCardPeriodMode>('monthly');
  const [orderMode, setOrderMode] = useState<ReportOrderMode>('rank');
  const [searchQuery, setSearchQuery] = useState('');
  const [customSelection, setCustomSelection] = useState<{
    key: string;
    ids: Set<number>;
  } | null>(null);
  const [focusedStudentId, setFocusedStudentId] = useState<number | null>(null);
  const [pendingAction, setPendingAction] = useState<'pdf' | 'print' | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStage, setExportStage] = useState<ExportStageState | null>(null);

  const pdfStageRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [previewWidth, setPreviewWidth] = useState(520);

  const classes = useLiveQuery(async () => {
    const list = await db.classes.toArray();
    return list.sort((a, b) => a.createdAt - b.createdAt);
  }, []);

  const currentClass: SchoolClass | undefined = useMemo(() => {
    if (!classes || classes.length === 0) return undefined;
    return classes.find((c) => c.id === selectedClassId) ?? classes[0];
  }, [classes, selectedClassId]);

  useEffect(() => {
    if (classes && classes.length > 0 && !classes.some((c) => c.id === selectedClassId)) {
      if (classes[0].id !== undefined) setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId, setSelectedClassId]);

  const scoreConfig = useScoreConfig();
  const { monthData, summary } = useMonthlyReportData(currentClass, selectedMonth, scoreConfig);

  const academicMonthOptions = useMemo(
    () => buildAcademicMonthOptions(currentClass?.academicYear || profile.academicYear),
    [currentClass?.academicYear, profile.academicYear]
  );

  useSyncMonthToAcademicYear(currentClass?.id, academicMonthOptions, selectedMonth, setSelectedMonth);

  const activeSemester: 1 | 2 | null =
    periodMode === 'sem1' ? 1 : periodMode === 'sem2' ? 2 : null;
  const { semesterSummary } = useSemesterReportData(
    currentClass,
    activeSemester,
    periodMode !== 'monthly',
    scoreConfig
  );

  const monthlyEntries = useMemo(() => {
    if (!summary || !monthData || periodMode !== 'monthly') return [];
    return buildMonthlyReportEntries(summary, monthData.scoresByStudent, orderMode);
  }, [summary, monthData, periodMode, orderMode]);

  const semesterRows = useMemo(() => {
    if (!semesterSummary || periodMode === 'monthly') return [];
    return orderSemesterReportRows(semesterSummary.rows, orderMode);
  }, [semesterSummary, periodMode, orderMode]);

  const selectableItems = useMemo(() => {
    if (periodMode === 'monthly') {
      return monthlyEntries
        .filter((e) => e.row.student.id !== undefined)
        .map((e) => ({
          id: e.row.student.id!,
          row: e.row,
          monthlyEntry: e as StudentReportEntry | undefined,
          semesterRow: undefined as SemesterResultRow | undefined,
        }));
    }
    return semesterRows
      .filter((r) => r.student.id !== undefined)
      .map((r) => ({
        id: r.student.id!,
        row: r,
        monthlyEntry: undefined as StudentReportEntry | undefined,
        semesterRow: r as SemesterResultRow | undefined,
      }));
  }, [periodMode, monthlyEntries, semesterRows]);

  // Default to all available students immediately for each class/period until customized.
  const selectionContextKey = `${currentClass?.id ?? 'none'}-${periodMode}-${
    periodMode === 'monthly' ? selectedMonth : periodMode
  }`;

  const selectedIds = useMemo(() => {
    if (customSelection?.key === selectionContextKey) {
      return customSelection.ids;
    }
    return new Set(selectableItems.map((it) => it.id));
  }, [customSelection, selectionContextKey, selectableItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return selectableItems;
    return selectableItems.filter(
      (it) =>
        it.row.student.nameKm.toLowerCase().includes(q) ||
        (it.row.student.nameEn && it.row.student.nameEn.toLowerCase().includes(q)) ||
        it.row.student.studentId.toLowerCase().includes(q)
    );
  }, [selectableItems, searchQuery]);

  const selectedItems = useMemo(
    () => selectableItems.filter((it) => selectedIds.has(it.id)),
    [selectableItems, selectedIds]
  );

  const selectedCount = selectedItems.length;

  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      if (el.clientWidth > 0) setPreviewWidth(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [selectedCount]);

  const activePreviewIndex = useMemo(() => {
    if (selectedItems.length === 0) return -1;
    if (focusedStudentId !== null) {
      const idx = selectedItems.findIndex((it) => it.id === focusedStudentId);
      if (idx !== -1) return idx;
    }
    return 0;
  }, [selectedItems, focusedStudentId]);

  const activePreviewItem =
    activePreviewIndex >= 0 ? selectedItems[activePreviewIndex] : undefined;

  const previewScale = Math.min(1, Math.max(0.35, previewWidth / A4_PORTRAIT_WIDTH_PX));
  const previewSignOptions = useMemo<DocumentSignOptions>(
    () => ({
      month: selectedMonth,
      lunarDate: '',
      place: '',
      gregorianDate: toLocalDateKey(),
    }),
    [selectedMonth]
  );

  const toggleStudent = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
      setFocusedStudentId(id);
    }
    setCustomSelection({ key: selectionContextKey, ids: next });
  };

  const selectAllFiltered = () => {
    const next = new Set(selectedIds);
    for (const it of filteredItems) next.add(it.id);
    setCustomSelection({ key: selectionContextKey, ids: next });
    if (filteredItems.length > 0 && focusedStudentId === null) {
      setFocusedStudentId(filteredItems[0].id);
    }
  };

  const clearSelection = () => {
    setCustomSelection({ key: selectionContextKey, ids: new Set() });
  };

  const executeExport = async (action: 'pdf' | 'print', signOptions: DocumentSignOptions) => {
    if (!currentClass || selectedItems.length === 0) return;

    const totalStudents =
      periodMode === 'monthly'
        ? summary?.totalStudents ?? selectedItems.length
        : semesterSummary?.totalStudents ?? selectedItems.length;

    const stagePayload: ExportStageState =
      periodMode === 'monthly'
        ? {
            kind: 'monthly',
            entries: selectedItems
              .map((it) => it.monthlyEntry)
              .filter((e): e is StudentReportEntry => Boolean(e)),
            totalStudents,
            signOptions,
          }
        : {
            kind: 'semester',
            semester: periodMode === 'sem1' ? 1 : 2,
            rows: selectedItems
              .map((it) => it.semesterRow)
              .filter((r): r is SemesterResultRow => Boolean(r)),
            totalStudents,
            signOptions,
          };

    setIsExporting(true);
    try {
      setExportStage(stagePayload);
      await new Promise((r) => setTimeout(r, 80));
      await nextPaint();

      if (action === 'print') {
        await printPortalContent('A4', 'portrait', () => setExportStage(null));
        return;
      }

      await ensurePrintFontsReady();
      const stage = pdfStageRef.current;
      if (!stage) return;
      const pageNodes = Array.from(stage.querySelectorAll<HTMLElement>('[data-print-page]'));
      const singleStudent =
        selectedItems.length === 1 ? selectedItems[0].row.student : null;

      const fileName =
        stagePayload.kind === 'monthly'
          ? singleStudent
            ? `លទ្ធផលសិក្សា_${singleStudent.nameKm}_${selectedMonth}.pdf`
            : buildExportFileName({
                document: 'លទ្ធផលសិក្សា',
                className: currentClass.name,
                month: selectedMonth,
                ext: 'pdf',
                useKhmerDigits: useKhmerNumerals,
              })
          : singleStudent
            ? `លទ្ធផលឆមាសទី_${stagePayload.semester}_${singleStudent.nameKm}.pdf`
            : buildExportFileName({
                document: `លទ្ធផលសិក្សាឆមាសទី_${stagePayload.semester}`,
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
      if (exported) addToast({ type: 'success', title: 'នាំចេញ PDF ជោគជ័យ!', message: fileName });
    } catch (err) {
      if (action === 'print') setExportStage(null);
      console.error('ReportCards export failed:', err);
      addToast({
        type: 'error',
        title: action === 'print' ? 'បោះពុម្ពមិនបានសម្រេច' : 'នាំចេញមិនបានសម្រេច',
        message: err instanceof Error ? err.message : 'មានបញ្ហាក្នុងការបង្កើតឯកសារ',
      });
    } finally {
      if (action === 'pdf') setExportStage(null);
      setIsExporting(false);
    }
  };

  if (!classes || classes.length === 0 || !currentClass) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
        <EmptyState
          icon={<FileText size={28} />}
          title="មិនទាន់មានថ្នាក់រៀននៅឡើយទេ"
          hint="សូមបង្កើតថ្នាក់រៀន និងបញ្ចូលពិន្ទុជាមុនសិន។"
          actionLabel="ទៅកាន់ សិស្ស"
          onAction={() => setActiveView('students')}
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5">
      <PageHeader
        title="សិក្សាបត្រ"
        hint="ជ្រើសរើសសិស្សទាំងអស់ ឬមួយចំនួន ពិនិត្យសិក្សាបត្រគំរូ ទាញយក PDF ឬបោះពុម្ព (១ ទំព័រ ១ នាក់)"
        badges={
          <>
            <AppleBadge variant="blue" size="sm">
              ថ្នាក់ទី {currentClass.name} ({fmt(currentClass.academicYear)})
            </AppleBadge>
            <AppleBadge variant={selectedCount > 0 ? 'green' : 'gray'} size="sm">
              បានជ្រើស {fmt(selectedCount)}/{fmt(selectableItems.length)} នាក់
            </AppleBadge>
          </>
        }
        actions={
          <>
            {classes.length > 1 && (
              <select
                aria-label="ជ្រើសរើសថ្នាក់"
                value={currentClass.id ?? ''}
                onChange={(e) => setSelectedClassId(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#1c1c1e] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id} className="dark:bg-[#1c1c1e]">
                    ថ្នាក់ {cls.name}
                  </option>
                ))}
              </select>
            )}

            <AppleSegmentedControl<ReportCardPeriodMode>
              size="sm"
              value={periodMode}
              onChange={setPeriodMode}
              options={[
                { value: 'monthly', label: 'ប្រចាំខែ' },
                { value: 'sem1', label: `ឆមាសទី ${fmt(1)}` },
                { value: 'sem2', label: `ឆមាសទី ${fmt(2)}` },
              ]}
            />

            {periodMode === 'monthly' && (
              <select
                aria-label="ជ្រើសរើសខែ"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#1c1c1e] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
              >
                {(academicMonthOptions.includes(selectedMonth)
                  ? academicMonthOptions
                  : [selectedMonth, ...academicMonthOptions]
                ).map((ym) => (
                  <option key={ym} value={ym} className="dark:bg-[#1c1c1e]">
                    {formatKhmerMonthYear(ym, useKhmerNumerals)}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="លំដាប់ទំព័រ"
              value={orderMode}
              onChange={(e) => setOrderMode(e.target.value as ReportOrderMode)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#1c1c1e] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
            >
              <option value="rank" className="dark:bg-[#1c1c1e]">
                តាមចំណាត់ថ្នាក់
              </option>
              <option value="class" className="dark:bg-[#1c1c1e]">
                តាមលេខរៀងថ្នាក់
              </option>
            </select>

            <AppleButton
              variant="secondary"
              size="sm"
              icon={<Printer size={14} />}
              disabled={selectedCount === 0 || isExporting}
              title={
                selectedCount === 0
                  ? 'សូមជ្រើសរើសសិស្សយ៉ាងហោចណាស់ ១ នាក់'
                  : 'បោះពុម្ពសិក្សាបត្រដែលបានជ្រើស'
              }
              onClick={() => setPendingAction('print')}
            >
              បោះពុម្ព
            </AppleButton>

            <AppleButton
              variant="primary"
              size="sm"
              icon={<Download size={14} />}
              disabled={selectedCount === 0 || isExporting}
              title={
                selectedCount === 0
                  ? 'សូមជ្រើសរើសសិស្សយ៉ាងហោចណាស់ ១ នាក់'
                  : 'ទាញយក PDF សិក្សាបត្រដែលបានជ្រើស'
              }
              onClick={() => setPendingAction('pdf')}
            >
              {isExporting ? 'កំពុងបង្កើត...' : 'ទាញយក PDF'}
            </AppleButton>
          </>
        }
      />

      {selectableItems.length > 0 && selectedCount === 0 && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/10 text-xs font-medium text-amber-900 dark:text-amber-200"
        >
          សូមជ្រើសរើសសិស្សយ៉ាងហោចណាស់ ១ នាក់ ដើម្បីទាញយក PDF ឬបោះពុម្ពសិក្សាបត្រ។
        </div>
      )}

      {selectableItems.length === 0 ? (
        <AppleCard className="p-6">
          <EmptyState
            icon={<FileText size={28} />}
            title="មិនទាន់មានទិន្នន័យពិន្ទុសម្រាប់សិក្សាបត្រទេ"
            hint={
              periodMode === 'monthly'
                ? `សូមបញ្ចូលពិន្ទុប្រចាំខែ ${formatKhmerMonthYear(selectedMonth, useKhmerNumerals)} ជាមុនសិន។`
                : `សូមបញ្ចូលពិន្ទុប្រចាំខែ និងប្រឡងឆមាសទី ${fmt(periodMode === 'sem1' ? 1 : 2)} ជាមុនសិន។`
            }
            actionLabel="ទៅកាន់ បញ្ជីពិន្ទុ"
            onAction={() => setActiveView('scores')}
          />
        </AppleCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Student Picker */}
          <div className="lg:col-span-5">
            <AppleCard
              title={`ជ្រើសរើសសិស្ស (${fmt(selectedCount)}/${fmt(selectableItems.length)})`}
              subtitle="ធីកជ្រើសសិស្សទាំងអស់ ឬមួយចំនួន ហើយចុចរូបភ្នែកដើម្បីមើលគំរូ"
            >
              <div className="space-y-3">
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#86868b]"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ស្វែងរកឈ្មោះ ឬអត្តលេខ..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.06] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <AppleButton size="sm" variant="secondary" onClick={selectAllFiltered}>
                    ជ្រើសទាំងអស់
                  </AppleButton>
                  <AppleButton
                    size="sm"
                    variant="ghost"
                    disabled={selectedCount === 0}
                    onClick={clearSelection}
                  >
                    លុបការជ្រើស
                  </AppleButton>
                </div>

                <div className="max-h-[560px] overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl">
                  {filteredItems.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#86868b]">
                      គ្មានសិស្សត្រូវគ្នាទេ។
                    </div>
                  ) : (
                    filteredItems.map((item, idx) => {
                      const st = item.row.student;
                      const checked = selectedIds.has(item.id);
                      const isFocused = activePreviewItem?.id === item.id;
                      const avg =
                        item.monthlyEntry?.row.average ?? item.semesterRow?.semesterAvg ?? null;
                      const grade = item.row.grade;

                      return (
                        <div
                          key={item.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                            isFocused
                              ? 'bg-[#0071e3]/[0.08] dark:bg-blue-500/15'
                              : checked
                                ? 'bg-[#0071e3]/[0.03] dark:bg-blue-500/5'
                                : 'hover:bg-[#f5f5f7]/60 dark:hover:bg-white/[0.03]'
                          }`}
                        >
                          <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStudent(item.id)}
                              aria-label={st.nameKm}
                              className="w-4 h-4 accent-[#0071e3] rounded cursor-pointer shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] truncate">
                                {fmt(idx + 1)}. {st.nameKm}
                              </div>
                              <div className="text-[11px] text-[#86868b] flex items-center gap-2">
                                <span>{st.studentId}</span>
                                {item.row.rank !== null && (
                                  <span className="text-[#ff3b30] font-semibold">
                                    · ចំណាត់ថ្នាក់ {fmt(item.row.rank)}
                                  </span>
                                )}
                                {avg !== null && (
                                  <span>
                                    · មធ្យម {fmt(formatAverage(avg, scoreConfig.averageDecimalMode))}
                                  </span>
                                )}
                              </div>
                            </div>
                          </label>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {grade && (
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${GRADE_COLOR_CLASSES[grade]}`}
                              >
                                {grade}
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label={`មើលគំរូ ${st.nameKm}`}
                              title="មើលសិក្សាបត្រគំរូ"
                              onClick={() => {
                                if (!checked) toggleStudent(item.id);
                                setFocusedStudentId(item.id);
                              }}
                              className={`p-1.5 rounded-lg transition-colors ${
                                isFocused
                                  ? 'text-[#0071e3] bg-[#0071e3]/10'
                                  : 'text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                              }`}
                            >
                              <Eye size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </AppleCard>
          </div>

          {/* Right: Live Scaled Preview */}
          <div className="lg:col-span-7">
            <AppleCard
              title="មើលសិក្សាបត្រគំរូ"
              subtitle={
                activePreviewItem
                  ? `${activePreviewItem.row.student.nameKm} — ទំព័រ ${fmt(activePreviewIndex + 1)} / ${fmt(selectedCount)}`
                  : 'ជ្រើសរើសសិស្សដើម្បីបង្ហាញគំរូ'
              }
              headerAction={
                selectedCount > 1 && (
                  <div className="flex items-center gap-1.5">
                    <AppleButton
                      size="sm"
                      variant="secondary"
                      icon={<ChevronLeft size={14} />}
                      aria-label="សិស្សមុន"
                      disabled={activePreviewIndex <= 0}
                      onClick={() =>
                        activePreviewIndex > 0 &&
                        setFocusedStudentId(selectedItems[activePreviewIndex - 1].id)
                      }
                    >
                      មុន
                    </AppleButton>
                    <span className="text-xs font-medium text-[#6e6e73] dark:text-[#98989d] px-1">
                      {fmt(activePreviewIndex + 1)} / {fmt(selectedCount)}
                    </span>
                    <AppleButton
                      size="sm"
                      variant="secondary"
                      icon={<ChevronRight size={14} />}
                      aria-label="សិស្សបន្ទាប់"
                      disabled={activePreviewIndex >= selectedCount - 1}
                      onClick={() =>
                        activePreviewIndex < selectedCount - 1 &&
                        setFocusedStudentId(selectedItems[activePreviewIndex + 1].id)
                      }
                    >
                      បន្ទាប់
                    </AppleButton>
                  </div>
                )
              }
            >
              {selectedCount === 0 || !activePreviewItem ? (
                <div className="py-16 text-center text-xs text-[#86868b]">
                  សូមជ្រើសរើសសិស្សយ៉ាងហោចណាស់ ១ នាក់ ដើម្បីមើលសិក្សាបត្រគំរូ ទាញយក PDF ឬបោះពុម្ព។
                </div>
              ) : (
                <div
                  ref={previewContainerRef}
                  data-testid="report-card-preview"
                  className="w-full overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#f5f5f7] dark:bg-[#111113] p-2 sm:p-4 flex justify-center"
                >
                  <div
                    className="shadow-md bg-white overflow-hidden shrink-0"
                    style={{
                      width: `${A4_PORTRAIT_WIDTH_PX * previewScale}px`,
                      height: `${A4_PORTRAIT_HEIGHT_PX * previewScale}px`,
                    }}
                  >
                    <div
                      style={{
                        width: `${A4_PORTRAIT_WIDTH_PX}px`,
                        transform: `scale(${previewScale})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      {periodMode === 'monthly' && activePreviewItem.monthlyEntry ? (
                        <StudentReportSheet
                          cls={currentClass}
                          profile={profile}
                          month={selectedMonth}
                          subjects={currentClass.subjects}
                          entries={[activePreviewItem.monthlyEntry]}
                          totalStudents={summary?.totalStudents ?? selectableItems.length}
                          scoreConfig={scoreConfig}
                          signOptions={previewSignOptions}
                          useKhmerDigits={useKhmerNumerals}
                        />
                      ) : activePreviewItem.semesterRow && semesterSummary ? (
                        <SemesterReportSheet
                          cls={currentClass}
                          profile={profile}
                          semester={semesterSummary.semester}
                          subjects={currentClass.subjects}
                          rows={[activePreviewItem.semesterRow]}
                          totalStudents={semesterSummary.totalStudents}
                          scoreConfig={scoreConfig}
                          signOptions={previewSignOptions}
                          useKhmerDigits={useKhmerNumerals}
                        />
                      ) : null}
                    </div>
                  </div>
                </div>
              )}
            </AppleCard>
          </div>
        </div>
      )}

      <DocumentSignDialog
        isOpen={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title={
          pendingAction === 'print'
            ? `បោះពុម្ពសិក្សាបត្រ (${fmt(selectedCount)} នាក់)`
            : `ទាញយក PDF សិក្សាបត្រ (${fmt(selectedCount)} នាក់)`
        }
        subtitle={`ថ្នាក់ទី ${currentClass.name} · ${
          periodMode === 'monthly'
            ? formatKhmerMonthYear(selectedMonth, useKhmerNumerals)
            : `ឆមាសទី ${fmt(periodMode === 'sem1' ? 1 : 2)}`
        }`}
        month={selectedMonth}
        intent={pendingAction === 'print' ? 'print' : 'export'}
        onConfirm={async (signOptions) => {
          const action = pendingAction;
          setPendingAction(null);
          if (action) await executeExport(action, signOptions);
        }}
      />

      {exportStage && (
        <>
          <div
            ref={pdfStageRef}
            aria-hidden="true"
            style={{ position: 'fixed', left: '-12000px', top: 0, pointerEvents: 'none', zIndex: -1 }}
            className="print:hidden"
          >
            {exportStage.kind === 'monthly' ? (
              <StudentReportSheet
                cls={currentClass}
                profile={profile}
                month={selectedMonth}
                subjects={currentClass.subjects}
                entries={exportStage.entries}
                totalStudents={exportStage.totalStudents}
                scoreConfig={scoreConfig}
                signOptions={exportStage.signOptions}
                useKhmerDigits={useKhmerNumerals}
              />
            ) : (
              <SemesterReportSheet
                cls={currentClass}
                profile={profile}
                semester={exportStage.semester}
                subjects={currentClass.subjects}
                rows={exportStage.rows}
                totalStudents={exportStage.totalStudents}
                scoreConfig={scoreConfig}
                signOptions={exportStage.signOptions}
                useKhmerDigits={useKhmerNumerals}
              />
            )}
          </div>

          <PrintPortal>
            {exportStage.kind === 'monthly' ? (
              <StudentReportSheet
                cls={currentClass}
                profile={profile}
                month={selectedMonth}
                subjects={currentClass.subjects}
                entries={exportStage.entries}
                totalStudents={exportStage.totalStudents}
                scoreConfig={scoreConfig}
                signOptions={exportStage.signOptions}
                useKhmerDigits={useKhmerNumerals}
              />
            ) : (
              <SemesterReportSheet
                cls={currentClass}
                profile={profile}
                semester={exportStage.semester}
                subjects={currentClass.subjects}
                rows={exportStage.rows}
                totalStudents={exportStage.totalStudents}
                scoreConfig={scoreConfig}
                signOptions={exportStage.signOptions}
                useKhmerDigits={useKhmerNumerals}
              />
            )}
          </PrintPortal>
        </>
      )}
    </div>
  );
};
