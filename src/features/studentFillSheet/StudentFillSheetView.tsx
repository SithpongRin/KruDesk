import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardList, Download, Printer } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { Profile, SchoolClass, Student } from '../../types/domain';
import { getActiveStudentsOrdered } from '../../lib/attendance';
import { buildExportFileName } from '../../lib/exportFilename';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { AppleSelect } from '../../components/common/AppleSelect';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import { AppleBadge } from '../../components/common/AppleBadge';
import { EmptyState } from '../../components/common/EmptyState';
import { PrintPortal } from '../../components/common/PrintPortal';
import { PageHeader } from '../../components/layout/PageHeader';
import { StudentFillSheet, StudentFillStrips } from '../../print/StudentFillSheet';
import { renderTemplatedPagesToPng } from '../../services/templatePageRender';
import { ensurePrintFontsReady, exportPrintNodesToPdf, nextPaint } from '../../services/pdfExport';
import { printPortalContent } from '../../services/directPrint';

interface StudentFillSheetViewProps {
  profile: Profile;
}

const ALL = 0;
const BLANK = -1;
/** The stand-in student for the blank sheet (nothing of it is printed). */
const BLANK_STUDENT = { studentId: 'blank', nameKm: '', gender: '', status: 'active', classId: 0, order: 0 } as unknown as Student;

