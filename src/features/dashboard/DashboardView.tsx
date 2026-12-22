import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import clsx from 'clsx';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  GraduationCap,
  HardDriveDownload,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { useSyncStore } from '../../services/sync/useSyncStore';
import {
  DEFAULT_ATTENDANCE_CONFIG,
  type AttendanceConfig,
  type Profile,
} from '../../types/domain';
import {
  buildAttendanceLookup,
  buildTakenDatesSet,
  computeStudentMonthlyAttendance,
  getActiveStudentsOrdered,
  getMonthDayInfos,
} from '../../lib/attendance';
import {
  daysAgo,
  getKhmerMonthName,
  formatDateTimeKm,
  formatKhmerMonthYear,
  parseYearMonth,
  toLocalDateKey,
} from '../../lib/khmerDate';
import { formatMinistryDepartment } from '../../lib/provinces';
import { downloadBackupJson } from '../../services/backup';
import { toArabicNumerals, toKhmerNumerals } from '../../utils/khmerNumerals';
import { AppleCard } from '../../components/common/AppleCard';
import { AppleButton } from '../../components/common/AppleButton';
import { AppleBadge } from '../../components/common/AppleBadge';
import { EmptyState } from '../../components/common/EmptyState';
import { AttendanceYearGraph } from './AttendanceYearGraph';
import { buildAttendanceYear, getAcademicYearBounds } from './attendanceYear';

const WEEKDAY_NAMES = ['អាទិត្យ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];

// Glossy buttons of the hero (inline so they win over the glass button rules)
const GLOSS_BLUE: React.CSSProperties = {
  backgroundImage: 'linear-gradient(180deg, #5aa8f7, #2873d0 55%, #1f62b8)',
  boxShadow:
    'inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -1px 0 rgba(0,20,60,0.25), 0 10px 22px -8px rgba(20,80,180,0.75)',
};
const GLOSS_CLEAR: React.CSSProperties = {
  backgroundColor: 'transparent',
  backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.34), rgba(255,255,255,0.12))',
  border: '1px solid rgba(255,255,255,0.5)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 8px 18px -8px rgba(0,10,40,0.6)',
};

