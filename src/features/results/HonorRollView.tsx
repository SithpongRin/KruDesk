import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Printer, Trophy } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import {
  resolveScoreConfig,
  type Profile,
  type SchoolClass,
  type ScoreConfig,
} from '../../types/domain';
import { formatKhmerMonthYear, resolveAcademicMonthKey } from '../../lib/khmerDate';
import { buildExportFileName } from '../../lib/exportFilename';
import {
  computeMonthlyResults,
  selectHonorRollStudents,
} from '../../lib/monthlyResults';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import {
  DocumentBorderButton,
  useDocumentBorder,
} from '../../components/common/DocumentBorderButton';
import { EmptyState } from '../../components/common/EmptyState';
import { DocumentSignDialog } from '../../components/common/DocumentSignDialog';
import {
  createDefaultSignOptions,
  type DocumentSignOptions,
} from '../../print/DocumentSignature';
import { HonorRollSheet } from '../../print/HonorRollSheet';
import { FramedHonorRollSheet } from '../../print/FramedHonorRollSheet';
import { ensurePrintFontsReady, exportPrintNodesToPdf, nextPaint } from '../../services/pdfExport';
import { printPortalContent } from '../../services/directPrint';
import { PrintPortal } from '../../components/common/PrintPortal';
import { PageHeader } from '../../components/layout/PageHeader';
import { AppleSelect } from '../../components/common/AppleSelect';

interface HonorRollViewProps {
  profile: Profile;
}

