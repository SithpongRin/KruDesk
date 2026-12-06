import { useEffect, useMemo } from 'react';
import Dexie from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { buildTakenDatesSet } from '../../lib/attendance';
import { resolveAcademicMonthKey } from '../../lib/khmerDate';
import { compareKhmerNames } from '../../lib/khmerSort';
import {
  computeMonthlyResults,
  computeSemesterResults,
  orderReportRows,
  type MonthlyResultsSummary,
  type ReportOrderMode,
  type SemesterResultRow,
} from '../../lib/monthlyResults';
import type { StudentReportEntry } from '../../print/StudentReportSheet';
import {
  resolveScoreConfig,
  type AbsenceCode,
  type SchoolClass,
  type ScoreConfig,
} from '../../types/domain';

export type ReportCardPeriodMode = 'monthly' | 'sem1' | 'sem2';

const ACADEMIC_MONTH_ORDER = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** Ordered YYYY-MM keys for the 12 months of a Cambodian school academic year. */
export function buildAcademicMonthOptions(academicYear?: string): string[] {
  const yearStr = academicYear || '2026-2027';
  return ACADEMIC_MONTH_ORDER.map((m) => resolveAcademicMonthKey(yearStr, m));
}

/** Filters to ranked students and orders them by rank or class roster order. */
export function buildMonthlyReportEntries(
  summary: MonthlyResultsSummary,
  scoresByStudent: Map<number, Record<string, number | null>>,
  orderMode: ReportOrderMode
): StudentReportEntry[] {
  const rows = orderReportRows(summary.rows, orderMode);
  return rows.map((row) => ({
    row,
    scores:
      (row.student.id !== undefined && scoresByStudent.get(row.student.id)) || {},
  }));
}

/** Filters semester rows to ranked students and orders them by rank or class roster order. */
export function orderSemesterReportRows(
  rows: SemesterResultRow[],
  orderMode: ReportOrderMode
): SemesterResultRow[] {
  const rankedRows = rows.filter((r) => r.rank !== null);
  if (orderMode === 'rank') return rankedRows;
  return [...rankedRows].sort(
    (a, b) =>
      a.student.order - b.student.order ||
      compareKhmerNames(a.student.nameKm, b.student.nameKm)
  );
}

/** Shared live scoreConfig setting. */
export function useScoreConfig(): ScoreConfig {
  const scoreCfgRow = useLiveQuery(() => db.settings.get('scoreConfig'), []);
  return useMemo(
    () => resolveScoreConfig(scoreCfgRow?.value as Partial<ScoreConfig> | undefined),
    [scoreCfgRow]
  );
}

/** Shared live query + computed summary for monthly student report cards. */
export function useMonthlyReportData(
  currentClass: SchoolClass | undefined,
  selectedMonth: string,
  scoreConfig: ScoreConfig
) {
  const monthData = useLiveQuery(async () => {
    if (!currentClass?.id) return null;
    const classId = currentClass.id;
    const [students, scoreRows, attRows, attSessions] = await Promise.all([
      db.students.where('classId').equals(classId).toArray(),
      db.monthlyScores.where('[classId+month]').equals([classId, selectedMonth]).toArray(),
      db.attendance
        .where('[classId+date]')
        .between([classId, `${selectedMonth}-01`], [classId, `${selectedMonth}-31`], true, true)
        .toArray(),
      db.attendanceSessions
        .where('[classId+date]')
        .between([classId, `${selectedMonth}-01`], [classId, `${selectedMonth}-31`], true, true)
        .toArray(),
    ]);

    const scoresByStudent = new Map<number, Record<string, number | null>>();
    const notesByStudent = new Map<number, string>();
    for (const r of scoreRows) {
      scoresByStudent.set(r.studentRef, r.scores);
      if (r.note) notesByStudent.set(r.studentRef, r.note);
    }

    const attendanceLookup = new Map<string, AbsenceCode>();
    for (const a of attRows) {
      attendanceLookup.set(`${a.studentRef}|${a.date}`, a.status);
    }

    return {
      students,
      scoresByStudent,
      notesByStudent,
      attendanceLookup,
      takenDates: buildTakenDatesSet(attSessions),
    };
  }, [currentClass?.id, selectedMonth]);

  const summary = useMemo(() => {
    if (!currentClass || !monthData) return null;
    return computeMonthlyResults({
      students: monthData.students,
      subjects: currentClass.subjects,
      month: selectedMonth,
      scoresByStudent: monthData.scoresByStudent,
      notesByStudent: monthData.notesByStudent,
      attendanceLookup: monthData.attendanceLookup,
      takenDates: monthData.takenDates,
      scoreConfig,
    });
  }, [currentClass, monthData, selectedMonth, scoreConfig]);

  return { monthData, summary };
}

/** Shared live query + computed summary for semester (and annual) results. */
export function useSemesterReportData(
  currentClass: SchoolClass | undefined,
  semester: 1 | 2 | null,
  enabled: boolean,
  scoreConfig: ScoreConfig
) {
  const semesterData = useLiveQuery(async () => {
    if (!currentClass?.id || !enabled) return null;
    const classId = currentClass.id;
    const [students, monthlyRecords, semesterExams, attendanceRows, attendanceSessions] =
      await Promise.all([
        db.students.where('classId').equals(classId).toArray(),
        db.monthlyScores
          .where('[classId+month]')
          .between([classId, Dexie.minKey], [classId, Dexie.maxKey])
          .toArray(),
        db.semesterExams
          .where('[classId+semester]')
          .between([classId, Dexie.minKey], [classId, Dexie.maxKey])
          .toArray(),
        db.attendance.where('classId').equals(classId).toArray(),
        db.attendanceSessions.where('classId').equals(classId).toArray(),
      ]);
    return { students, monthlyRecords, semesterExams, attendanceRows, attendanceSessions };
  }, [currentClass?.id, enabled]);

  const semesterSummary = useMemo(() => {
    if (!currentClass || !semesterData || semester === null) return null;
    return computeSemesterResults({
      students: semesterData.students,
      subjects: currentClass.subjects,
      academicYear: currentClass.academicYear,
      semester,
      monthlyRecords: semesterData.monthlyRecords,
      semesterExams: semesterData.semesterExams,
      attendanceRows: semesterData.attendanceRows,
      attendanceSessions: semesterData.attendanceSessions,
      scoreConfig,
    });
  }, [currentClass, semesterData, semester, scoreConfig]);

  return { semesterData, semesterSummary };
}

/** Snap selectedMonth to the latest month that has scores if current month is outside class year. */
export function useSyncMonthToAcademicYear(
  classId: number | undefined,
  academicMonthOptions: string[],
  selectedMonth: string,
  setSelectedMonth: (month: string) => void
) {
  useEffect(() => {
    if (!classId) return;
    if (academicMonthOptions.includes(selectedMonth)) return;
    let cancelled = false;
    db.monthlyScores
      .where('[classId+month]')
      .between([classId, Dexie.minKey], [classId, Dexie.maxKey])
      .toArray()
      .then((rows) => {
        if (cancelled || rows.length === 0) return;
        const latest = rows
          .map((r) => r.month)
          .sort()
          .pop();
        if (latest) setSelectedMonth(latest);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [classId, academicMonthOptions, selectedMonth, setSelectedMonth]);
}
