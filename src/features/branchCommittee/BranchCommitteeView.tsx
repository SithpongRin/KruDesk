import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowUp,
  Download,
  Eye,
  GitFork,
  Printer,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
  UserPlus,
  X,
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
  type TopCommitteeRole,
} from '../../lib/branchCommittee';
import { blobToDataUrl } from '../../services/backup';
import { cropAndCompressPhoto3x4 } from '../../utils/photo';
import { isSealImage, type SealImage } from '../../utils/directorSeal';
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
import { BranchCommitteeSheet } from '../../print/BranchCommitteeSheet';
import {
  ensurePrintFontsReady,
  exportPrintNodesToPdf,
  nextPaint,
  printWithPageSetup,
} from '../../services/pdfExport';

interface BranchCommitteeViewProps {
  profile: Profile;
}

type ViewTab = 'edit' | 'preview';

const StudentAvatarThumb: React.FC<{ photoBlob?: Blob; name: string }> = ({ photoBlob, name }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photoBlob) {
      setUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(photoBlob);
    setUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [photoBlob]);

  return (
    <div className="w-12 h-16 rounded-lg border border-[#1d4ed8]/40 bg-[#f5f5f7] dark:bg-white/[0.06] overflow-hidden flex items-center justify-center shrink-0">
      {url ? (
        <img src={url} alt={name} className="w-full h-full object-cover" />
      ) : (
        <User size={20} className="text-[#86868b]" />
      )}
    </div>
  );
};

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

  const savedPlaceRow = useLiveQuery(() => db.settings.get('documentPlace'), []);
  const savedLunarRow = useLiveQuery(() => db.settings.get('documentLunarDate'), []);

  const [isSignOpen, setIsSignOpen] = useState(false);
  const [printSignOptions, setPrintSignOptions] = useState<DocumentSignOptions | null>(null);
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

  const handleDirectPrint = async () => {
    await ensurePrintFontsReady();
    printWithPageSetup('A4', 'landscape');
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

  const renderTopRoleSelector = (
    role: TopCommitteeRole,
    title: string,
    badgeColor: 'red' | 'blue',
    selectedId: number | null
  ) => {
    const selectedStudent = selectedId !== null ? studentMap.get(selectedId) : undefined;
    return (
      <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#f5f5f7]/60 dark:bg-white/[0.03] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-xs font-bold font-kantumruy ${
              badgeColor === 'red' ? 'text-[#dc2626]' : 'text-[#0071e3]'
            }`}
          >
            {title}
          </span>
          {selectedId !== null && (
            <button
              type="button"
              onClick={() => void handleTopRoleChange(role, '')}
              aria-label={`ដក${title}`}
              className="text-[#86868b] hover:text-[#ff3b30] p-1 rounded-lg transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <StudentAvatarThumb
            photoBlob={selectedStudent?.photoBlob}
            name={selectedStudent?.nameKm ?? title}
          />
          <div className="flex-1 min-w-0">
            <select
              aria-label={title}
              value={selectedId ?? ''}
              onChange={(e) => void handleTopRoleChange(role, e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#1c1c1e] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
            >
              <option value="" className="dark:bg-[#1c1c1e]">
                -- ជ្រើសរើសសិស្ស --
              </option>
              {activeStudents.map((st) => (
                <option key={st.id} value={st.id} className="dark:bg-[#1c1c1e]">
                  {st.nameKm} ({st.gender})
                </option>
              ))}
            </select>
            {selectedStudent && (
              <div className="text-[11px] text-[#86868b] dark:text-[#98989d] mt-1 truncate">
                {selectedStudent.studentId} · {selectedStudent.gender}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1500px] mx-auto space-y-5 print:p-0 print:m-0 print:max-w-none print:space-y-0">
      {/* Screen UI (hidden when printing via browser) */}
      <div className="space-y-5 print:hidden">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy tracking-wide">
              រចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់ — ថ្នាក់ទី {currentClass.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className="text-xs text-[#86868b] dark:text-[#98989d]">
                ឆ្នាំសិក្សា {fmt(currentClass.academicYear)}
              </span>
              <AppleBadge variant="blue" size="sm">
                សិស្សសរុប {fmt(activeStudents.length)}
              </AppleBadge>
              <AppleBadge variant="green" size="sm">
                បានបែងចែក {fmt(assignedIds.size)}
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
                { value: 'edit', label: 'រៀបចំរចនាសម្ព័ន្ធ', icon: <SlidersHorizontal size={13} /> },
                { value: 'preview', label: 'មើលទម្រង់ Print', icon: <Eye size={13} /> },
              ]}
            />

            <AppleButton
              variant="secondary"
              size="sm"
              icon={<Printer size={14} />}
              disabled={activeStudents.length === 0}
              onClick={() => void handleDirectPrint()}
            >
              បោះពុម្ព
            </AppleButton>

            <AppleButton
              variant="primary"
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
                  />
                </div>
              </div>
            </div>
          </AppleCard>
        ) : (
          <div className="space-y-5">
            {/* Section 1: Teacher Photo & District Header Info */}
            <AppleCard
              title="ព័ត៌មានទីប្រឹក្សា និងក្បាលទំព័រ"
              subtitle="រូបថតគ្រូទទួលបន្ទុកថ្នាក់ និងឈ្មោះស្រុក/ខណ្ឌសម្រាប់បង្ហាញលើទម្រង់ Print"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div className="flex items-center gap-3.5">
                  <div className="w-16 h-20 rounded-xl border border-[#1d4ed8]/40 bg-[#f5f5f7] dark:bg-white/[0.06] overflow-hidden flex items-center justify-center shrink-0">
                    {teacherPhoto ? (
                      <img
                        src={teacherPhoto.dataUrl}
                        alt={profile.teacherName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User size={24} className="text-[#86868b]" />
                    )}
                  </div>
                  <div className="space-y-2 min-w-0">
                    <div>
                      <div className="text-xs font-bold text-[#1d1d1f] dark:text-[#f5f5f7] truncate">
                        {profile.teacherName}
                      </div>
                      <div className="text-[11px] text-[#86868b]">
                        ទីប្រឹក្សា (គ្រូទទួលបន្ទុកថ្នាក់)
                      </div>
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
                      className="flex-1 px-3 py-2 rounded-xl text-xs bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                    />
                    <AppleButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={
                        isSavingDistrict ||
                        districtInput.trim() === (profile.district ?? '').trim()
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
            </AppleCard>

            {/* Section 2: Top 3 Leaders (Teacher chooses President + 2 Vice Presidents) */}
            <AppleCard
              title="គណៈកម្មាធិការថ្នាក់ដឹកនាំសាខា (គ្រូអ្នកជ្រើសរើស)"
              subtitle="ជ្រើសរើស ប្រធានសាខា និង អនុប្រធានទាំង ២ នាក់ — សិស្សដែលបានជ្រើសរើសនឹងត្រូវដកចេញពីបញ្ជី Random អនុសាខាដោយស្វ័យប្រវត្តិ"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {renderTopRoleSelector('president', 'ប្រធានសាខា', 'red', committee.presidentId)}
                {renderTopRoleSelector(
                  'vicePresident1',
                  'អនុប្រធានទី ១',
                  'blue',
                  committee.vicePresident1Id
                )}
                {renderTopRoleSelector(
                  'vicePresident2',
                  'អនុប្រធានទី ២',
                  'blue',
                  committee.vicePresident2Id
                )}
              </div>
            </AppleCard>

            {/* Section 3: Sub-branches (Random or Manual Division) */}
            <AppleCard
              title="ការបែងចែកអនុសាខា (Random ឬ ចែកដោយដៃ)"
              subtitle="ចុច Random ដើម្បីចែកសិស្សនៅសល់ដោយស្វ័យប្រវត្តិ ឬកែសម្រួល/ជ្រើសរើសដោយដៃតាមអនុសាខានីមួយៗ"
              headerAction={
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#6e6e73] dark:text-[#98989d]">
                    <span>ចំនួនអនុសាខា៖</span>
                    <select
                      aria-label="ចំនួនអនុសាខា"
                      value={committee.subBranches.length}
                      onChange={(e) => void handleSubBranchCountChange(Number(e.target.value))}
                      className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-[#f5f5f7] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12]"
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

                  {hasAnySubBranchMember && unassignedIds.length > 0 && (
                    <AppleButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<Shuffle size={13} />}
                      onClick={() => void handleRandomizeUnassigned()}
                    >
                      Random សិស្សនៅសល់ ({fmt(unassignedIds.length)})
                    </AppleButton>
                  )}

                  <AppleButton
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={<Shuffle size={13} />}
                    onClick={() => void handleRandomizeAll()}
                  >
                    Random ចែកអនុសាខា
                  </AppleButton>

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
                </div>
              }
            >
              <div className="space-y-4">
                {/* Unassigned Student Pool for fast manual assignment */}
                {unassignedIds.length > 0 && (
                  <div className="rounded-2xl border border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/[0.06] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
                        សិស្សមិនទាន់បែងចែក ({fmt(unassignedIds.length)} នាក់)
                      </div>
                      <div className="text-[11px] text-[#6e6e73] dark:text-[#98989d]">
                        ចុចលេខអនុសាខាខាងស្ដាំឈ្មោះ ដើម្បីដាក់ចូលដោយដៃភ្លាមៗ
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                      {unassignedIds.map((id) => {
                        const st = studentMap.get(id);
                        if (!st) return null;
                        return (
                          <div
                            key={id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#1c1c1e] border border-black/[0.06] dark:border-white/[0.08]"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[#1d1d1f] dark:text-[#f5f5f7] truncate">
                                {st.nameKm}
                              </div>
                              <div className="text-[10px] text-[#86868b]">{st.gender}</div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {committee.subBranches.map((_, gIdx) => (
                                <button
                                  key={gIdx}
                                  type="button"
                                  title={`ដាក់ចូលអនុសាខាទី ${fmt(gIdx + 1)}`}
                                  onClick={() => void handleQuickAssignUnassigned(id, gIdx)}
                                  className="w-6 h-6 rounded-lg text-[11px] font-bold bg-[#f5f5f7] dark:bg-white/[0.08] hover:bg-[#0071e3] hover:text-white text-[#1d1d1f] dark:text-[#f5f5f7] transition-colors"
                                >
                                  {fmt(gIdx + 1)}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Sub-branch Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {committee.subBranches.map((group, gIdx) => {
                    const groupCount =
                      (group.leaderId !== null ? 1 : 0) +
                      (group.deputyId !== null ? 1 : 0) +
                      group.memberIds.length;
                    const candidateStudents = activeStudents.filter(
                      (s) =>
                        s.id !== undefined &&
                        s.id !== committee.presidentId &&
                        s.id !== committee.vicePresident1Id &&
                        s.id !== committee.vicePresident2Id
                    );

                    return (
                      <div
                        key={`group-card-${gIdx}`}
                        className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#f5f5f7]/50 dark:bg-white/[0.03] p-3.5 flex flex-col gap-3"
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/[0.06] dark:border-white/[0.08]">
                          <h3 className="text-sm font-bold text-[#1e3a8a] dark:text-[#60a5fa] font-kantumruy">
                            អនុសាខាទី {fmt(gIdx + 1)}
                          </h3>
                          <AppleBadge variant="gray" size="sm">
                            {fmt(groupCount)} នាក់
                          </AppleBadge>
                        </div>

                        {/* Leader (ប្រធាន) */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
                              ប្រធានអនុសាខា
                            </span>
                            {group.leaderId !== null && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateCommittee((prev) =>
                                    removeStudentFromSubBranch(prev, group.leaderId!)
                                  )
                                }
                                aria-label={`ដកប្រធានអនុសាខាទី ${fmt(gIdx + 1)}`}
                                className="text-[#86868b] hover:text-[#ff3b30] p-0.5"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                          <select
                            aria-label={`ប្រធានអនុសាខាទី ${fmt(gIdx + 1)}`}
                            value={group.leaderId ?? ''}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : null;
                              if (val === null) {
                                if (group.leaderId !== null) {
                                  void updateCommittee((prev) =>
                                    removeStudentFromSubBranch(prev, group.leaderId!)
                                  );
                                }
                              } else {
                                void updateCommittee((prev) =>
                                  assignStudentToSubBranch(prev, val, gIdx, 'leader')
                                );
                              }
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#1c1c1e] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12]"
                          >
                            <option value="" className="dark:bg-[#1c1c1e]">
                              -- ជ្រើសរើសប្រធាន --
                            </option>
                            {candidateStudents.map((st) => (
                              <option key={st.id} value={st.id} className="dark:bg-[#1c1c1e]">
                                {st.nameKm}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Deputy (អនុប្រធាន) */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-[#6e6e73] dark:text-[#98989d]">
                              អនុប្រធានអនុសាខា
                            </span>
                            {group.deputyId !== null && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateCommittee((prev) =>
                                    removeStudentFromSubBranch(prev, group.deputyId!)
                                  )
                                }
                                aria-label={`ដកអនុប្រធានអនុសាខាទី ${fmt(gIdx + 1)}`}
                                className="text-[#86868b] hover:text-[#ff3b30] p-0.5"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                          <select
                            aria-label={`អនុប្រធានអនុសាខាទី ${fmt(gIdx + 1)}`}
                            value={group.deputyId ?? ''}
                            onChange={(e) => {
                              const val = e.target.value ? Number(e.target.value) : null;
                              if (val === null) {
                                if (group.deputyId !== null) {
                                  void updateCommittee((prev) =>
                                    removeStudentFromSubBranch(prev, group.deputyId!)
                                  );
                                }
                              } else {
                                void updateCommittee((prev) =>
                                  assignStudentToSubBranch(prev, val, gIdx, 'deputy')
                                );
                              }
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl text-xs bg-white dark:bg-[#1c1c1e] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.12]"
                          >
                            <option value="" className="dark:bg-[#1c1c1e]">
                              -- ជ្រើសរើសអនុប្រធាន --
                            </option>
                            {candidateStudents.map((st) => (
                              <option key={st.id} value={st.id} className="dark:bg-[#1c1c1e]">
                                {st.nameKm}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Members (សមាជិក) */}
                        <div className="space-y-1.5 flex-1">
                          <div className="text-[11px] font-semibold text-[#6e6e73] dark:text-[#98989d]">
                            សមាជិក ({fmt(group.memberIds.length)})
                          </div>
                          {group.memberIds.length === 0 ? (
                            <div className="text-[11px] text-[#86868b] italic py-1">
                              មិនទាន់មានសមាជិក
                            </div>
                          ) : (
                            <div className="space-y-1">
                              {group.memberIds.map((memberId) => {
                                const st = studentMap.get(memberId);
                                if (!st) return null;
                                return (
                                  <div
                                    key={memberId}
                                    className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#1c1c1e] border border-black/[0.05] dark:border-white/[0.08]"
                                  >
                                    <span className="text-xs text-[#1d1d1f] dark:text-[#f5f5f7] truncate">
                                      {st.nameKm}
                                    </span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        title="ដំឡើងជាប្រធានអនុសាខា"
                                        onClick={() =>
                                          void updateCommittee((prev) =>
                                            assignStudentToSubBranch(
                                              prev,
                                              memberId,
                                              gIdx,
                                              'leader'
                                            )
                                          )
                                        }
                                        className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[#0071e3]/10 text-[#0071e3] hover:bg-[#0071e3] hover:text-white transition-colors inline-flex items-center gap-0.5"
                                      >
                                        <ArrowUp size={10} />
                                        ប្រធាន
                                      </button>
                                      <button
                                        type="button"
                                        title="ដំឡើងជាអនុប្រធានអនុសាខា"
                                        onClick={() =>
                                          void updateCommittee((prev) =>
                                            assignStudentToSubBranch(
                                              prev,
                                              memberId,
                                              gIdx,
                                              'deputy'
                                            )
                                          )
                                        }
                                        className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-black/[0.05] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] hover:bg-[#0071e3]/15 hover:text-[#0071e3] transition-colors"
                                      >
                                        អនុ
                                      </button>
                                      <button
                                        type="button"
                                        title="ដកចេញពីអនុសាខា"
                                        aria-label={`ដក ${st.nameKm}`}
                                        onClick={() =>
                                          void updateCommittee((prev) =>
                                            removeStudentFromSubBranch(prev, memberId)
                                          )
                                        }
                                        className="text-[#86868b] hover:text-[#ff3b30] p-0.5"
                                      >
                                        <X size={13} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Add member dropdown */}
                        <div className="pt-1 border-t border-black/[0.05] dark:border-white/[0.08]">
                          <div className="relative flex items-center">
                            <UserPlus
                              size={13}
                              className="absolute left-2.5 text-[#0071e3] pointer-events-none"
                            />
                            <select
                              aria-label={`បន្ថែមសិស្សចូលអនុសាខាទី ${fmt(gIdx + 1)}`}
                              value=""
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                if (val) {
                                  void updateCommittee((prev) =>
                                    assignStudentToSubBranch(prev, val, gIdx, 'member')
                                  );
                                }
                              }}
                              className="w-full pl-7 pr-2.5 py-1.5 rounded-xl text-[11px] font-medium bg-white dark:bg-[#1c1c1e] text-[#0071e3] border border-[#0071e3]/25 focus:outline-none focus:ring-2 focus:ring-[#0071e3] cursor-pointer"
                            >
                              <option value="" className="dark:bg-[#1c1c1e]">
                                + បន្ថែមសមាជិកដោយដៃ...
                              </option>
                              {unassignedIds.length > 0 && (
                                <optgroup label="សិស្សមិនទាន់បែងចែក">
                                  {unassignedIds.map((id) => {
                                    const st = studentMap.get(id);
                                    if (!st) return null;
                                    return (
                                      <option key={id} value={id} className="dark:bg-[#1c1c1e]">
                                        {st.nameKm}
                                      </option>
                                    );
                                  })}
                                </optgroup>
                              )}
                              {candidateStudents.some((s) => s.id !== undefined && !unassignedIds.includes(s.id)) && (
                                <optgroup label="ផ្លាស់ប្ដូរពីអនុសាខាផ្សេង">
                                  {candidateStudents
                                    .filter(
                                      (s) =>
                                        s.id !== undefined &&
                                        !unassignedIds.includes(s.id) &&
                                        group.leaderId !== s.id &&
                                        group.deputyId !== s.id &&
                                        !group.memberIds.includes(s.id)
                                    )
                                    .map((st) => (
                                      <option key={st.id} value={st.id} className="dark:bg-[#1c1c1e]">
                                        {st.nameKm}
                                      </option>
                                    ))}
                                </optgroup>
                              )}
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </AppleCard>
          </div>
        )}
      </div>

      {/* Browser Direct Print Sheet (offscreen on screen, full-page in @media print) */}
      <div className="fixed left-[-10000px] top-0 pointer-events-none print:static print:pointer-events-auto">
        <BranchCommitteeSheet
          cls={currentClass}
          profile={profile}
          committee={committee}
          students={activeStudents}
          teacherPhoto={teacherPhoto}
          signOptions={previewSignOptions}
        />
      </div>

      <DocumentSignDialog
        isOpen={isSignOpen}
        onClose={() => setIsSignOpen(false)}
        title="នាំចេញរចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់ (PDF)"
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
          <BranchCommitteeSheet
            cls={currentClass}
            profile={profile}
            committee={committee}
            students={activeStudents}
            teacherPhoto={teacherPhoto}
            signOptions={printSignOptions}
          />
        </div>
      )}
    </div>
  );
};
