import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Eye, Plus, Printer, SlidersHorizontal, Trash2, UsersRound } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { ClassCommittee, Profile, SchoolClass, Student } from '../../types/domain';
import { getActiveStudentsOrdered } from '../../lib/attendance';
import { buildExportFileName } from '../../lib/exportFilename';
import {
  COMMITTEE_KIND_LABEL,
  COMMITTEE_MAX_OTHERS,
  COMMITTEE_MIN_OTHERS,
  COMMITTEE_MONTHS,
  COMMITTEE_ROLE_SUGGESTIONS,
  addActivity,
  addMember,
  applyStudentToMember,
  buildCommitteeIntro,
  normalizeCommittee,
  removeActivity,
  removeMember,
  resolveIntro,
  toggleActivityMonth,
  updateActivityTitle,
  updateMember,
} from '../../lib/classCommittee';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { AppleSelect } from '../../components/common/AppleSelect';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import { AppleBadge } from '../../components/common/AppleBadge';
import { AppleSegmentedControl } from '../../components/common/AppleSegmentedControl';
import { EmptyState } from '../../components/common/EmptyState';
import { DocumentSignDialog } from '../../components/common/DocumentSignDialog';
import { createDefaultSignOptions, type DocumentSignOptions } from '../../print/DocumentSignature';
import { ClassCommitteeSheet } from '../../print/ClassCommitteeSheet';
import { ensurePrintFontsReady, exportPrintNodesToPdf, nextPaint } from '../../services/pdfExport';
import { printPortalContent } from '../../services/directPrint';
import { PrintPortal } from '../../components/common/PrintPortal';
import { PageHeader } from '../../components/layout/PageHeader';

interface ClassCommitteeViewProps {
  profile: Profile;
}

type ViewTab = 'edit' | 'preview';

const inputClass =
  'w-full px-2.5 py-1.5 rounded-lg text-xs bg-[#f5f5f7] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-transparent focus:outline-none focus:ring-2 focus:ring-[#0071e3]';
const labelClass = 'block text-[11px] font-bold text-[#86868b] mb-1';
const sectionClass =
  'rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_2px_12px_rgba(0,0,0,0.04)] p-4 sm:p-5';

