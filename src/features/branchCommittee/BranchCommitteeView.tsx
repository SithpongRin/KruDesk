import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  Eye,
  GitFork,
  Printer,
  RotateCcw,
  Settings2,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { db, saveProfile, setSetting } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { BranchCommittee, Profile, SchoolClass, Student } from '../../types/domain';
import { getActiveStudentsOrdered } from '../../lib/attendance';
import { buildExportFileName } from '../../lib/exportFilename';
import {
  DEFAULT_SUB_BRANCH_COUNT,
  MAX_SUB_BRANCH_COUNT,
  MIN_SUB_BRANCH_COUNT,
  assignStudentToSubBranch,
  assignTopRole,
  clearSubBranches,
  getAssignedStudentIds,
  getUnassignedStudentIds,
  normalizeBranchCommittee,
  randomizeSubBranches,
  removeStudentFromSubBranch,
  resizeSubBranches,
  type SubBranchRole,
  type TopCommitteeRole,
} from '../../lib/branchCommittee';
import {
  DropZone,
  LeaderSlot,
  StudentChip,
  type ChipMenuAction,
} from './CommitteeEditorParts';
import { blobToDataUrl } from '../../services/backup';
import { cropAndCompressPhoto3x4 } from '../../utils/photo';
import { isSealImage, type SealImage } from '../../utils/directorSeal';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import { AppleBadge } from '../../components/common/AppleBadge';
import { AppleModal } from '../../components/common/AppleModal';
import { AppleSegmentedControl } from '../../components/common/AppleSegmentedControl';
import { EmptyState } from '../../components/common/EmptyState';
import { DocumentSignDialog } from '../../components/common/DocumentSignDialog';
import {
  createDefaultSignOptions,
  type DocumentSignOptions,
} from '../../print/DocumentSignature';
import { BranchCommitteeSheet } from '../../print/BranchCommitteeSheet';
import {
  ensurePrintFontsReady,
  exportPrintNodesToPdf,
  nextPaint,
} from '../../services/pdfExport';
import { printPortalContent } from '../../services/directPrint';
import { PrintPortal } from '../../components/common/PrintPortal';
import { HeaderOverflowMenu, PageHeader } from '../../components/layout/PageHeader';

interface BranchCommitteeViewProps {
  profile: Profile;
}

type ViewTab = 'edit' | 'preview';

async function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 450, height: img.naturalHeight || 600 });
    img.onerror = () => resolve({ width: 450, height: 600 });
    img.src = dataUrl;
  });
}