export const HonorRollView: React.FC<HonorRollViewProps> = ({ profile }) => {
  const {
    selectedClassId,
    setSelectedClassId,
    selectedMonth,
    setSelectedMonth,
    useKhmerNumerals,
    setActiveView,
    addToast,
  } = useAppStore();
  const honorRollBorder = useDocumentBorder('honorRollBorder');
  const honorRollNameBanner = useDocumentBorder('honorRollNameBanner');
  const honorRollFramedBorder = useDocumentBorder('honorRollFramedBorder');

  const layoutRow = useLiveQuery(() => db.settings.get('honorRollLayout'), []);
  const layout: 'classic' | 'framed' = layoutRow?.value === 'framed' ? 'framed' : 'classic';

  const fmt = (val: number | string) =>
    useKhmerNumerals ? toKhmerNumerals(val) : toArabicNumerals(String(val));

  const classes = useLiveQuery(async () => {
    const list = await db.classes.toArray();
    return list.sort((a, b) => a.createdAt - b.createdAt);
  }, []);

  const currentClass: SchoolClass | undefined = useMemo(() => {
    if (!classes || classes.length === 0) return undefined;
    return classes.find((c) => c.id === selectedClassId) ?? classes[0];
  }, [classes, selectedClassId]);

  const scoreCfgRow = useLiveQuery(() => db.settings.get('scoreConfig'), []);
  const scoreConfig: ScoreConfig = useMemo(
    () => (resolveScoreConfig(scoreCfgRow?.value as Partial<ScoreConfig> | undefined)),
    [scoreCfgRow]
  );

  const monthData = useLiveQuery(async () => {
    if (!currentClass?.id) return null;
    const classId = currentClass.id;
    const [students, scoreRows] = await Promise.all([
      db.students.where('classId').equals(classId).toArray(),
      db.monthlyScores.where('[classId+month]').equals([classId, selectedMonth]).toArray(),
    ]);
    const scoresByStudent = new Map<number, Record<string, number | null>>();
    for (const r of scoreRows) {
      scoresByStudent.set(r.studentRef, r.scores);
    }
    return { students, scoresByStudent };
  }, [currentClass?.id, selectedMonth]);

  const honor = useMemo(() => {
    if (!currentClass || !monthData) return { items: [], overflowCount: 0 };
    const summary = computeMonthlyResults({
      students: monthData.students,
      subjects: currentClass.subjects,
      month: selectedMonth,
      scoresByStudent: monthData.scoresByStudent,
      attendanceLookup: new Map(),
      takenDates: new Set(),
      scoreConfig,
    });
    return selectHonorRollStudents(summary.rows, 5, 6);
  }, [currentClass, monthData, selectedMonth, scoreConfig]);

  useEffect(() => {
    if (honor.overflowCount > 0) {
      addToast({
        type: 'info',
        title: `មានសិស្សលើស ${fmt(6)} នាក់នៅចំណាត់ថ្នាក់លេខ ១–៥`,
        message: 'តារាងកិត្តិយសបង្ហាញតែ ៦ នាក់ដំបូងប៉ុណ្ណោះ។',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [honor.overflowCount, currentClass?.id, selectedMonth]);

  const academicMonthOptions = useMemo(() => {
    const yearStr = currentClass?.academicYear || profile.academicYear || '2026-2027';
    const order = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    return order.map((m) => resolveAcademicMonthKey(yearStr, m));
  }, [currentClass?.academicYear, profile.academicYear]);

  const savedPlaceRow = useLiveQuery(() => db.settings.get('documentPlace'), []);
  const savedLunarRow = useLiveQuery(() => db.settings.get('documentLunarDate'), []);

  const [signAction, setSignAction] = useState<'pdf' | 'print' | null>(null);
  const [printSignOptions, setPrintSignOptions] = useState<DocumentSignOptions | null>(null);
  const [directPrintSignOptions, setDirectPrintSignOptions] = useState<DocumentSignOptions | null>(
    null
  );
  const pdfStageRef = useRef<HTMLDivElement>(null);

  const previewSignOptions = useMemo(
    () => ({
      ...createDefaultSignOptions(selectedMonth, (savedPlaceRow?.value as string) ?? ''),
      lunarDate: (savedLunarRow?.value as string) ?? '',
    }),
    [selectedMonth, savedPlaceRow, savedLunarRow]
  );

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
        console.error('HonorRoll print failed:', err);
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
        document: 'តារាងកិត្តិយស',
        className: currentClass.name,
        month: selectedMonth,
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
      console.error('HonorRoll export failed:', err);
      addToast({
        type: 'error',
        title: 'នាំចេញមិនបានសម្រេច',
        message: err instanceof Error ? err.message : 'មានបញ្ហាក្នុងការបង្កើត PDF',
      });
    } finally {
      setPrintSignOptions(null);
    }
  };

  const renderSheet = (opts: DocumentSignOptions) =>
    layout === 'framed' ? (
      <FramedHonorRollSheet cls={currentClass!} profile={profile} month={selectedMonth} items={honor.items} signOptions={opts} frame={honorRollFramedBorder} />
    ) : (
      <HonorRollSheet
        nameBanner={honorRollNameBanner}
        borderImage={honorRollBorder}
        cls={currentClass!}
        profile={profile}
        month={selectedMonth}
        items={honor.items}
        signOptions={opts}
      />
    );

  if (!classes || classes.length === 0 || !currentClass) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
        <EmptyState
          icon={<Trophy size={28} />}
          title="មិនទាន់មានថ្នាក់រៀននៅឡើយទេ"
          hint="សូមបង្កើតថ្នាក់រៀន និងបញ្ចូលពិន្ទុប្រចាំខែជាមុនសិន។"
          actionLabel="ទៅកាន់ សិស្ស"
          onAction={() => setActiveView('students')}
        />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto space-y-5">
      <PageHeader
        title={`តារាងកិត្តិយស — ថ្នាក់ទី ${currentClass.name}`}
        subtitle={`${formatKhmerMonthYear(selectedMonth, useKhmerNumerals)} · សិស្សលេខ ១ ដល់ ៥ (${fmt(honor.items.length)} នាក់)`}
        actions={
          <>
            {classes.length > 1 && (
              <AppleSelect
                aria-label="ជ្រើសរើសថ្នាក់"
                value={currentClass.id ?? null}
                options={classes.map((cls) => ({ value: cls.id as number, label: `ថ្នាក់ ${cls.name}` }))}
                onChange={(v) => setSelectedClassId(v)}
                className="text-xs px-3 py-1.5 bg-white dark:bg-[#1c1c1e] border border-black/[0.08] dark:border-white/[0.12]"
              />
            )}

            <AppleSelect
              aria-label="ជ្រើសរើសខែ"
              value={selectedMonth}
              options={(academicMonthOptions.includes(selectedMonth)
                ? academicMonthOptions
                : [selectedMonth, ...academicMonthOptions]
              ).map((ym) => ({ value: ym, label: formatKhmerMonthYear(ym, useKhmerNumerals) }))}
              onChange={(v) => setSelectedMonth(v)}
              className="text-xs px-3 py-1.5 bg-white dark:bg-[#1c1c1e] border border-black/[0.08] dark:border-white/[0.12]"
            />

            <AppleSelect
              aria-label="ជ្រើសរើសបែបតារាង"
              value={layout}
              options={[
                { value: 'classic', label: 'បែបធម្មតា' },
                { value: 'framed', label: 'បែបស៊ុមតុបតែង' },
              ]}
              onChange={(v) => void db.settings.put({ key: 'honorRollLayout', value: v })}
              className="text-xs px-3 py-1.5 bg-white dark:bg-[#1c1c1e] border border-black/[0.08] dark:border-white/[0.12]"
            />
            {layout === 'framed' && <DocumentBorderButton borderKey="honorRollFramedBorder" label="ស៊ុមឈ្មោះ" />}
            {layout === 'classic' && (
              <>
                <DocumentBorderButton borderKey="honorRollBorder" />
                <DocumentBorderButton borderKey="honorRollNameBanner" label="ស៊ុមឈ្មោះ" />
              </>
            )}

            <AppleButton
              variant="secondary"
              size="sm"
              icon={<Printer size={14} />}
              disabled={honor.items.length === 0}
              onClick={() => setSignAction('print')}
            >
              បោះពុម្ព
            </AppleButton>

            <AppleButton
              variant="primary"
              size="sm"
              icon={<Download size={14} />}
              disabled={honor.items.length === 0}
              onClick={() => setSignAction('pdf')}
            >
              នាំចេញ PDF
            </AppleButton>
          </>
        }
      />

      {honor.items.length === 0 ? (
        <EmptyState
          icon={<Trophy size={28} />}
          title="មិនទាន់មានទិន្នន័យចំណាត់ថ្នាក់សម្រាប់ខែនេះទេ"
          hint="សូមបញ្ចូលពិន្ទុប្រចាំខែជាមុនសិន ដើម្បីបង្ហាញតារាងកិត្តិយស។"
          actionLabel="ទៅកាន់ បញ្ជីពិន្ទុ"
          onAction={() => setActiveView('scores')}
        />
      ) : (
        <AppleCard className="overflow-x-auto flex justify-center bg-[#f5f5f7] dark:bg-white/[0.02]">
          <div className="shadow-lg origin-top scale-[0.72] sm:scale-[0.85] lg:scale-100">
            {renderSheet(previewSignOptions)}
          </div>
        </AppleCard>
      )}

      <DocumentSignDialog
        isOpen={signAction !== null}
        onClose={() => setSignAction(null)}
        title={signAction === 'print' ? 'បោះពុម្ពតារាងកិត្តិយស' : 'នាំចេញតារាងកិត្តិយស (PDF)'}
        month={selectedMonth}
        intent={signAction === 'print' ? 'print' : 'export'}
        onConfirm={handleConfirmExport}
      />

      {directPrintSignOptions && (
        <PrintPortal>
          {renderSheet(directPrintSignOptions)}
        </PrintPortal>
      )}

      {printSignOptions && (
        <div
          ref={pdfStageRef}
          aria-hidden="true"
          style={{ position: 'fixed', left: '-10000px', top: 0, pointerEvents: 'none' }}
        >
          {renderSheet(printSignOptions)}
        </div>
      )}
    </div>
  );
};