export const StudentFillSheetView: React.FC<StudentFillSheetViewProps> = ({ profile }) => {
  const { selectedClassId, setSelectedClassId, useKhmerNumerals, setActiveView, addToast } = useAppStore();
  const fmt = (val: number | string) => (useKhmerNumerals ? toKhmerNumerals(val) : toArabicNumerals(String(val)));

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
  const activeStudents = useMemo(() => (rawStudents ? getActiveStudentsOrdered(rawStudents) : []), [rawStudents]);

  // ALL (0) = the whole class, one sheet per student; otherwise one student id.
  const [target, setTarget] = useState<number>(ALL);
  useEffect(() => setTarget(ALL), [currentClass?.id]);
  const chosen = useMemo(
    () =>
      target === BLANK
        ? [BLANK_STUDENT]
        : target === ALL
          ? activeStudents
          : activeStudents.filter((s) => s.id === target),
    [target, activeStudents]
  );

  const [mode, setMode] = useState<'print' | 'pdf' | null>(null);
  const [pdfProgress, setPdfProgress] = useState<{ done: number; total: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(0.6);

  useEffect(() => {
    const el = previewWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const SHEET_W_PX = 1122.5;
    const update = () => setPreviewScale(Math.min(1, Math.max(240, el.clientWidth - 24) / SHEET_W_PX));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [currentClass?.id, activeStudents.length]);

  const handlePrint = async () => {
    setMode('print');
    try {
      await new Promise((r) => setTimeout(r, 80));
      await nextPaint();
      await printPortalContent('A4', 'landscape', () => setMode(null));
    } catch (err) {
      setMode(null);
      console.error('StudentFillSheet print failed:', err);
      addToast({ type: 'error', title: 'បោះពុម្ពមិនបានសម្រេច', message: err instanceof Error ? err.message : undefined });
    }
  };

  const handlePdf = async () => {
    if (!currentClass) return;
    setMode('pdf');
    try {
      await new Promise((r) => setTimeout(r, 80));
      await nextPaint();
      await ensurePrintFontsReady();
      const stage = stageRef.current;
      if (!stage) return;
      const pageNodes = Array.from(stage.querySelectorAll<HTMLElement>('[data-print-page]'));
      const stripNodes = Array.from(stage.querySelectorAll<HTMLElement>('[data-fill-strip]'));
      const fileName = buildExportFileName({
        document:
          target === ALL
            ? 'ផែនការរៀនសូត្រសិស្ស'
            : target === BLANK
              ? 'ផែនការរៀនសូត្រសិស្ស (សន្លឹកទទេ)'
              : `ផែនការរៀនសូត្រ ${chosen[0]?.nameKm ?? ''}`.trim(),
        className: currentClass.name,
        year: currentClass.academicYear,
        ext: 'pdf',
        useKhmerDigits: useKhmerNumerals,
      });
      const exported = await exportPrintNodesToPdf(pageNodes, {
        fileName,
        orientation: 'landscape',
        // A whole class is up to ~40 big pages: 2× (≈190 dpi) keeps print quality and the memory sane.
        pixelRatio: stripNodes.length > 4 ? 2 : 3,
        onProgress: (done, total) => setPdfProgress({ done, total }),
        // every page is the same big table; only the name/date strip changes
        pageRenderer: (nodes, { pixelRatio, onProgress }) =>
          renderTemplatedPagesToPng(nodes[0], stripNodes, {
            dynamicSelector: '[data-fill-dynamic]',
            pixelRatio,
            onProgress,
          }),
      });
      if (exported) addToast({ type: 'success', title: 'នាំចេញ PDF ជោគជ័យ!', message: fileName });
    } catch (err) {
      console.error('StudentFillSheet export failed:', err);
      addToast({
        type: 'error',
        title: 'នាំចេញមិនបានសម្រេច',
        message: err instanceof Error ? err.message : 'មានបញ្ហាក្នុងការបង្កើត PDF',
      });
    } finally {
      setMode(null);
      setPdfProgress(null);
    }
  };

  if (!classes || classes.length === 0 || !currentClass) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
        <EmptyState
          icon={<ClipboardList size={28} />}
          title="មិនទាន់មានថ្នាក់រៀននៅឡើយទេ"
          hint="សូមបង្កើតថ្នាក់រៀន និងបញ្ចូលឈ្មោះសិស្សជាមុនសិន។"
          actionLabel="ទៅកាន់ សិស្ស"
          onAction={() => setActiveView('students')}
        />
      </div>
    );
  }

  const studentOptions = [
    { value: ALL, label: `សិស្សទាំងអស់ក្នុងថ្នាក់ (${fmt(activeStudents.length)} សន្លឹក)` },
    { value: BLANK, label: 'សន្លឹកទទេ (គ្មានឈ្មោះ)' },
    ...activeStudents.filter((s) => s.id !== undefined).map((s) => ({ value: s.id as number, label: s.nameKm })),
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto space-y-5 print:p-0 print:m-0 print:max-w-none print:space-y-0">
      <div className="space-y-5 print:hidden">
        <PageHeader
          title={`ផែនការរៀនសូត្រសិស្ស ថ្នាក់ទី ${currentClass.name}`}
          subtitle={
            <>
              <span>ឆ្នាំសិក្សា {fmt(currentClass.academicYear)}</span>
              <AppleBadge variant="green" size="sm">
                {fmt(chosen.length)} សន្លឹក
              </AppleBadge>
            </>
          }
          actions={
            <>
              {classes.length > 1 && (
                <AppleSelect
                  aria-label="ជ្រើសរើសថ្នាក់"
                  value={currentClass.id ?? null}
                  options={classes.map((cls) => ({ value: cls.id as number, label: `ថ្នាក់ ${cls.name}` }))}
                  onChange={(v) => setSelectedClassId(v)}
                  className="px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-[#1c1c1e] border border-black/[0.08] dark:border-white/[0.12]"
                />
              )}
              <AppleSelect
                aria-label="ជ្រើសរើសសិស្ស"
                value={target}
                options={studentOptions}
                onChange={(v) => setTarget(v ?? ALL)}
                className="px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-[#1c1c1e] border border-black/[0.08] dark:border-white/[0.12]"
              />
              <AppleButton
                type="button"
                variant="secondary"
                size="sm"
                icon={<Printer size={14} />}
                disabled={chosen.length === 0 || mode !== null}
                onClick={handlePrint}
              >
                បោះពុម្ព
              </AppleButton>
              <AppleButton
                type="button"
                variant="primary"
                size="sm"
                icon={<Download size={14} />}
                disabled={chosen.length === 0 || mode !== null}
                onClick={handlePdf}
              >
                {mode === 'pdf'
                  ? pdfProgress && pdfProgress.total > 1
                    ? `កំពុងនាំចេញ ${fmt(pdfProgress.done)}/${fmt(pdfProgress.total)}…`
                    : 'កំពុងនាំចេញ…'
                  : 'នាំចេញ PDF'}
              </AppleButton>
            </>
          }
        />

        {rawStudents === undefined ? (
          <div className="p-8 text-center text-xs text-[#86868b]">កំពុងផ្ទុកទិន្នន័យសិស្ស...</div>
        ) : activeStudents.length === 0 ? (
          <EmptyState
            icon={<ClipboardList size={28} />}
            title="មិនទាន់មានសិស្សក្នុងថ្នាក់នេះទេ"
            hint="សូមបញ្ចូលឈ្មោះសិស្សជាមុនសិន ដើម្បីបោះពុម្ពសន្លឹកបំពេញ។"
            actionLabel="ទៅកាន់ សិស្ស"
            onAction={() => setActiveView('students')}
          />
        ) : (
          <AppleCard className="bg-[#f5f5f7] dark:bg-white/[0.02]">
            <div ref={previewWrapRef} className="w-full overflow-x-auto flex justify-center py-2">
              <div
                style={{ width: `${297 * previewScale}mm`, height: `${210 * previewScale}mm` }}
                className="relative shrink-0"
              >
                <div className="shadow-xl origin-top-left" style={{ transform: `scale(${previewScale})` }}>
                  {chosen[0] && (
                    <StudentFillSheet
                      cls={currentClass}
                      profile={profile}
                      students={[chosen[0]]}
                      useKhmerDigits={useKhmerNumerals}
                     blank={target === BLANK}/>
                  )}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-center text-[#86868b] mt-2">
              ឧទាហរណ៍សន្លឹកទី ១ — ពេលបោះពុម្ពនឹងបានមួយសន្លឹកក្នុងមួយសិស្ស
            </p>
          </AppleCard>
        )}
      </div>

      {mode === 'print' && (
        <PrintPortal>
          <StudentFillSheet cls={currentClass} profile={profile} students={chosen} useKhmerDigits={useKhmerNumerals}  blank={target === BLANK}/>
        </PrintPortal>
      )}
      {mode === 'pdf' && (
        <div
          ref={stageRef}
          aria-hidden="true"
          style={{ position: 'fixed', left: '-10000px', top: 0, pointerEvents: 'none' }}
        >
          {/* one template page + one small header line per student (the big grid is rasterized once) */}
          <StudentFillSheet cls={currentClass} profile={profile} students={chosen.slice(0, 1)} useKhmerDigits={useKhmerNumerals}  blank={target === BLANK}/>
          <StudentFillStrips cls={currentClass} students={chosen} useKhmerDigits={useKhmerNumerals} blank={target === BLANK} />
        </div>
      )}
    </div>
  );
};