interface DashboardViewProps {
  profile: Profile;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ profile }) => {
  const {
    selectedClassId,
    setSelectedClassId,
    selectedMonth,
    useKhmerNumerals,
    setActiveView,
    requestOpenCreateClass,
    requestOpenRollCall,
    addToast,
  } = useAppStore();

  const fmtNum = (val: number | string) =>
    useKhmerNumerals ? toKhmerNumerals(val) : toArabicNumerals(String(val));

  const todayKey = toLocalDateKey();
  const syncEnabled = useSyncStore((s) => s.enabled);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [isRequestingPersist, setIsRequestingPersist] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      navigator.storage
        .persisted()
        .then((val) => setStoragePersisted(val))
        .catch(() => setStoragePersisted(false));
    }
  }, []);

  const classes = useLiveQuery(async () => {
    const list = await db.classes.toArray();
    return list.sort((a, b) => a.createdAt - b.createdAt);
  }, []);

  const allStudents = useLiveQuery(() => db.students.toArray(), []);

  const currentClass = useMemo(() => {
    if (!classes || classes.length === 0) return undefined;
    return classes.find((c) => c.id === selectedClassId) ?? classes[0];
  }, [classes, selectedClassId]);

  useEffect(() => {
    if (classes && classes.length > 0 && !classes.some((c) => c.id === selectedClassId)) {
      if (classes[0].id !== undefined) setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId, setSelectedClassId]);

  const lastBackupRow = useLiveQuery(() => db.settings.get('lastBackupAt'), []);
  const lastBackupAt =
    typeof lastBackupRow?.value === 'number' ? lastBackupRow.value : undefined;
  const backupAgeDays = lastBackupAt !== undefined ? daysAgo(lastBackupAt) : null;
  const isBackupOverdue = backupAgeDays === null || backupAgeDays >= 7;

  const attendanceCfgRow = useLiveQuery(() => db.settings.get('attendanceConfig'), []);
  const attendanceConfig: AttendanceConfig =
    (attendanceCfgRow?.value as AttendanceConfig) ?? DEFAULT_ATTENDANCE_CONFIG;
  const holidays = useLiveQuery(() => db.holidays.toArray(), []);
  const holidayMap = useMemo(
    () => new Map((holidays ?? []).map((h) => [h.date, h.label])),
    [holidays]
  );
  const holidayDates = useMemo(() => new Set(holidayMap.keys()), [holidayMap]);

  const classMonthAttendance = useLiveQuery(async () => {
    if (!currentClass?.id) return [];
    return db.attendance
      .where('[classId+date]')
      .between([currentClass.id, `${selectedMonth}-01`], [currentClass.id, `${selectedMonth}-31`], true, true)
      .toArray();
  }, [currentClass?.id, selectedMonth]);

  const todayAttendance = useLiveQuery(async () => {
    if (!currentClass?.id) return [];
    return db.attendance
      .where('[classId+date]')
      .equals([currentClass.id, todayKey])
      .toArray();
  }, [currentClass?.id, todayKey]);

  const todaySession = useLiveQuery(async () => {
    if (!currentClass?.id) return undefined;
    return db.attendanceSessions.get([currentClass.id, todayKey]);
  }, [currentClass?.id, todayKey]);

  const classMonthSessions = useLiveQuery(async () => {
    if (!currentClass?.id) return [];
    return db.attendanceSessions
      .where('[classId+date]')
      .between([currentClass.id, `${selectedMonth}-01`], [currentClass.id, `${selectedMonth}-31`], true, true)
      .toArray();
  }, [currentClass?.id, selectedMonth]);

  // Whole school year of the selected class (read-only) for the attendance graph
  const academicYear = currentClass?.academicYear || profile.academicYear;
  const yearRecords = useLiveQuery(async () => {
    const classId = currentClass?.id;
    if (!classId) return undefined;
    const { from, to } = getAcademicYearBounds(academicYear);
    const [sessions, attendance] = await Promise.all([
      db.attendanceSessions
        .where('[classId+date]')
        .between([classId, from], [classId, to], true, true)
        .toArray(),
      db.attendance
        .where('[classId+date]')
        .between([classId, from], [classId, to], true, true)
        .toArray(),
    ]);
    return { classId, sessions, attendance };
  }, [currentClass?.id, academicYear]);

  // Aggregate student statistics across all classes & selected class
  const activeAllStudents = useMemo(
    () => (allStudents ?? []).filter((s) => s.status === 'active'),
    [allStudents]
  );
  const totalMale = activeAllStudents.filter((s) => s.gender === 'ប្រុស').length;
  const totalFemale = activeAllStudents.filter((s) => s.gender === 'ស្រី').length;

  const classStudents = useMemo(
    () => (allStudents ?? []).filter((s) => s.classId === currentClass?.id),
    [allStudents, currentClass?.id]
  );
  const activeClassStudentsToday = useMemo(
    () => getActiveStudentsOrdered(classStudents),
    [classStudents]
  );
  const activeClassStudentsMonth = useMemo(
    () => getActiveStudentsOrdered(classStudents, selectedMonth),
    [classStudents, selectedMonth]
  );

  const attendanceYear = useMemo(() => {
    // While switching class the previous class's rows are still here for a moment: ignore them
    const records = yearRecords?.classId === currentClass?.id ? yearRecords : undefined;
    return buildAttendanceYear({
      academicYear,
      todayKey,
      restWeekdays: attendanceConfig.restWeekdays,
      holidays: holidayMap,
      students: classStudents,
      sessions: records?.sessions ?? [],
      attendance: records?.attendance ?? [],
    });
  }, [
    yearRecords,
    currentClass?.id,
    academicYear,
    todayKey,
    attendanceConfig.restWeekdays,
    holidayMap,
    classStudents,
  ]);

  // Today's absences list for the selected class (only valid when today's session is taken)
  const todayAbsences = useMemo(() => {
    if (!todaySession) return [];
    const byId = new Map(activeClassStudentsToday.map((s) => [s.id, s]));
    return (todayAttendance ?? [])
      .map((row) => ({
        student: byId.get(row.studentRef),
        status: row.status,
      }))
      .filter((item): item is { student: NonNullable<typeof item.student>; status: typeof item.status } => Boolean(item.student));
  }, [todaySession, activeClassStudentsToday, todayAttendance]);

  // Top 3 absentees this month (selected class, selectedMonth) counting ONLY taken days
  const topAbsentees = useMemo(() => {
    if (!classMonthAttendance || activeClassStudentsMonth.length === 0) return [];
    const { year, month } = parseYearMonth(selectedMonth);
    const takenDates = buildTakenDatesSet(classMonthSessions ?? []);
    const dayInfos = getMonthDayInfos(year, month, {
      restWeekdays: attendanceConfig.restWeekdays,
      holidayDates,
      todayKey,
      takenDates,
    });
    const lookup = buildAttendanceLookup(classMonthAttendance);

    return activeClassStudentsMonth
      .map((student) => {
        const summary =
          student.id !== undefined
            ? computeStudentMonthlyAttendance(student.id, lookup, dayInfos)
            : { excused: 0, unexcused: 0, total: 0, sickCount: 0, present: 0, takenDaysCount: 0 };
        return { student, summary };
      })
      .filter((x) => x.summary.total > 0)
      .sort(
        (a, b) =>
          b.summary.total - a.summary.total ||
          b.summary.unexcused - a.summary.unexcused ||
          a.student.order - b.student.order
      )
      .slice(0, 3);
  }, [
    classMonthAttendance,
    classMonthSessions,
    activeClassStudentsMonth,
    selectedMonth,
    attendanceConfig.restWeekdays,
    holidayDates,
    todayKey,
  ]);

  const handleQuickBackup = async () => {
    setIsBackingUp(true);
    try {
      const result = await downloadBackupJson();
      addToast({
        type: 'success',
        title: 'ទាញយក Backup ជោគជ័យ!',
        message: `${result.fileName} (${fmtNum(result.summary.studentsCount)} សិស្ស)`,
      });
    } catch {
      addToast({ type: 'error', title: 'មិនអាចបង្កើត Backup បានទេ' });
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleRequestPersist = async () => {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
    setIsRequestingPersist(true);
    try {
      const granted = await navigator.storage.persist();
      setStoragePersisted(granted);
      addToast({
        type: granted ? 'success' : 'info',
        title: granted
          ? 'បានអនុញ្ញាតការរក្សាទុកអចិន្ត្រៃយ៍ហើយ!'
          : 'Browser មិនទាន់អនុញ្ញាតនៅឡើយទេ',
        message: granted
          ? 'ទិន្នន័យត្រូវបានការពារពីការលុបដោយស្វ័យប្រវត្តិ។'
          : 'សូមដំឡើងកម្មវិធី (Chrome → Install KruDesk) ដើម្បីរក្សាទុកទិន្នន័យឱ្យមានសុវត្ថិភាព។',
      });
    } finally {
      setIsRequestingPersist(false);
    }
  };

  const hasClasses = Boolean(classes && classes.length > 0);
  const showClassYear = new Set((classes ?? []).map((c) => c.academicYear)).size > 1;
  const topMax = topAbsentees[0]?.summary.total ?? 1;
  const [todayY, todayM, todayD] = todayKey.split('-').map(Number);
  const todayWeekday = WEEKDAY_NAMES[new Date(todayY, todayM - 1, todayD).getDay()];
  const ministrySubtitle = formatMinistryDepartment(profile.province);

  return (
    <div className="p-4 sm:p-6 lg:p-8 !pb-20 max-w-7xl mx-auto space-y-5">
      {/* Hero: greeting, the class's year of attendance, and today */}
      <section
        className={clsx(
          'rounded-3xl border border-white/[0.35] bg-[#1753b0]/90 dark:bg-[#1d4ea0]/75 p-5 xl:px-6 text-white grid gap-5',
          hasClasses && 'xl:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]'
        )}
        style={{
          backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.14), rgba(255,255,255,0) 45%)',
          boxShadow: '0 18px 40px -14px rgba(20,50,120,0.55)',
        }}
      >
        <div className="min-w-0">
          <div className="text-sm text-[#dbe8ff]">
            ថ្ងៃ{todayWeekday} ទី{fmtNum(todayD)} ខែ{getKhmerMonthName(todayM)} {fmtNum(todayY)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h1 className="text-2xl xl:text-3xl !leading-[1.45] font-bold font-kantumruy">
              សួស្ដី, {profile.teacherName}
            </h1>
            <AppleButton
              variant="primary"
              icon={<CalendarCheck size={17} />}
              onClick={() => setActiveView('attendance')}
              style={GLOSS_CLEAR}
              className="focus-visible:!outline focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-white"
            >
              វត្តមានថ្ងៃនេះ
            </AppleButton>
          </div>
          <p className="text-[13px] text-[#dbe8ff]">
            {profile.schoolName}
            {ministrySubtitle ? ` • ${ministrySubtitle}` : ''} • ឆ្នាំសិក្សា{' '}
            {fmtNum(profile.academicYear)}
          </p>

          {currentClass && (
            <div className="mt-3.5">
              <AttendanceYearGraph
                className={currentClass.name}
                year={attendanceYear}
                useKhmerNumerals={useKhmerNumerals}
                onOpenDay={requestOpenRollCall}
              />
            </div>
          )}
        </div>

        {currentClass && (
          <div
            className="min-w-0 rounded-[20px] bg-white/[0.93] dark:bg-[#101626]/[0.72] px-5 py-4 flex flex-col justify-center text-[#1d1d1f] dark:text-[#f5f5f7]"
            style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.25), 0 16px 30px -16px rgba(0,8,30,0.6)' }}
          >
            <h2 className="text-sm text-[#6e6e73] dark:text-[#b4b9c4]">អវត្តមានថ្ងៃនេះ</h2>
            {!todaySession ? (
              <>
                <div
                  data-testid="today-absences-untaken"
                  className="text-[28px] leading-normal font-bold"
                >
                  មិនទាន់ហៅឈ្មោះ
                </div>
                <AppleButton
                  variant="primary"
                  size="lg"
                  icon={<CalendarCheck size={22} />}
                  onClick={() => requestOpenRollCall(todayKey)}
                  style={GLOSS_BLUE}
                  className="mt-3 w-full min-h-[56px] !rounded-2xl !text-lg focus-visible:!outline focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-[#2f80d8]"
                >
                  ហៅឈ្មោះថ្ងៃនេះ
                </AppleButton>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <div>
                    <div
                      data-testid="today-absences-count"
                      className={`text-4xl !leading-[1.3] font-bold ${
                        todayAbsences.length > 0 ? 'text-[#ff3b30]' : 'text-[#34c759]'
                      }`}
                    >
                      {fmtNum(todayAbsences.length)} នាក់
                    </div>
                    <div className="text-xs text-[#6e6e73] dark:text-[#b4b9c4]">
                      ក្នុងសិស្សសកម្ម {fmtNum(activeClassStudentsToday.length)} នាក់
                    </div>
                  </div>
                  <AppleButton
                    variant="primary"
                    icon={<CalendarCheck size={17} />}
                    onClick={() => requestOpenRollCall(todayKey)}
                    style={GLOSS_BLUE}
                    className="focus-visible:!outline focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-[#2f80d8]"
                  >
                    កត់វត្តមាន
                  </AppleButton>
                </div>
                {todayAbsences.length === 0 ? (
                  <div className="mt-3 border-t border-black/[0.1] dark:border-white/[0.12] pt-3 text-sm text-[#248a3d] dark:text-[#34c759] font-medium">
                    គ្មានសិស្សអវត្តមានទេ — មករៀនគ្រប់គ្នា!
                  </div>
                ) : (
                  <div className="mt-2 max-h-[172px] overflow-y-auto border-t border-black/[0.1] dark:border-white/[0.12] divide-y divide-black/[0.1] dark:divide-white/[0.12]">
                    {todayAbsences.map((item) => (
                      <div
                        key={item.student.id}
                        className="min-h-[42px] py-1.5 pr-1 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex items-baseline gap-2.5">
                          <span className="text-[15px] font-semibold truncate">
                            {item.student.nameKm}
                          </span>
                          <span className="text-xs text-[#6e6e73] dark:text-[#b4b9c4] shrink-0">
                            {fmtNum(item.student.studentId)}
                          </span>
                        </div>
                        <AppleBadge
                          variant={
                            item.status === 'អច្ប'
                              ? 'red'
                              : item.status === 'ឈ'
                                ? 'orange'
                                : 'blue'
                          }
                          size="sm"
                        >
                          {item.status === 'ច្ប'
                            ? 'មានច្បាប់ (ច្ប)'
                            : item.status === 'អច្ប'
                              ? 'អត់ច្បាប់ (អច្ប)'
                              : 'ឈឺ (ឈ)'}
                        </AppleBadge>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Local backup reminder: only in offline-only mode (the Cloud sync banner was removed, #L39) */}
      {!syncEnabled && (
        <div
          data-testid="backup-reminder-card"
          className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
            isBackupOverdue
              ? 'bg-orange-50 dark:bg-orange-500/15 border-orange-300 dark:border-orange-500/40'
              : 'bg-white dark:bg-[#1c1c1e] border-black/[0.06] dark:border-white/[0.08]'
          }`}
        >
          <div className="flex items-start gap-3">
            {isBackupOverdue ? (
              <div className="w-8 h-8 rounded-lg bg-orange-500/15 text-[#ff9500] flex items-center justify-center shrink-0">
                <AlertTriangle size={16} />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-[#34c759] flex items-center justify-center shrink-0">
                <CheckCircle2 size={16} />
              </div>
            )}

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
                  {backupAgeDays === null
                    ? 'អ្នកមិនទាន់បាន Backup ទិន្នន័យនៅឡើយទេ'
                    : isBackupOverdue
                      ? `ដល់ពេល Backup ហើយ (${fmtNum(backupAgeDays)} ថ្ងៃមុន)`
                      : 'ការបម្រុងទុកទិន្នន័យទាន់ពេលវេលា'}
                </h2>
                <AppleBadge variant={isBackupOverdue ? 'orange' : 'green'} size="sm">
                  {backupAgeDays === null
                    ? 'មិនទាន់ Backup'
                    : backupAgeDays === 0
                      ? 'ថ្ងៃនេះ'
                      : `${fmtNum(backupAgeDays)} ថ្ងៃមុន`}
                </AppleBadge>
              </div>
              <p className="text-xs text-[#6e6e73] dark:text-[#d1d1d6] mt-0.5">
                {lastBackupAt
                  ? `បម្រុងទុកចុងក្រោយ៖ ${formatDateTimeKm(lastBackupAt, useKhmerNumerals)}`
                  : 'ទិន្នន័យទាំងអស់រក្សាទុកក្នុងកម្មវិធីរុករក — សូមទាញយក .json ទុករាល់សប្ដាហ៍ដើម្បីកុំឱ្យបាត់បង់។'}
              </p>
              {storagePersisted === false && (
                <div
                  data-testid="storage-persist-warning"
                  className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#6e6e73] dark:text-[#d1d1d6]"
                >
                  <span>
                    ការរក្សាទុកអចិន្ត្រៃយ៍មិនទាន់បានបើកទេ — ការដំឡើងកម្មវិធី (Chrome → Install KruDesk) ជួយរក្សាទិន្នន័យឱ្យមានសុវត្ថិភាព។
                  </span>
                  <button
                    type="button"
                    onClick={handleRequestPersist}
                    disabled={isRequestingPersist}
                    className="px-2 py-0.5 rounded-lg bg-black/[0.06] dark:bg-white/[0.1] hover:bg-black/[0.12] dark:hover:bg-white/[0.18] text-[#1d1d1f] dark:text-[#f5f5f7] font-semibold transition-colors disabled:opacity-50"
                  >
                    {isRequestingPersist ? 'កំពុងស្នើសុំ...' : 'ស្នើសុំរក្សាទុកអចិន្ត្រៃយ៍'}
                  </button>
                </div>
              )}
            </div>
          </div>

          <AppleButton
            variant={isBackupOverdue ? 'primary' : 'secondary'}
            size="sm"
            icon={<HardDriveDownload size={15} />}
            onClick={handleQuickBackup}
            disabled={isBackingUp}
            className="shrink-0"
          >
            {isBackingUp ? 'កំពុងបង្កើត...' : 'ទាញយក Backup ឥឡូវ'}
          </AppleButton>
        </div>
      )}

      {!hasClasses || !classes ? (
        <EmptyState
          icon={<GraduationCap size={28} />}
          title="មិនទាន់មានថ្នាក់រៀន"
          hint="ចាប់ផ្ដើមដោយបង្កើតថ្នាក់រៀនដំបូង និងនាំចូលបញ្ជីឈ្មោះសិស្សពី Excel។"
          actionLabel="បង្កើតថ្នាក់រៀន"
          onAction={requestOpenCreateClass}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-5 items-stretch">
          <AppleCard noPadding>
            <div className="px-5 py-4">
              <h2 className="text-lg font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
                ថ្នាក់រៀនរបស់អ្នក
              </h2>
              <p className="text-[13px] text-[#6e6e73] dark:text-[#b4b9c4]">
                {fmtNum(classes.length)} ថ្នាក់ • សិស្សសកម្ម {fmtNum(activeAllStudents.length)} នាក់ •
                ប្រុស {fmtNum(totalMale)} • ស្រី {fmtNum(totalFemale)}
              </p>
              <div className="mt-3 grid grid-cols-2 lg:grid-cols-3 gap-2.5">
                {classes.map((cls) => {
                  const activeSt = activeAllStudents.filter((s) => s.classId === cls.id);
                  const boys = activeSt.filter((s) => s.gender === 'ប្រុស').length;
                  const girls = activeSt.filter((s) => s.gender === 'ស្រី').length;
                  const isSelected = cls.id === currentClass?.id;

                  return (
                    <button
                      key={cls.id}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`ថ្នាក់ទី ${cls.name} សិស្ស ${fmtNum(activeSt.length)} នាក់`}
                      onClick={() => cls.id !== undefined && setSelectedClassId(cls.id)}
                      className={`min-h-[64px] px-3 py-1.5 rounded-2xl border-2 text-left transition-colors flex items-center gap-2.5 ${
                        isSelected
                          ? 'border-[#2f80d8] bg-[#e2f0ff]/90 dark:bg-[#2f80d8]/30'
                          : 'border-transparent bg-black/[0.035] dark:bg-white/[0.07] hover:bg-black/[0.07] dark:hover:bg-white/[0.12] [html[data-ui=glass]:not(.dark)_&]:bg-white/50 [html[data-ui=glass]:not(.dark)_&]:hover:bg-white/80'
                      }`}
                    >
                      <span
                        className="w-2.5 h-[34px] rounded-full shrink-0"
                        style={{ backgroundColor: cls.color }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] leading-snug font-bold text-[#1d1d1f] dark:text-[#f5f5f7] truncate">
                          {cls.name}
                        </span>
                        <span className="block text-[13px] text-[#6e6e73] dark:text-[#b4b9c4] truncate">
                          ប {fmtNum(boys)} / ស {fmtNum(girls)}
                          {showClassYear ? ` • ${fmtNum(cls.academicYear)}` : ''}
                        </span>
                      </span>
                      <span className="text-lg font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
                        {fmtNum(activeSt.length)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </AppleCard>

          <AppleCard noPadding>
            <div className="px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
                    អវត្តមានច្រើនជាងគេប្រចាំខែ
                  </h2>
                  <p className="text-[13px] text-[#6e6e73] dark:text-[#b4b9c4]">
                    {formatKhmerMonthYear(selectedMonth, useKhmerNumerals)}
                    {currentClass ? ` • ថ្នាក់ទី ${currentClass.name}` : ''}
                  </p>
                </div>
                <AppleButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setActiveView('attendance')}
                  className="!text-[#1f62ad] dark:!text-[#8cc0f7]"
                >
                  មើលទាំងអស់
                </AppleButton>
              </div>
              {topAbsentees.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#6e6e73] dark:text-[#b4b9c4]">
                  មិនទាន់មានកំណត់ត្រាអវត្តមានក្នុងខែនេះទេ។
                </div>
              ) : (
                <div className="mt-2">
                  {topAbsentees.map(({ student, summary }) => (
                    <div key={student.id} className="min-h-[48px] flex items-center gap-4">
                      <span className="w-8 shrink-0 text-center text-[28px] leading-none font-bold text-[#1d1d1f] dark:text-[#f5f5f7]">
                        {fmtNum(summary.total)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-sm font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] truncate">
                            {student.nameKm}
                          </span>
                          <span className="shrink-0 text-[13px] text-[#6e6e73] dark:text-[#b4b9c4]">
                            ច្ប {fmtNum(summary.excused)} • អច្ប {fmtNum(summary.unexcused)}
                          </span>
                        </div>
                        <div className="mt-1 h-2 rounded-full overflow-hidden flex bg-black/[0.1] dark:bg-white/[0.14]">
                          <span
                            className="bg-[#ff4f45]"
                            style={{ width: `${(summary.unexcused / topMax) * 100}%` }}
                          />
                          <span
                            className="bg-[#4a9cf8]"
                            style={{ width: `${(summary.excused / topMax) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </AppleCard>
        </div>
      )}
    </div>
  );
};