export const ClassCommitteeView: React.FC<ClassCommitteeViewProps> = ({ profile }) => {
  const { selectedClassId, setSelectedClassId, selectedMonth, useKhmerNumerals, setActiveView, addToast } =
    useAppStore();

  const fmt = (val: number | string) =>
    useKhmerNumerals ? toKhmerNumerals(val) : toArabicNumerals(String(val));

  const [tab, setTab] = useState<ViewTab>('edit');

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
    () => activeStudents.map((s) => s.id).filter((id): id is number => typeof id === 'number'),
    [activeStudents]
  );

  // Local draft so typing never jumps; every change is written straight to Dexie (offline + synced).
  const stored = useMemo(
    () => normalizeCommittee(currentClass?.classCommittee, activeStudentIds),
    [currentClass?.classCommittee, activeStudentIds]
  );
  const [draft, setDraft] = useState<ClassCommittee>(stored);
  const lastWrittenRef = useRef<string>(JSON.stringify(stored));
  const draftClassRef = useRef<number | undefined>(currentClass?.id);
  const saveQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    const json = JSON.stringify(stored);
    if (draftClassRef.current !== currentClass?.id || json !== lastWrittenRef.current) {
      draftClassRef.current = currentClass?.id;
      lastWrittenRef.current = json;
      setDraft(stored);
    }
  }, [stored, currentClass?.id]);

  const commit = (next: ClassCommittee) => {
    const classId = currentClass?.id;
    if (!classId) return;
    setDraft(next);
    lastWrittenRef.current = JSON.stringify(next);
    const run = () => db.classes.update(classId, { classCommittee: next });
    saveQueueRef.current = saveQueueRef.current.then(run, run);
  };

  const pickedStudentIds = new Set(
    draft.members.map((m) => m.studentId).filter((id): id is number => id !== null)
  );

  const savedPlaceRow = useLiveQuery(() => db.settings.get('documentPlace'), []);
  const savedLunarRow = useLiveQuery(() => db.settings.get('documentLunarDate'), []);

  const [signAction, setSignAction] = useState<'pdf' | 'print' | null>(null);
  const [printSignOptions, setPrintSignOptions] = useState<DocumentSignOptions | null>(null);
  const [directPrintSignOptions, setDirectPrintSignOptions] = useState<DocumentSignOptions | null>(null);
  const pdfStageRef = useRef<HTMLDivElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(0.75);

  useEffect(() => {
    if (tab !== 'preview') return;
    const el = previewWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const SHEET_W_PX = 793.7;
    const update = () => setPreviewScale(Math.min(1, Math.max(240, el.clientWidth - 24) / SHEET_W_PX));
    update();
    const ro = new ResizeObserver(update);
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
        console.error('ClassCommittee print failed:', err);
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
        document: 'គណៈកម្មការគ្រប់គ្រងថ្នាក់រៀន',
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
      console.error('ClassCommittee export failed:', err);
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
          icon={<UsersRound size={28} />}
          title="មិនទាន់មានថ្នាក់រៀននៅឡើយទេ"
          hint="សូមបង្កើតថ្នាក់រៀន និងបញ្ចូលឈ្មោះសិស្សជាមុនសិន។"
          actionLabel="ទៅកាន់ សិស្ស"
          onAction={() => setActiveView('students')}
        />
      </div>
    );
  }

  const otherCount = draft.members.length - 2;
  const introText = resolveIntro(draft, currentClass, profile);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto space-y-5 print:p-0 print:m-0 print:max-w-none print:space-y-0">
      <div className="space-y-5 print:hidden">
        <PageHeader
          title={`គណៈកម្មការគ្រប់គ្រងថ្នាក់រៀន ថ្នាក់ទី ${currentClass.name}`}
          subtitle={
            <>
              <span>ឆ្នាំសិក្សា {fmt(currentClass.academicYear)}</span>
              <AppleBadge variant="green" size="sm">
                {fmt(draft.members.length)} រូប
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
                icon={<Printer size={14} />}
                onClick={() => setSignAction('print')}
              >
                បោះពុម្ព
              </AppleButton>
              <AppleButton
                type="button"
                variant="primary"
                size="sm"
                icon={<Download size={14} />}
                onClick={() => setSignAction('pdf')}
              >
                នាំចេញ PDF
              </AppleButton>
            </>
          }
        />

        {rawStudents === undefined ? (
          <div className="p-8 text-center text-xs text-[#86868b]">កំពុងផ្ទុកទិន្នន័យសិស្ស...</div>
        ) : tab === 'preview' ? (
          <AppleCard className="bg-[#f5f5f7] dark:bg-white/[0.02]">
            <div ref={previewWrapRef} className="w-full overflow-x-auto flex justify-center py-2">
              <div
                style={{ width: `${210 * previewScale}mm`, height: `${297 * 3 * previewScale}mm` }}
                className="relative shrink-0"
              >
                <div className="shadow-xl origin-top-left" style={{ transform: `scale(${previewScale})` }}>
                  <ClassCommitteeSheet
                    cls={currentClass}
                    profile={profile}
                    committee={draft}
                    signOptions={previewSignOptions}
                  />
                </div>
              </div>
            </div>
          </AppleCard>
        ) : (
          <>
            <datalist id="committee-role-suggestions">
              {COMMITTEE_ROLE_SUGGESTIONS.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>

            <section className={sectionClass}>
              <h3 className="text-sm font-bold mb-1">សមាជិកគណៈកម្មការ</h3>
              <p className="text-[11px] text-[#86868b] mb-3">
                ប្រធាន (តំណាងមាតាបិតា) និងគ្រូបន្ទុកថ្នាក់ ជាសមាជិកថេរ។ សមាជិកក្រុមប្រឹក្សាកុមារ អាចជ្រើសពីបញ្ជីសិស្ស។
              </p>
              <div className="space-y-3">
                {draft.members.map((m, idx) => {
                  const fixed = idx < 2;
                  const label =
                    idx === 0 ? 'ប្រធាន' : idx === 1 ? 'គ្រូបន្ទុកថ្នាក់' : `សមាជិកទី ${idx - 1}`;
                  const options = activeStudents
                    .filter((s) => s.id !== undefined && (s.id === m.studentId || !pickedStudentIds.has(s.id)))
                    .map((s) => ({ value: s.id as number, label: s.nameKm }));
                  return (
                    <div
                      key={`member-${idx}`}
                      data-committee-edit-row=""
                      className="rounded-xl bg-[#fafafa] dark:bg-white/[0.03] p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold">{label}</span>
                        <AppleBadge variant="blue" size="sm">
                          {COMMITTEE_KIND_LABEL[m.kind]}
                        </AppleBadge>
                        <span className="flex-1" />
                        {!fixed && (
                          <button
                            type="button"
                            aria-label={`លុបសមាជិកទី ${idx + 1}`}
                            disabled={otherCount <= COMMITTEE_MIN_OTHERS}
                            onClick={() => commit(removeMember(draft, idx))}
                            className="p-2 rounded-lg text-[#86868b] hover:text-[#ff3b30] hover:bg-[#ff3b30]/10 transition-colors disabled:opacity-30"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_6rem_5rem_minmax(0,1fr)] gap-2">
                        <div>
                          <span className={labelClass}>ឈ្មោះ</span>
                          {m.kind === 'student' && (
                            <AppleSelect
                              aria-label={`ជ្រើសសិស្សសមាជិកទី ${idx + 1}`}
                              value={m.studentId}
                              placeholder="ជ្រើសពីបញ្ជីសិស្ស"
                              options={options}
                              onChange={(v) =>
                                commit(
                                  applyStudentToMember(
                                    draft,
                                    idx,
                                    activeStudents.find((s) => s.id === v)
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 mb-1 rounded-lg text-xs bg-[#f5f5f7] dark:bg-white/[0.08]"
                            />
                          )}
                          <input
                            type="text"
                            aria-label={`ឈ្មោះសមាជិកទី ${idx + 1}`}
                            value={m.name}
                            placeholder={m.kind === 'teacher' ? profile.teacherName || 'ឈ្មោះ' : 'ឈ្មោះ'}
                            onChange={(e) => commit(updateMember(draft, idx, { name: e.target.value }))}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <span className={labelClass}>ភេទ</span>
                          <AppleSelect
                            aria-label={`ភេទសមាជិកទី ${idx + 1}`}
                            value={m.gender || null}
                            placeholder="—"
                            options={[
                              { value: 'ប្រុស', label: 'ប្រុស' },
                              { value: 'ស្រី', label: 'ស្រី' },
                            ]}
                            onChange={(v) =>
                              commit(updateMember(draft, idx, { gender: (v as 'ប្រុស' | 'ស្រី' | null) ?? '' }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-[#f5f5f7] dark:bg-white/[0.08]"
                          />
                        </div>
                        <div>
                          <span className={labelClass}>អាយុ</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`អាយុសមាជិកទី ${idx + 1}`}
                            value={m.age}
                            onChange={(e) => commit(updateMember(draft, idx, { age: e.target.value }))}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <span className={labelClass}>តួនាទី</span>
                          <input
                            type="text"
                            list="committee-role-suggestions"
                            aria-label={`តួនាទីសមាជិកទី ${idx + 1}`}
                            value={m.role}
                            onChange={(e) => commit(updateMember(draft, idx, { role: e.target.value }))}
                            className={inputClass}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2">
                        <div>
                          <span className={labelClass}>ភារកិច្ចទទួលខុសត្រូវ</span>
                          <textarea
                            aria-label={`ភារកិច្ចសមាជិកទី ${idx + 1}`}
                            value={m.responsibility}
                            rows={2}
                            onChange={(e) =>
                              commit(updateMember(draft, idx, { responsibility: e.target.value }))
                            }
                            className={`${inputClass} resize-y min-h-[2.4rem]`}
                          />
                        </div>
                        <div>
                          <span className={labelClass}>មុខងារបច្ចុប្បន្ន</span>
                          <input
                            type="text"
                            aria-label={`មុខងារបច្ចុប្បន្នសមាជិកទី ${idx + 1}`}
                            value={m.occupation}
                            onChange={(e) => commit(updateMember(draft, idx, { occupation: e.target.value }))}
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <AppleButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<Plus size={14} />}
                  disabled={otherCount >= COMMITTEE_MAX_OTHERS}
                  onClick={() => commit(addMember(draft, 'parent'))}
                >
                  បន្ថែមតំណាងមាតាបិតា
                </AppleButton>
                <AppleButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<Plus size={14} />}
                  disabled={otherCount >= COMMITTEE_MAX_OTHERS}
                  onClick={() => commit(addMember(draft, 'student'))}
                >
                  បន្ថែមក្រុមប្រឹក្សាកុមារ
                </AppleButton>
              </div>
            </section>

            <section className={sectionClass}>
              <div className="flex items-center gap-2 mb-2">
                <h3 className="text-sm font-bold">អត្ថបទណែនាំ (ទំព័រទី ២)</h3>
                <span className="flex-1" />
                {draft.intro !== undefined && (
                  <AppleButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => commit({ ...draft, intro: undefined })}
                  >
                    ប្រើអត្ថបទស្វ័យប្រវត្តិ
                  </AppleButton>
                )}
              </div>
              <textarea
                aria-label="អត្ថបទណែនាំ"
                value={introText}
                rows={5}
                onChange={(e) => {
                  const text = e.target.value;
                  const auto = buildCommitteeIntro(currentClass, profile, draft.members);
                  commit({ ...draft, intro: text === auto ? undefined : text });
                }}
                className={`${inputClass} resize-y`}
              />
              <p className="text-[11px] text-[#86868b] mt-1">
                អត្ថបទនេះបង្កើតដោយស្វ័យប្រវត្តិពីថ្នាក់ សាលា និងចំនួនសមាជិក។ អ្នកអាចកែបាន។
              </p>
            </section>

            <section className={sectionClass}>
              <h3 className="text-sm font-bold mb-1">ផែនការសកម្មភាពប្រចាំឆ្នាំ (ទំព័រទី ៣)</h3>
              <p className="text-[11px] text-[#86868b] mb-3">ចុចលើក្រឡាខែ ដើម្បីដាក់ ឬដកពណ៌។</p>
              <div className="overflow-x-auto">
                <div className="min-w-[640px] space-y-2">
                  {draft.activities.map((a, idx) => (
                    <div
                      key={`activity-${idx}`}
                      data-activity-row=""
                      className="flex items-center gap-2 rounded-xl bg-[#fafafa] dark:bg-white/[0.03] p-2"
                    >
                      <span className="w-5 text-center text-xs text-[#86868b] tabular-nums">{fmt(idx + 1)}</span>
                      <input
                        type="text"
                        aria-label={`សកម្មភាពទី ${idx + 1}`}
                        value={a.title}
                        onChange={(e) => commit(updateActivityTitle(draft, idx, e.target.value))}
                        className={`${inputClass} flex-1 min-w-[12rem]`}
                      />
                      <div className="flex gap-1">
                        {Array.from({ length: COMMITTEE_MONTHS }, (_, i) => i + 1).map((month) => {
                          const on = a.months.includes(month);
                          return (
                            <button
                              key={month}
                              type="button"
                              aria-label={`សកម្មភាពទី ${idx + 1} ខែទី ${month}`}
                              aria-pressed={on}
                              onClick={() => commit(toggleActivityMonth(draft, idx, month))}
                              className={`w-7 h-7 rounded-md text-[11px] border transition-colors ${
                                on
                                  ? 'bg-[#00b0f0] border-[#00b0f0] text-white'
                                  : 'bg-white dark:bg-white/[0.06] border-black/[0.12] dark:border-white/[0.15] text-[#86868b]'
                              }`}
                            >
                              {toKhmerNumerals(month)}
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        aria-label={`លុបសកម្មភាពទី ${idx + 1}`}
                        onClick={() => commit(removeActivity(draft, idx))}
                        className="p-2 rounded-lg text-[#86868b] hover:text-[#ff3b30] hover:bg-[#ff3b30]/10 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-4">
                <AppleButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<Plus size={14} />}
                  onClick={() => commit(addActivity(draft))}
                >
                  បន្ថែមសកម្មភាព
                </AppleButton>
              </div>
            </section>
          </>
        )}
      </div>

      <DocumentSignDialog
        isOpen={signAction !== null}
        onClose={() => setSignAction(null)}
        title={
          signAction === 'print'
            ? 'បោះពុម្ពគណៈកម្មការគ្រប់គ្រងថ្នាក់រៀន'
            : 'នាំចេញគណៈកម្មការគ្រប់គ្រងថ្នាក់រៀន (PDF)'
        }
        subtitle={`ថ្នាក់ទី ${currentClass.name} · ឆ្នាំសិក្សា ${fmt(currentClass.academicYear)}`}
        month={selectedMonth}
        intent={signAction === 'print' ? 'print' : 'export'}
        onConfirm={handleConfirmExport}
      />

      {directPrintSignOptions && (
        <PrintPortal>
          <ClassCommitteeSheet
            cls={currentClass}
            profile={profile}
            committee={draft}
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
          <ClassCommitteeSheet
            cls={currentClass}
            profile={profile}
            committee={draft}
            signOptions={printSignOptions}
          />
        </div>
      )}
    </div>
  );
};
