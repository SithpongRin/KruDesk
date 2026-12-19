import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardList, Copy, Check, Download, Eye, Info, Plus, Printer, SlidersHorizontal, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { DutyRosterEntry, Profile, SchoolClass, Student } from '../../types/domain';
import { getActiveStudentsOrdered } from '../../lib/attendance';
import { buildExportFileName } from '../../lib/exportFilename';
import {
  convertDutyCodes,
  DUTY_SYMBOL_CODES,
  DUTY_ROLE_SUGGESTIONS,
  continueDutyBulletOnEnter,
  addDutyEntry,
  applyRoleSuggestion,
  normalizeDutyRoster,
  removeDutyEntry,
  updateDutyEntry,
} from '../../lib/dutyRoster';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { SuggestInput } from '../../components/common/SuggestInput';
import { AppleSelect } from '../../components/common/AppleSelect';
import { AppleModal } from '../../components/common/AppleModal';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import { AppleBadge } from '../../components/common/AppleBadge';
import { AppleSegmentedControl } from '../../components/common/AppleSegmentedControl';
import { EmptyState } from '../../components/common/EmptyState';
import { DocumentSignDialog } from '../../components/common/DocumentSignDialog';
import { createDefaultSignOptions, type DocumentSignOptions } from '../../print/DocumentSignature';
import { DutyRosterSheet } from '../../print/DutyRosterSheet';
import { ensurePrintFontsReady, exportPrintNodesToPdf, nextPaint } from '../../services/pdfExport';
import { printPortalContent } from '../../services/directPrint';
import { PrintPortal } from '../../components/common/PrintPortal';
import { PageHeader } from '../../components/layout/PageHeader';

interface DutyRosterViewProps {
  profile: Profile;
}

type ViewTab = 'edit' | 'preview';

const inputClass =
  'w-full px-2.5 py-1.5 rounded-lg text-xs bg-[#f5f5f7] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-transparent focus:outline-none focus:ring-2 focus:ring-[#0071e3]';

