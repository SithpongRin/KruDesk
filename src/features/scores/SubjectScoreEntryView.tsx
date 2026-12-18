import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardList, Download, GraduationCap, Printer, Users } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { Profile, SchoolClass } from '../../types/domain';
import { getActiveStudentsOrdered } from '../../lib/attendance';
import { isSubjectActive, sortSubjects } from '../../lib/grading';
import { toLocalDateKey } from '../../lib/khmerDate';
import { formatKhmerLunarLine, getKhmerLunarDate } from '../../lib/khmerLunar';
import { buildExportFileName } from '../../lib/exportFilename';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import { AppleBadge } from '../../components/common/AppleBadge';
import { EmptyState } from '../../components/common/EmptyState';
import { DocumentSignDialog } from '../../components/common/DocumentSignDialog';
import { PrintPortal } from '../../components/common/PrintPortal';
import { PageHeader } from '../../components/layout/PageHeader';
import type { DocumentSignOptions } from '../../print/DocumentSignature';
import { SubjectScoreEntrySheet } from '../../print/SubjectScoreEntrySheet';
import { ensurePrintFontsReady, exportPrintNodesToPdf, nextPaint } from '../../services/pdfExport';
import { printPortalContent } from '../../services/directPrint';
import { usePrintLayoutStore } from '../../store/usePrintLayoutStore';

interface SubjectScoreEntryViewProps {
  profile: Profile;
}

const A4_PORTRAIT_WIDTH_PX = (210 * 96) / 25.4;
const A4_PORTRAIT_HEIGHT_PX = (297 * 96) / 25.4;

