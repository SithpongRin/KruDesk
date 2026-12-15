import type {
  Attendance,
  AttendanceSession,
  SchoolClass,
  Student,
} from '../../types/domain';
import { khmerMonthName } from './khmerMonth';

export interface AttendanceContextInput {
  classes: SchoolClass[];
  students: Student[];
  attendance: Attendance[];
  attendanceSessions: AttendanceSession[];
}

export interface AttendanceContextOptions {
  selectedClassId: number | null;
  selectedMonth: string; // YYYY-MM
}

interface StudentCounts {
  total: number;
  unexcused: number;
  excused: number;
  sick: number;
}

const MAX_CLASSES = 20;
const MAX_STUDENTS_PER_CLASS = 100;
const MAX_MONTHS = 12;

const EMPTY_COUNTS: StudentCounts = { total: 0, unexcused: 0, excused: 0, sick: 0 };

/**
 * Builds a compact, read-only summary of the teacher's local attendance data so
 * the AI can answer questions like «អ្នកណាឈប់ច្រើនជាងគេ?» factually. Returns an
 * empty string when there is no class data at all.
 */
export function buildAttendanceContext(
  input: AttendanceContextInput,
  options: AttendanceContextOptions
): string {
  const { classes, students, attendance, attendanceSessions } = input;
  if (classes.length === 0) return '';

  const activeByClass = new Map<number, Student[]>();
  for (const s of students) {
    if (s.status !== 'active') continue;
    const list = activeByClass.get(s.classId) ?? [];
    list.push(s);
    activeByClass.set(s.classId, list);
  }

  const counts = new Map<string, StudentCounts>();
  const monthsByClass = new Map<number, Set<string>>();
  const sessionDays = new Map<string, number>();

  for (const a of attendance) {
    const month = a.date.slice(0, 7);
    const key = `${a.classId}|${month}|${a.studentRef}`;
    const c = counts.get(key) ?? { ...EMPTY_COUNTS };
    c.total += 1;
    if (a.status === 'អច្ប') c.unexcused += 1;
    else if (a.status === 'ច្ប') c.excused += 1;
    else if (a.status === 'ឈ') c.sick += 1;
    counts.set(key, c);
    const months = monthsByClass.get(a.classId) ?? new Set<string>();
    months.add(month);
    monthsByClass.set(a.classId, months);
  }

  for (const sess of attendanceSessions) {
    const month = sess.date.slice(0, 7);
    const key = `${sess.classId}|${month}`;
    sessionDays.set(key, (sessionDays.get(key) ?? 0) + 1);
    const months = monthsByClass.get(sess.classId) ?? new Set<string>();
    months.add(month);
    monthsByClass.set(sess.classId, months);
  }

  const sortedClasses = [...classes].sort(
    (a, b) => a.gradeLevel - b.gradeLevel || a.name.localeCompare(b.name)
  );
  const selectedClass = sortedClasses.find((c) => c.id === options.selectedClassId);

  const lines: string[] = [
    'ទិន្នន័យវត្តមានក្នុងឧបករណ៍ (អានតែប៉ុណ្ណោះ កុំកែប្រែ កុំប្រឌិតលេខ)៖',
    `លំនាំដើម៖ ថ្នាក់ដែលជ្រើសរើស = ${
      selectedClass ? `ថ្នាក់ទី ${selectedClass.name}` : 'មិនបានជ្រើសរើស'
    }; ខែ = ${khmerMonthName(options.selectedMonth)} (${options.selectedMonth})`,
    'កូដវត្តមាន៖ អច្ប=អវត្តមានអត់ច្បាប់, ច្ប=អវត្តមានមានច្បាប់, ឈ=ឈឺ។',
    '',
  ];

  const classCount = Math.min(sortedClasses.length, MAX_CLASSES);
  for (let i = 0; i < classCount; i++) {
    const cls = sortedClasses[i];
    const classId = cls.id ?? -1;
    const roster = (activeByClass.get(classId) ?? []).sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.nameKm.localeCompare(b.nameKm)
    );
    const months = [...(monthsByClass.get(classId) ?? new Set<string>())].sort();
    const monthsToShow = months.slice(-MAX_MONTHS);

    lines.push(
      `ថ្នាក់ទី ${cls.name} (កម្រិត ${cls.gradeLevel}, ឆ្នាំ ${cls.academicYear}) — សិស្សសកម្ម ${roster.length} នាក់`
    );

    if (monthsToShow.length === 0) {
      lines.push('  មិនទាន់មានទិន្នន័យវត្តមាន');
      lines.push('');
      continue;
    }

    const shown = roster.slice(0, MAX_STUDENTS_PER_CLASS);
    for (const month of monthsToShow) {
      const days = sessionDays.get(`${classId}|${month}`) ?? 0;
      lines.push(
        `  ខែ ${khmerMonthName(month)} (${month})${days > 0 ? ` (ថ្ងៃបានកត់វត្តមាន ${days})` : ''}:`
      );
      for (const st of shown) {
        const c = counts.get(`${classId}|${month}|${st.id ?? -1}`) ?? EMPTY_COUNTS;
        const detail =
          c.total === 0
            ? 'ឈប់ 0'
            : `ឈប់ ${c.total} ដង (អច្ប ${c.unexcused}, ច្ប ${c.excused}, ឈ ${c.sick})`;
        lines.push(`    - ${st.nameKm} (${st.studentId}) — ${detail}`);
      }
      if (shown.length < roster.length) {
        lines.push(`    (បានបង្ហាញតែ ${shown.length}/${roster.length} សិស្ស)`);
      }
    }
    lines.push('');
  }

  if (classes.length > MAX_CLASSES) {
    lines.push(`(បានបង្ហាញតែ ${MAX_CLASSES} ថ្នាក់ដំបូងប៉ុណ្ណោះ)`);
  }

  return lines.join('\n');
}