function autoGrow(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

const roleSuggestions = DUTY_ROLE_SUGGESTIONS.map((s) => s.role);

export const DutyRosterView: React.FC<DutyRosterViewProps> = ({ profile }) => {
  const dutyRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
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
  const studentMap = useMemo(() => {
    const map = new Map<number, Student>();
    for (const s of activeStudents) if (s.id !== undefined) map.set(s.id, s);
    return map;
  }, [activeStudents]);

  // Local draft so typing never jumps; every change is written straight to Dexie (offline + synced).
  const stored = useMemo(
    () => normalizeDutyRoster(currentClass?.dutyRoster, activeStudentIds),
    [currentClass?.dutyRoster, activeStudentIds]
  );
  const [draft, setDraft] = useState<DutyRosterEntry[]>(stored);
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

  const commit = (next: DutyRosterEntry[]) => {
    const classId = currentClass?.id;
    if (!classId) return;
    setDraft(next);
    lastWrittenRef.current = JSON.stringify(next);
    const run = () => db.classes.update(classId, { dutyRoster: next });
    saveQueueRef.current = saveQueueRef.current.then(run, run);
  };

  const applyDutyEdit = (idx: number, edit: { text: string; selStart: number; selEnd: number }) => {
    commit(updateDutyEntry(draft, idx, { duty: edit.text }));
    const el = dutyRefs.current[idx];
    if (el) {
      el.value = edit.text;
      el.setSelectionRange(edit.selStart, edit.selEnd);
      autoGrow(el);
    }
  };

  // Enter always stays inside the box (new line); in a bulleted line it carries the bullet on.
  const onDutyKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>, idx: number) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    e.stopPropagation();
    const t = e.currentTarget;
    const edit = continueDutyBulletOnEnter(t.value, t.selectionStart, t.selectionEnd);
    if (edit) {
      e.preventDefault();
      applyDutyEdit(idx, edit);
    }
  };

  const [helpOpen, setHelpOpen] = useState(false);
  const [copiedSymbol, setCopiedSymbol] = useState<string | null>(null);
  const copySymbol = async (symbol: string) => {
    try {
      await navigator.clipboard.writeText(symbol);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = symbol;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedSymbol(symbol);
    window.setTimeout(() => setCopiedSymbol((c) => (c === symbol ? null : c)), 1500);
  };

  const pickedIds = new Set(draft.map((e) => e.studentId).filter((id): id is number => id !== null));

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
        console.error('DutyRoster print failed:', err);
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
        document: 'បំណែងចែកភារកិច្ចថ្នាក់',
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
      console.error('DutyRoster export failed:', err);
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
          icon={<ClipboardList size={28} />}
          title="មិនទាន់មានថ្នាក់រៀននៅឡើយទេ"
          hint="សូមបង្កើតថ្នាក់រៀន និងបញ្ចូលឈ្មោះសិស្សជាមុនសិន។"
          actionLabel="ទៅកាន់ សិស្ស"
          onAction={() => setActiveView('students')}
        />
      </div>
    );
  }

  const sectionClass =
    'rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_2px_12px_rgba(0,0,0,0.04)] p-4 sm:p-5';
  const canAdd = draft.length < activeStudents.length || draft.length === 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto space-y-5 print:p-0 print:m-0 print:max-w-none print:space-y-0">
      <div className="space-y-5 print:hidden">
        <PageHeader
          title={`បំណែងចែកភារកិច្ចថ្នាក់ទី ${currentClass.name}`}
          subtitle={
            <>
              <span>ឆ្នាំសិក្សា {fmt(currentClass.academicYear)}</span>
              <AppleBadge variant="green" size="sm">
                {fmt(draft.length)} ជួរ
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
                disabled={draft.length === 0}
                onClick={() => setSignAction('print')}
              >
                បោះពុម្ព
              </AppleButton>
              <AppleButton
                type="button"
                variant="primary"
                size="sm"
                icon={<Download size={14} />}
                disabled={draft.length === 0}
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
            icon={<ClipboardList size={28} />}
            title="មិនទាន់មានសិស្សក្នុងថ្នាក់នេះទេ"
            hint="សូមបញ្ចូលឈ្មោះសិស្សជាមុនសិន ដើម្បីរៀបចំបំណែងចែកភារកិច្ច។"
            actionLabel="ទៅកាន់ សិស្ស"
            onAction={() => setActiveView('students')}
          />
        ) : tab === 'preview' ? (
          <AppleCard className="bg-[#f5f5f7] dark:bg-white/[0.02]">
            <div ref={previewWrapRef} className="w-full overflow-x-auto flex justify-center py-2">
              <div
                style={{ width: `${210 * previewScale}mm`, height: `${297 * previewScale}mm` }}
                className="relative shrink-0"
              >
                <div className="shadow-xl origin-top-left" style={{ transform: `scale(${previewScale})` }}>
                  <DutyRosterSheet
                    cls={currentClass}
                    profile={profile}
                    entries={draft}
                    students={activeStudents}
                    signOptions={previewSignOptions}
                  />
                </div>
              </div>
            </div>
          </AppleCard>
        ) : (
          <section className={sectionClass}>

            {draft.length === 0 ? (
              <p className="text-xs text-[#86868b] py-6 text-center">
                មិនទាន់មានជួរទេ។ ចុច «បន្ថែមជួរ» ដើម្បីជ្រើសសិស្ស និងដាក់តួនាទី។
              </p>
            ) : (
              <div className="space-y-2">
                <div className="hidden md:grid grid-cols-[2rem_minmax(0,1.3fr)_3rem_minmax(0,1fr)_minmax(0,2fr)_2rem] gap-2 px-1 text-[11px] font-bold text-[#86868b]">
                  <span className="text-center">ល.រ</span>
                  <span>ឈ្មោះ</span>
                  <span className="text-center">ភេទ</span>
                  <span>តួនាទី/មុខងារ</span>
                  <span className="inline-flex items-center gap-1">
                    ភារកិច្ចទទួលខុសត្រូវ
                    <button
                      type="button"
                      aria-label="របៀបសរសេរភារកិច្ច"
                      title="របៀបសរសេរភារកិច្ច"
                      onClick={() => setHelpOpen(true)}
                      className="p-0.5 rounded-full text-[#86868b] hover:text-[#007aff] transition-colors"
                    >
                      <Info size={13} />
                    </button>
                  </span>
                  <span />
                </div>
                {draft.map((entry, idx) => {
                  const st = entry.studentId !== null ? studentMap.get(entry.studentId) : undefined;
                  const options = activeStudents
                    .filter((s) => s.id !== undefined && (s.id === entry.studentId || !pickedIds.has(s.id)))
                    .map((s) => ({ value: s.id as number, label: s.nameKm }));
                  return (
                    <div
                      key={`row-${idx}`}
                      data-duty-row=""
                      className="grid grid-cols-1 md:grid-cols-[2rem_minmax(0,1.3fr)_3rem_minmax(0,1fr)_minmax(0,2fr)_2rem] gap-2 items-start rounded-xl bg-[#fafafa] dark:bg-white/[0.03] p-2"
                    >
                      <span className="hidden md:block text-center text-xs text-[#86868b] pt-2 tabular-nums">
                        {fmt(idx + 1)}
                      </span>
                      <AppleSelect
                        aria-label={`ឈ្មោះសិស្សជួរទី ${idx + 1}`}
                        value={entry.studentId}
                        placeholder="ជ្រើសសិស្ស"
                        options={options}
                        onChange={(v) => commit(updateDutyEntry(draft, idx, { studentId: v }))}
                        className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-[#f5f5f7] dark:bg-white/[0.08]"
                      />
                      <span
                        data-duty-gender=""
                        className="text-xs text-center text-[#1d1d1f] dark:text-[#f5f5f7] pt-2"
                      >
                        {st?.gender ?? '—'}
                      </span>
                      <SuggestInput
                        aria-label={`តួនាទីជួរទី ${idx + 1}`}
                        value={entry.role}
                        placeholder="តួនាទី"
                        suggestions={roleSuggestions}
                        onChange={(v) => commit(applyRoleSuggestion(draft, idx, v))}
                        className={inputClass}
                      />
                      <div className="min-w-0">
                        <textarea
                          ref={(el) => {
                            dutyRefs.current[idx] = el;
                            autoGrow(el);
                          }}
                          aria-label={`ភារកិច្ចជួរទី ${idx + 1}`}
                          value={entry.duty}
                          rows={2}
                          placeholder="ភារកិច្ចទទួលខុសត្រូវ"
                          onChange={(e) => {
                            const t = e.target;
                            const conv = convertDutyCodes(t.value, t.selectionStart ?? t.value.length);
                            if (conv.text !== t.value) {
                              t.value = conv.text;
                              t.setSelectionRange(conv.caret, conv.caret);
                            }
                            autoGrow(t);
                            commit(updateDutyEntry(draft, idx, { duty: conv.text }));
                          }}
                          onKeyDown={(e) => onDutyKeyDown(e, idx)}
                          className={`${inputClass} resize-none min-h-[2.4rem] overflow-hidden whitespace-pre-wrap`}
                        />
                        <p className="mt-0.5 text-[11px] leading-tight text-[#86868b]">\dotc = ●   \dotsq = ■</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`លុបជួរទី ${idx + 1}`}
                        onClick={() => commit(removeDutyEntry(draft, idx))}
                        className="p-2 rounded-lg text-[#86868b] hover:text-[#ff3b30] hover:bg-[#ff3b30]/10 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <AppleModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} title="របៀបសរសេរភារកិច្ច" maxWidth="wide">
              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 md:gap-8">
                <div className="min-w-0">
                  <ul className="space-y-3 text-sm leading-relaxed text-[#1d1d1f] dark:text-[#f5f5f7] list-disc pl-5">
                    <li>ចុច Enter ដើម្បីចុះបន្ទាត់ថ្មីក្នុងប្រអប់ដដែល។</li>
                    <li>វាយកូដនៅខាងស្តាំ ហើយវានឹងប្តូរជានិមិត្តសញ្ញាភ្លាមៗ។ ឬចុចប៊ូតុងចម្លង រួចបិទភ្ជាប់។</li>
                    <li>ចុច Enter លើបន្ទាត់ដែលមានចំណុច នឹងបន្តចំណុចដដែលនៅបន្ទាត់ក្រោម។</li>
                    <li>ចុច Enter លើបន្ទាត់ចំណុចទទេ នឹងលុបចំណុចនោះចេញ។</li>
                  </ul>
                  <p className="mt-5 mb-2 text-xs font-bold text-[#6e6e73] dark:text-[#98989d]">ឧទាហរណ៍</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-3">
                    <div>
                      <p className="mb-1 text-[11px] font-semibold text-[#6e6e73] dark:text-[#98989d]">វាយ</p>
                      <pre className="h-full rounded-xl bg-[#f5f5f7] dark:bg-white/[0.08] p-3 text-sm leading-relaxed whitespace-pre-wrap font-sans">{'\\dotc រៀបចំអនាម័យថ្នាក់\n● ចាត់ចែងសម្អាតសួនច្បារ\n■ ថែរក្សាសម្ភារៈ'}</pre>
                    </div>
                    <div>
                      <p className="mb-1 text-[11px] font-semibold text-[#6e6e73] dark:text-[#98989d]">លទ្ធផល</p>
                      <pre className="h-full rounded-xl border border-[#34c759]/40 bg-[#34c759]/10 p-3 text-sm leading-relaxed whitespace-pre-wrap font-sans text-[#1d1d1f] dark:text-[#f5f5f7]">{'● រៀបចំអនាម័យថ្នាក់\n● ចាត់ចែងសម្អាតសួនច្បារ\n■ ថែរក្សាសម្ភារៈ'}</pre>
                    </div>
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="mb-2 text-xs font-bold text-[#6e6e73] dark:text-[#98989d]">កូដនិមិត្តសញ្ញា</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {DUTY_SYMBOL_CODES.map((c) => (
                      <div key={c.code} className="flex items-center gap-2 rounded-xl bg-[#f5f5f7] dark:bg-white/[0.08] px-3 py-3 text-sm">
                        <div className="flex-1 min-w-0">
                          <b className="block font-mono text-xs">{c.code}</b>
                          {copiedSymbol === c.symbol ? (
                            <span role="status" className="block mt-0.5 text-xs text-[#248a3d] dark:text-[#34c759]">បានចម្លង</span>
                          ) : (
                            <span className="block mt-0.5 truncate text-xs text-[#6e6e73] dark:text-[#98989d]">{c.label}</span>
                          )}
                        </div>
                        <span className="text-2xl leading-none" aria-hidden="true">{c.symbol}</span>
                        <button
                          type="button"
                          aria-label={`ចម្លង ${c.symbol}`}
                          title="ចម្លង"
                          onClick={() => void copySymbol(c.symbol)}
                          className="p-1.5 rounded-md text-[#6e6e73] hover:text-[#007aff] hover:bg-black/[0.05] dark:hover:bg-white/[0.1] transition-colors"
                        >
                          {copiedSymbol === c.symbol ? <Check size={15} /> : <Copy size={15} />}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </AppleModal>

            <div className="mt-4">
              <AppleButton
                type="button"
                variant="secondary"
                size="sm"
                icon={<Plus size={14} />}
                disabled={!canAdd}
                onClick={() => commit(addDutyEntry(draft))}
              >
                បន្ថែមជួរ
              </AppleButton>
            </div>
          </section>
        )}
      </div>

      <DocumentSignDialog
        isOpen={signAction !== null}
        onClose={() => setSignAction(null)}
        title={
          signAction === 'print'
            ? 'បោះពុម្ពបំណែងចែកភារកិច្ចថ្នាក់'
            : 'នាំចេញបំណែងចែកភារកិច្ចថ្នាក់ (PDF)'
        }
        subtitle={`ថ្នាក់ទី ${currentClass.name} · ឆ្នាំសិក្សា ${fmt(currentClass.academicYear)}`}
        month={selectedMonth}
        intent={signAction === 'print' ? 'print' : 'export'}
        onConfirm={handleConfirmExport}
      />

      {directPrintSignOptions && (
        <PrintPortal>
          <DutyRosterSheet
            cls={currentClass}
            profile={profile}
            entries={draft}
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
          <DutyRosterSheet
            cls={currentClass}
            profile={profile}
            entries={draft}
            students={activeStudents}
            signOptions={printSignOptions}
          />
        </div>
      )}
    </div>
  );
};