export const SubjectScoreEntryView: React.FC<SubjectScoreEntryViewProps> = ({ profile }) => {
  const {
    selectedClassId,
    setSelectedClassId,
    selectedMonth,
    useKhmerNumerals,
    setActiveView,
    addToast,
  } = useAppStore();

  const fmt = useCallback(
    (val: number | string) =>
      useKhmerNumerals ? toKhmerNumerals(val) : toArabicNumerals(String(val)),
    [useKhmerNumerals]
  );

  const [selectedSubject, setSelectedSubject] = useState('');
  const [pendingAction, setPendingAction] = useState<'print' | 'pdf' | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStage, setExportStage] = useState<{
    subjectName?: string;
    signOptions: DocumentSignOptions;
  } | null>(null);

  const pdfStageRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [previewWidth, setPreviewWidth] = useState(560);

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

  // Reset subject selection when switching to a class that does not contain that subject.
  const activeSubjects = useMemo(
    () => sortSubjects(currentClass?.subjects ?? []).filter(isSubjectActive),
    [currentClass?.subjects]
  );

  useEffect(() => {
    if (selectedSubject && !activeSubjects.some((s) => s.name === selectedSubject)) {
      setSelectedSubject('');
    }
  }, [activeSubjects, selectedSubject]);

  const allStudents = useLiveQuery(async () => {
    if (!currentClass?.id) return [];
    const list = await db.students.where('classId').equals(currentClass.id).toArray();
    return list;
  }, [currentClass?.id]);

  const activeStudents = useMemo(
    () => getActiveStudentsOrdered(allStudents ?? []),
    [allStudents]
  );

  const resolvedSubjectName = selectedSubject.trim() || undefined;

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
  }, [activeStudents.length]);

  const previewScale = Math.min(1, Math.max(0.1, previewWidth / A4_PORTRAIT_WIDTH_PX));
  const previewSignOptions = useMemo<DocumentSignOptions>(() => {
    const today = toLocalDateKey();
    let lunarDate = '';
    try {
      lunarDate = formatKhmerLunarLine(getKhmerLunarDate(today));
    } catch {
      lunarDate = '';
    }
    return {
      month: selectedMonth,
      lunarDate,
      place: '',
      gregorianDate: today,
    };
  }, [selectedMonth]);

  const executeExport = async (action: 'print' | 'pdf', signOptions: DocumentSignOptions) => {
    if (!currentClass || activeStudents.length === 0) return;

    setIsExporting(true);
    try {
      // PDF starts with «បង្រួមដាក់ក្នុង ១ ទំព័រ» on (toggle in the preview); print keeps the normal layout.
      usePrintLayoutStore.getState().setFitOnePage(action === 'pdf');
      setExportStage({
        subjectName: resolvedSubjectName,
        signOptions,
      });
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
      const fileName = buildExportFileName({
        document: 'បញ្ជីបំពេញពិន្ទុ',
        className: currentClass.name,
        suffix: resolvedSubjectName || 'ទទេ',
        ext: 'pdf',
        useKhmerDigits: useKhmerNumerals,
      });
      const exported = await exportPrintNodesToPdf(pageNodes, {
        fileName,
        orientation: 'portrait',
        pageSize: 'A4',
        pixelRatio: 3,
        defaultFitOnePage: true,
      });
      if (exported) {
        addToast({ type: 'success', title: 'នាំចេញ PDF ជោគជ័យ!', message: fileName });
      }
    } catch (err) {
      setExportStage(null);
      usePrintLayoutStore.getState().setFitOnePage(false);
      console.error('Subject score-entry export failed:', err);
      addToast({
        type: 'error',
        title: 'នាំចេញមិនបានសម្រេច',
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setIsExporting(false);
      if (action !== 'print') setExportStage(null);
    }
  };

  if (!classes || classes.length === 0) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <EmptyState
          icon={<GraduationCap size={28} />}
          title="មិនទាន់មានថ្នាក់រៀន"
          hint="សូមបង្កើតថ្នាក់រៀន និងបន្ថែមសិស្សជាមុនសិន ដើម្បីបោះពុម្ពបញ្ជីបំពេញពិន្ទុ។"
          actionLabel="ទៅកាន់សិស្ស និងថ្នាក់"
          onAction={() => setActiveView('students')}
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5 font-kantumruy">
      <PageHeader
        title="បញ្ជីបំពេញពិន្ទុ"
        hint="បោះពុម្ពបញ្ជីឈ្មោះសិស្សទទេ ១ តារាងសម្រាប់ទាំងឆ្នាំសិក្សា (វិច្ឆិកា–សីហា) ដើម្បីបំពេញពិន្ទុដោយដៃ បោះពុម្ពម្តងគត់"
        badges={
          currentClass && (
            <>
              <AppleBadge variant="blue" size="sm">
                ថ្នាក់ទី {currentClass.name} ({fmt(currentClass.academicYear)})
              </AppleBadge>
              <AppleBadge variant="gray" size="sm">
                {fmt(activeStudents.length)} នាក់
              </AppleBadge>
            </>
          )
        }
        actions={
          <>
            <AppleButton
              variant="secondary"
              size="sm"
              icon={<Printer size={14} />}
              disabled={!currentClass || activeStudents.length === 0 || isExporting}
              onClick={() => setPendingAction('print')}
            >
              បោះពុម្ព
            </AppleButton>
            <AppleButton
              variant="primary"
              size="sm"
              icon={<Download size={14} />}
              disabled={!currentClass || activeStudents.length === 0 || isExporting}
              onClick={() => setPendingAction('pdf')}
            >
              ទាញយក PDF
            </AppleButton>
          </>
        }
      />

      {!currentClass || activeStudents.length === 0 ? (
        <AppleCard className="p-6">
          <EmptyState
            icon={<Users size={28} />}
            title="មិនទាន់មានសិស្សសកម្មក្នុងថ្នាក់"
            hint="សូមបន្ថែមសិស្សទៅក្នុងថ្នាក់នេះជាមុនសិន ដើម្បីបង្កើតបញ្ជីបំពេញពិន្ទុ។"
            actionLabel="ទៅកាន់សិស្ស"
            onAction={() => setActiveView('students')}
          />
        </AppleCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Inline options */}
          <div className="lg:col-span-4 space-y-4">
            <AppleCard
              title="ជម្រើសបញ្ជី"
              subtitle="កំណត់ព័ត៌មានបំពេញជាមុន ឬទុកទទេសម្រាប់សរសេរដៃ"
              headerAction={<ClipboardList size={16} className="text-[#0071e3]" />}
            >
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="subject-entry-subject"
                    className="block text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] mb-1.5"
                  >
                    មុខវិជ្ជា
                  </label>
                  <select
                    id="subject-entry-subject"
                    value={selectedSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                  >
                    <option value="">ទុកទទេ (ឲ្យគ្រូបំពេញ)</option>
                    {activeSubjects.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.group ? `${s.name} (${s.group})` : s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-[11px] text-[#86868b] leading-relaxed">
                  តារាងមួយមានជួរឈរសម្រាប់គ្រប់ខែ (វិច្ឆិកា–សីហា) លើក្រដាស A4 បញ្ឈរ ១ ទំព័រ ដូច្នេះគ្រូបោះពុម្ពម្តងគត់ ហើយបំពេញពិន្ទុរាល់ខែលើក្រដាសតែមួយ។ ឈ្មោះគ្រូមុខវិជ្ជាទុកទទេសម្រាប់គ្រូមុខវិជ្ជាចុះហត្ថលេខា។
                </p>
              </div>
            </AppleCard>
          </div>

          {/* Right: Scaled Live Preview */}
          <div className="lg:col-span-8 min-w-0">
            <AppleCard
              title="មើលគំរូទំព័រ (A4 បញ្ឈរ · ១ ទំព័រ)"
              subtitle={`ថ្នាក់ទី ${currentClass.name} · សិស្សសរុប ${fmt(activeStudents.length)} នាក់`}
            >
              <div
                data-testid="subject-entry-preview"
                className="w-full overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#f5f5f7] dark:bg-[#111113] p-2 sm:p-4"
              >
                <div ref={previewContainerRef} className="w-full flex justify-center">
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
                      <SubjectScoreEntrySheet
                        cls={currentClass}
                        students={activeStudents}
                        profile={profile}
                        useKhmerDigits={useKhmerNumerals}
                        signOptions={previewSignOptions}
                        subjectName={resolvedSubjectName}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </AppleCard>
          </div>
        </div>
      )}

      <DocumentSignDialog
        isOpen={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title={
          pendingAction === 'print'
            ? 'កំណត់ហត្ថលេខា និងត្រា (បោះពុម្ពបញ្ជីបំពេញពិន្ទុ)'
            : 'កំណត់ហត្ថលេខា និងត្រា (PDF បញ្ជីបំពេញពិន្ទុ)'
        }
        subtitle={
          currentClass
            ? resolvedSubjectName
              ? `ថ្នាក់ទី ${currentClass.name} · ${resolvedSubjectName}`
              : `ថ្នាក់ទី ${currentClass.name}`
            : undefined
        }
        month={selectedMonth}
        intent={pendingAction === 'print' ? 'print' : 'export'}
        hideTeacherSignature
        onConfirm={async (signOptions) => {
          const action = pendingAction;
          setPendingAction(null);
          if (action) await executeExport(action, signOptions);
        }}
      />

      {exportStage && currentClass && (
        <>
          <div
            ref={pdfStageRef}
            aria-hidden="true"
            style={{ position: 'fixed', left: '-14000px', top: 0, pointerEvents: 'none', zIndex: -1 }}
            className="print:hidden"
          >
            <SubjectScoreEntrySheet
              cls={currentClass}
              students={activeStudents}
              profile={profile}
              useKhmerDigits={useKhmerNumerals}
              signOptions={exportStage.signOptions}
              subjectName={exportStage.subjectName}
            />
          </div>

          <PrintPortal>
            <SubjectScoreEntrySheet
              cls={currentClass}
              students={activeStudents}
              profile={profile}
              useKhmerDigits={useKhmerNumerals}
              signOptions={exportStage.signOptions}
              subjectName={exportStage.subjectName}
            />
          </PrintPortal>
        </>
      )}
    </div>
  );
};