export const BranchCommitteeView: React.FC<BranchCommitteeViewProps> = ({ profile }) => {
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
  const [districtInput, setDistrictInput] = useState(profile.district ?? '');
  const [isSavingDistrict, setIsSavingDistrict] = useState(false);

  useEffect(() => {
    setDistrictInput(profile.district ?? '');
  }, [profile.district]);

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

  const committee: BranchCommittee = useMemo(
    () =>
      normalizeBranchCommittee(
        currentClass?.branchCommittee,
        activeStudentIds,
        DEFAULT_SUB_BRANCH_COUNT
      ),
    [currentClass?.branchCommittee, activeStudentIds]
  );

  const updateQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  const assignedIds = useMemo(() => getAssignedStudentIds(committee), [committee]);
  const unassignedIds = useMemo(
    () => getUnassignedStudentIds(committee, activeStudentIds),
    [committee, activeStudentIds]
  );

  const hasAnySubBranchMember = useMemo(
    () =>
      committee.subBranches.some(
        (g) => g.leaderId !== null || g.deputyId !== null || g.memberIds.length > 0
      ),
    [committee]
  );

  const teacherPhotoRow = useLiveQuery(() => db.settings.get('teacherPhoto'), []);
  const teacherPhoto: SealImage | undefined = isSealImage(teacherPhotoRow?.value)
    ? teacherPhotoRow.value
    : undefined;
  const teacherPhotoInputRef = useRef<HTMLInputElement>(null);

  const borderRow = useLiveQuery(() => db.settings.get('branchCommitteeBorder'), []);
  const showBorder = borderRow?.value !== false;

  const savedPlaceRow = useLiveQuery(() => db.settings.get('documentPlace'), []);
  const savedLunarRow = useLiveQuery(() => db.settings.get('documentLunarDate'), []);

  const [signAction, setSignAction] = useState<'pdf' | 'print' | null>(null);
  const [isHeaderOpen, setIsHeaderOpen] = useState(false);
  const [printSignOptions, setPrintSignOptions] = useState<DocumentSignOptions | null>(null);
  const [directPrintSignOptions, setDirectPrintSignOptions] = useState<DocumentSignOptions | null>(
    null
  );
  const pdfStageRef = useRef<HTMLDivElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(0.7);

  useEffect(() => {
    if (tab !== 'preview') return;
    const el = previewWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const SHEET_W_PX = 1122.52; // 297mm at 96dpi
    const updateScale = () => {
      const avail = Math.max(240, el.clientWidth - 24);
      setPreviewScale(Math.min(0.95, avail / SHEET_W_PX));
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

  const updateCommittee = (
    updater: (prev: BranchCommittee) => BranchCommittee
  ): Promise<BranchCommittee | null> => {
    const classId = currentClass?.id;
    if (!classId) return Promise.resolve(null);
    const run = async (): Promise<BranchCommittee> => {
      const [freshCls, freshStudents] = await Promise.all([
        db.classes.get(classId),
        db.students.where('classId').equals(classId).toArray(),
      ]);
      const freshActiveIds = getActiveStudentsOrdered(freshStudents)
        .map((s) => s.id)
        .filter((id): id is number => typeof id === 'number');
      const base = normalizeBranchCommittee(
        freshCls?.branchCommittee,
        freshActiveIds,
        DEFAULT_SUB_BRANCH_COUNT
      );
      const rawNext = updater(base);
      const normalized = normalizeBranchCommittee(
        rawNext,
        freshActiveIds,
        rawNext.subBranches.length
      );
      await db.classes.update(classId, { branchCommittee: normalized });
      return normalized;
    };
    const nextPromise = updateQueueRef.current.then(run, run);
    updateQueueRef.current = nextPromise;
    return nextPromise;
  };

  const handleSaveDistrict = async () => {
    const trimmed = districtInput.trim();
    if (trimmed === (profile.district ?? '').trim()) return;
    setIsSavingDistrict(true);
    try {
      await saveProfile({
        ...profile,
        district: trimmed || undefined,
      });
      addToast({ type: 'success', title: 'បានរក្សាទុកព័ត៌មានស្រុក/ខណ្ឌ' });
    } catch {
      addToast({ type: 'error', title: 'មិនអាចរក្សាទុកបានទេ' });
    } finally {
      setIsSavingDistrict(false);
    }
  };

  const handleTeacherPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast({ type: 'error', title: 'សូមជ្រើសរើសឯកសាររូបភាពប៉ុណ្ណោះ' });
      return;
    }
    try {
      const blob = await cropAndCompressPhoto3x4(file, 600, 0.85);
      const dataUrl = await blobToDataUrl(blob);
      const dims = await loadImageDimensions(dataUrl);
      await setSetting<SealImage>('teacherPhoto', {
        dataUrl,
        width: dims.width,
        height: dims.height,
      });
      addToast({ type: 'success', title: 'បានរក្សាទុករូបថតគ្រូបន្ទុកថ្នាក់' });
    } catch {
      addToast({ type: 'error', title: 'មិនអាចដំណើរការរូបភាពបានទេ' });
    }
  };

  const handleRemoveTeacherPhoto = async () => {
    await db.settings.delete('teacherPhoto');
    addToast({ type: 'info', title: 'បានលុបរូបថតគ្រូ' });
  };

  const handleTopRoleChange = async (role: TopCommitteeRole, rawValue: string) => {
    const studentId = rawValue ? Number(rawValue) : null;
    await updateCommittee((prev) => assignTopRole(prev, role, studentId));
  };

  const handleRandomizeAll = async () => {
    const next = await updateCommittee((prev) =>
      randomizeSubBranches(prev, activeStudentIds, { mode: 'all' })
    );
    if (!next) return;
    addToast({
      type: 'success',
      title: 'បានចែកអនុសាខាដោយចៃដន្យ (Random) រួចរាល់!',
      message: `បែងចែកសិស្សទៅតាម ${fmt(next.subBranches.length)} អនុសាខា។`,
    });
  };

  const handleRandomizeUnassigned = async () => {
    if (unassignedIds.length === 0) return;
    await updateCommittee((prev) =>
      randomizeSubBranches(prev, activeStudentIds, { mode: 'unassignedOnly' })
    );
    addToast({
      type: 'success',
      title: 'បានដាក់សិស្សនៅសល់ដោយចៃដន្យ (Random)!',
    });
  };

  const handleClearSubBranches = async () => {
    await updateCommittee((prev) => clearSubBranches(prev));
    addToast({ type: 'info', title: 'បានសម្អាតការបែងចែកអនុសាខា' });
  };

  const handleSubBranchCountChange = async (newCount: number) => {
    await updateCommittee((prev) => resizeSubBranches(prev, newCount));
  };

  const handleQuickAssignUnassigned = async (studentId: number, groupIdx: number) => {
    await updateCommittee((prev) => {
      const group = prev.subBranches[groupIdx];
      if (!group) return prev;
      const role =
        group.leaderId === null ? 'leader' : group.deputyId === null ? 'deputy' : 'member';
      return assignStudentToSubBranch(prev, studentId, groupIdx, role);
    });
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
        await printPortalContent('A4', 'landscape', () => setDirectPrintSignOptions(null));
      } catch (err) {
        setDirectPrintSignOptions(null);
        console.error('BranchCommittee print failed:', err);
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
        document: 'រចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់',
        className: currentClass.name,
        year: currentClass.academicYear,
        ext: 'pdf',
        useKhmerDigits: useKhmerNumerals,
      });
      const exported = await exportPrintNodesToPdf(pageNodes, {
        fileName,
        orientation: 'landscape',
        pixelRatio: 3,
      });
      if (exported) {
        addToast({ type: 'success', title: 'នាំចេញ PDF ជោគជ័យ!', message: fileName });
      }
    } catch (err) {
      console.error('BranchCommittee export failed:', err);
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
          icon={<GitFork size={28} />}
          title="មិនទាន់មានថ្នាក់រៀននៅឡើយទេ"
          hint="សូមបង្កើតថ្នាក់រៀន និងបញ្ចូលឈ្មោះសិស្សជាមុនសិន។"
          actionLabel="ទៅកាន់ សិស្ស"
          onAction={() => setActiveView('students')}
        />
      </div>
    );
  }

  const topRoleLabel = (id: number): string | null => {
    if (committee.presidentId === id) return 'ប្រធានសាខា';
    if (committee.vicePresident1Id === id) return 'អនុប្រធានទី ១';
    if (committee.vicePresident2Id === id) return 'អនុប្រធានទី ២';
    return null;
  };

  const placementOf = (id: number): string | null => {
    const top = topRoleLabel(id);
    if (top) return top;
    const gIdx = committee.subBranches.findIndex(
      (g) => g.leaderId === id || g.deputyId === id || g.memberIds.includes(id)
    );
    return gIdx >= 0 ? `អនុសាខាទី ${fmt(gIdx + 1)}` : null;
  };

  const moveToGroup = (studentId: number, gIdx: number, role: SubBranchRole) => {
    if (topRoleLabel(studentId)) return;
    void updateCommittee((prev) => assignStudentToSubBranch(prev, studentId, gIdx, role));
  };

  const unassign = (studentId: number) => {
    if (topRoleLabel(studentId)) return;
    void updateCommittee((prev) => removeStudentFromSubBranch(prev, studentId));
  };

  const renderGroupChip = (
    studentId: number,
    gIdx: number,
    role: SubBranchRole
  ) => {
    const st = studentMap.get(studentId);
    if (!st) return null;
    const actions: ChipMenuAction[] = [];
    if (role !== 'leader')
      actions.push({ label: 'ធ្វើជាប្រធានអនុសាខា', onSelect: () => moveToGroup(studentId, gIdx, 'leader') });
    if (role !== 'deputy')
      actions.push({ label: 'ធ្វើជាអនុប្រធានអនុសាខា', onSelect: () => moveToGroup(studentId, gIdx, 'deputy') });
    if (role !== 'member')
      actions.push({ label: 'ធ្វើជាសមាជិក', onSelect: () => moveToGroup(studentId, gIdx, 'member') });
    actions.push({ label: 'ដកចេញពីអនុសាខា', danger: true, onSelect: () => unassign(studentId) });
    return (
      <StudentChip
        key={`chip-${studentId}`}
        student={st}
        role={role}
        actions={actions}
        moveTargets={committee.subBranches
          .map((_, i) => i)
          .filter((i) => i !== gIdx)
          .map((i) => ({ label: fmt(i + 1), onSelect: () => moveToGroup(studentId, i, 'member') }))}
      />
    );
  };

  const renderEmptySlot = (text: string) => (
    <div className="px-2.5 py-1.5 rounded-xl border border-dashed border-black/[0.15] dark:border-white/[0.15] text-[11px] text-[#86868b]">
      {text}
    </div>
  );

  const sectionClass =
    'rounded-2xl bg-white dark:bg-[#1c1c1e] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_2px_12px_rgba(0,0,0,0.04)] p-4 sm:p-5';

  const stepBadge = (n: number) => (
    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0071e3] text-white text-xs font-bold shrink-0">
      {fmt(n)}
    </span>
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1500px] mx-auto space-y-5 print:p-0 print:m-0 print:max-w-none print:space-y-0">
      {/* Screen UI (hidden when printing via browser) */}
      <div className="space-y-5 print:hidden">
        {/* Top Toolbar */}
        <PageHeader
          title={`គណៈកម្មាធិការសាខាថ្នាក់ទី ${currentClass.name}`}
          subtitle={
            <>
              <span>ឆ្នាំសិក្សា {fmt(currentClass.academicYear)}</span>
              <AppleBadge variant="blue" size="sm">
                សិស្សសរុប {fmt(activeStudents.length)}
              </AppleBadge>
              <AppleBadge variant="green" size="sm">
                បានចែក {fmt(assignedIds.size)}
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

              <HeaderOverflowMenu
                items={[
                  {
                    id: 'header-setup',
                    label: 'ក្បាលទំព័រ',
                    icon: <Settings2 size={14} />,
                    onSelect: () => setIsHeaderOpen(true),
                  },
                ]}
              />

              <label className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-xs font-medium font-kantumruy text-[#1d1d1f] dark:text-[#f5f5f7] cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="branch-border-toggle"
                  checked={showBorder}
                  onChange={(e) => void setSetting('branchCommitteeBorder', e.target.checked)}
                  className="accent-[#0071e3]"
                />
                ដាក់ស៊ុម
              </label>

              <AppleButton
                variant="secondary"
                size="sm"
                icon={<Printer size={14} />}
                disabled={activeStudents.length === 0}
                onClick={() => setSignAction('print')}
              >
                បោះពុម្ព
              </AppleButton>

              <AppleButton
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
            icon={<GitFork size={28} />}
            title="មិនទាន់មានសិស្សក្នុងថ្នាក់នេះទេ"
            hint="សូមបញ្ចូលឈ្មោះសិស្សជាមុនសិន ដើម្បីរៀបចំរចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់។"
            actionLabel="ទៅកាន់ សិស្ស"
            onAction={() => setActiveView('students')}
          />
        ) : tab === 'preview' ? (
          <AppleCard className="bg-[#f5f5f7] dark:bg-white/[0.02]">
            <div ref={previewWrapRef} className="w-full overflow-x-auto flex justify-center py-2">
              <div
                style={{
                  width: `${297 * previewScale}mm`,
                  height: `${210 * previewScale}mm`,
                }}
                className="relative shrink-0"
              >
                <div
                  className="shadow-xl origin-top-left"
                  style={{ transform: `scale(${previewScale})` }}
                >
                  <BranchCommitteeSheet
                    cls={currentClass}
                    profile={profile}
                    committee={committee}
                    students={activeStudents}
                    teacherPhoto={teacherPhoto}
                    signOptions={previewSignOptions}
                    showBorder={showBorder}
                  />
                </div>
              </div>
            </div>
          </AppleCard>
        ) : (
          <div className="space-y-5">
            {/* Step 1: President + 2 Vice Presidents (teacher picks) */}
            <section className={sectionClass}>
              <div className="flex items-center gap-2.5 mb-3.5">
                {stepBadge(1)}
                <div>
                  <h2 className="text-sm font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy">
                    ជ្រើសថ្នាក់ដឹកនាំសាខា
                  </h2>
                  <p className="text-[11px] text-[#86868b]">
                    ចុចលើប្រអប់ ហើយវាយឈ្មោះដើម្បីស្វែងរក
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(
                  [
                    ['president', 'ប្រធានសាខា', 'red', committee.presidentId],
                    ['vicePresident1', 'អនុប្រធានទី ១', 'blue', committee.vicePresident1Id],
                    ['vicePresident2', 'អនុប្រធានទី ២', 'blue', committee.vicePresident2Id],
                  ] as const
                ).map(([role, title, accent, selectedId]) => (
                  <LeaderSlot
                    key={role}
                    title={title}
                    accent={accent}
                    selected={selectedId !== null ? studentMap.get(selectedId) : undefined}
                    students={activeStudents}
                    placementOf={placementOf}
                    onPick={(id) => void handleTopRoleChange(role, id === null ? '' : String(id))}
                  />
                ))}
              </div>
            </section>

            {/* Step 2: Sub-branches (Random or by hand) */}
            <section className={sectionClass}>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  {stepBadge(2)}
                  <div>
                    <h2 className="text-sm font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy">
                      ចែកអនុសាខា
                    </h2>
                    <p className="text-[11px] text-[#86868b]">
                      ចុច Random ហើយបើចង់កែ៖ អូសឈ្មោះទៅជួរផ្សេង ឬចុចលើឈ្មោះ
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#6e6e73] dark:text-[#98989d]">
                    <span>ចំនួន</span>
                    <select
                      aria-label="ចំនួនអនុសាខា"
                      value={committee.subBranches.length}
                      onChange={(e) => void handleSubBranchCountChange(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#f5f5f7] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12]"
                    >
                      {Array.from(
                        { length: MAX_SUB_BRANCH_COUNT - MIN_SUB_BRANCH_COUNT + 1 },
                        (_, idx) => MIN_SUB_BRANCH_COUNT + idx
                      ).map((n) => (
                        <option key={n} value={n} className="dark:bg-[#1c1c1e]">
                          {fmt(n)} អនុសាខា
                        </option>
                      ))}
                    </select>
                  </label>

                  {hasAnySubBranchMember && (
                    <AppleButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      icon={<RotateCcw size={13} />}
                      onClick={() => void handleClearSubBranches()}
                    >
                      សម្អាត
                    </AppleButton>
                  )}

                  {hasAnySubBranchMember && unassignedIds.length > 0 && (
                    <AppleButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<Shuffle size={13} />}
                      onClick={() => void handleRandomizeUnassigned()}
                    >
                      Random តែអ្នកនៅសល់ ({fmt(unassignedIds.length)})
                    </AppleButton>
                  )}

                  <AppleButton
                    type="button"
                    variant="primary"
                    size="md"
                    icon={<Shuffle size={15} />}
                    onClick={() => void handleRandomizeAll()}
                  >
                    {hasAnySubBranchMember ? 'Random ម្ដងទៀត' : 'Random ចែកអនុសាខា'}
                  </AppleButton>
                </div>
              </div>

              {/* Sub-branch columns, laid out like the printed sheet */}
              <div
                className="grid gap-2.5"
                style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}
              >
                {committee.subBranches.map((group, gIdx) => {
                  const groupCount =
                    (group.leaderId !== null ? 1 : 0) +
                    (group.deputyId !== null ? 1 : 0) +
                    group.memberIds.length;
                  return (
                    <DropZone
                      key={`group-${gIdx}`}
                      label={`អនុសាខាទី ${fmt(gIdx + 1)}`}
                      onDropStudent={(id) => moveToGroup(id, gIdx, 'member')}
                      className="rounded-2xl bg-[#f5f5f7] dark:bg-white/[0.04] p-2.5 flex flex-col gap-1.5 transition-shadow"
                    >
                      <div className="flex items-center justify-between px-0.5 pb-1">
                        <h3 className="text-[13px] font-bold text-[#1e3a8a] dark:text-[#60a5fa] font-kantumruy">
                          អនុសាខាទី {fmt(gIdx + 1)}
                        </h3>
                        <span className="text-[11px] text-[#86868b]">{fmt(groupCount)} នាក់</span>
                      </div>

                      <DropZone onDropStudent={(id) => moveToGroup(id, gIdx, 'leader')}>
                        {group.leaderId !== null
                          ? renderGroupChip(group.leaderId, gIdx, 'leader')
                          : renderEmptySlot('ប្រធាន — អូសឈ្មោះមកទីនេះ')}
                      </DropZone>
                      <DropZone onDropStudent={(id) => moveToGroup(id, gIdx, 'deputy')}>
                        {group.deputyId !== null
                          ? renderGroupChip(group.deputyId, gIdx, 'deputy')
                          : renderEmptySlot('អនុប្រធាន — អូសឈ្មោះមកទីនេះ')}
                      </DropZone>

                      <div className="flex flex-col gap-1.5 pt-1 mt-0.5 border-t border-black/[0.06] dark:border-white/[0.08] min-h-[40px]">
                        {group.memberIds.map((id) => renderGroupChip(id, gIdx, 'member'))}
                        {group.memberIds.length === 0 && (
                          <div className="text-[11px] text-[#86868b] italic px-1 py-1">
                            មិនទាន់មានសមាជិក
                          </div>
                        )}
                      </div>
                    </DropZone>
                  );
                })}
              </div>

              {/* Unassigned tray */}
              <DropZone
                label="សិស្សមិនទាន់ចែក"
                onDropStudent={unassign}
                className={`mt-3 rounded-2xl border border-dashed p-3 transition-shadow ${
                  unassignedIds.length > 0
                    ? 'border-amber-500/50 bg-amber-50/70 dark:bg-amber-500/[0.06]'
                    : 'border-black/[0.12] dark:border-white/[0.12]'
                }`}
                activeClassName="ring-2 ring-amber-500"
              >
                <div className="text-xs font-bold text-[#1d1d1f] dark:text-[#f5f5f7] mb-1">
                  សិស្សមិនទាន់ចែក ({fmt(unassignedIds.length)} នាក់)
                </div>
                {unassignedIds.length === 0 ? (
                  <div className="text-[11px] text-[#86868b]">
                    សិស្សទាំងអស់មានអនុសាខាហើយ។ អូសឈ្មោះមកទីនេះ ដើម្បីដកចេញពីអនុសាខា។
                  </div>
                ) : (
                  <>
                    <div className="text-[11px] text-[#6e6e73] dark:text-[#98989d] mb-2">
                      អូសឈ្មោះទៅអនុសាខា ឬចុចលើឈ្មោះ ហើយជ្រើសលេខអនុសាខា
                    </div>
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}
                    >
                      {unassignedIds.map((id) => {
                        const st = studentMap.get(id);
                        if (!st) return null;
                        return (
                          <StudentChip
                            key={`tray-${id}`}
                            student={st}
                            role="unassigned"
                            actions={[]}
                            moveLabel="ដាក់ចូលអនុសាខា"
                            moveTargets={committee.subBranches.map((_, gIdx) => ({
                              label: fmt(gIdx + 1),
                              onSelect: () => void handleQuickAssignUnassigned(id, gIdx),
                            }))}
                          />
                        );
                      })}
                    </div>
                  </>
                )}
              </DropZone>
            </section>
          </div>
        )}
      </div>

      {/* Header info (teacher photo + district) used on the printed sheet */}
      <AppleModal
        isOpen={isHeaderOpen}
        onClose={() => setIsHeaderOpen(false)}
        title="ក្បាលទំព័រ"
        subtitle="រូបថតគ្រូទទួលបន្ទុកថ្នាក់ និងឈ្មោះស្រុក/ខណ្ឌ សម្រាប់ទម្រង់ Print"
        maxWidth="md"
      >
        <div className="space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="w-16 h-20 rounded-xl border border-[#1d4ed8]/40 bg-[#f5f5f7] dark:bg-white/[0.06] overflow-hidden flex items-center justify-center shrink-0">
              {teacherPhoto ? (
                <img src={teacherPhoto.dataUrl} alt={profile.teacherName} className="w-full h-full object-cover" />
              ) : (
                <User size={24} className="text-[#86868b]" />
              )}
            </div>
            <div className="space-y-2 min-w-0">
              <div>
                <div className="text-sm font-bold text-[#1d1d1f] dark:text-[#f5f5f7] truncate">
                  {profile.teacherName}
                </div>
                <div className="text-[11px] text-[#86868b]">ទីប្រឹក្សា (គ្រូទទួលបន្ទុកថ្នាក់)</div>
              </div>
              <input
                ref={teacherPhotoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                aria-label="បញ្ចូលរូបថតគ្រូ"
                onChange={(e) => void handleTeacherPhotoPick(e)}
              />
              <div className="flex flex-wrap gap-2">
                <AppleButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<Upload size={13} />}
                  onClick={() => teacherPhotoInputRef.current?.click()}
                >
                  {teacherPhoto ? 'ប្ដូររូបគ្រូ' : 'បញ្ចូលរូបគ្រូ'}
                </AppleButton>
                {teacherPhoto && (
                  <AppleButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 size={13} />}
                    onClick={() => void handleRemoveTeacherPhoto()}
                  >
                    លុប
                  </AppleButton>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="branch-district-input"
              className="block text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]"
            >
              ស្រុក / ខណ្ឌ (មិនចាំបាច់)
            </label>
            <div className="flex gap-2">
              <input
                id="branch-district-input"
                type="text"
                value={districtInput}
                onChange={(e) => setDistrictInput(e.target.value)}
                onBlur={() => void handleSaveDistrict()}
                placeholder="ឧ. ស្រុក អង្គស្នួល"
                className="flex-1 px-3 py-2 rounded-xl text-sm bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
              />
              <AppleButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={
                  isSavingDistrict || districtInput.trim() === (profile.district ?? '').trim()
                }
                onClick={() => void handleSaveDistrict()}
              >
                រក្សាទុក
              </AppleButton>
            </div>
            <p className="text-[11px] text-[#86868b]">
              ខេត្ត ({profile.province || '—'}) និងសាលា ({profile.schoolName}) យកតាមការកំណត់។
            </p>
          </div>
        </div>
      </AppleModal>

      <DocumentSignDialog
        isOpen={signAction !== null}
        onClose={() => setSignAction(null)}
        title={
          signAction === 'print'
            ? 'បោះពុម្ពរចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់'
            : 'នាំចេញរចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់ (PDF)'
        }
        subtitle={`ថ្នាក់ទី ${currentClass.name} · ឆ្នាំសិក្សា ${fmt(currentClass.academicYear)}`}
        month={selectedMonth}
        intent={signAction === 'print' ? 'print' : 'export'}
        onConfirm={handleConfirmExport}
      />

      {directPrintSignOptions && (
        <PrintPortal>
          <BranchCommitteeSheet
            cls={currentClass}
            profile={profile}
            committee={committee}
            students={activeStudents}
            teacherPhoto={teacherPhoto}
            signOptions={directPrintSignOptions}
            showBorder={showBorder}
          />
        </PrintPortal>
      )}

      {printSignOptions && (
        <div
          ref={pdfStageRef}
          aria-hidden="true"
          style={{ position: 'fixed', left: '-10000px', top: 0, pointerEvents: 'none' }}
        >
          <BranchCommitteeSheet
            cls={currentClass}
            profile={profile}
            committee={committee}
            students={activeStudents}
            teacherPhoto={teacherPhoto}
            signOptions={printSignOptions}
            showBorder={showBorder}
          />
        </div>
      )}
    </div>
  );
};
