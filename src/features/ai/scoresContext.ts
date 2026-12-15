import type {
  MonthlyScore,
  SchoolClass,
  SemesterExam,
  Student,
  Subject,
} from '../../types/domain';
import { isSubjectActive, sortSubjects } from '../../lib/grading';
import { khmerMonthName } from './khmerMonth';
import { rosterHeader, rosterListLines, splitRoster } from './rosterContext';

export interface ScoresContextInput {
  classes: SchoolClass[];
  students: Student[];
  monthlyScores: MonthlyScore[];
  semesterExams: SemesterExam[];
}

export interface ScoresContextOptions {
  selectedClassId: number | null;
  selectedMonth: string; // YYYY-MM
}

const MAX_CLASSES = 20;
const MAX_STUDENTS_PER_CLASS = 100;
const MAX_MONTHS = 12;

function hasAnyScore(scores: Record<string, number | null> | undefined): boolean {
  return (
    !!scores &&
    Object.values(scores).some((v) => typeof v === 'number' && Number.isFinite(v))
  );
}

function formatStudentScores(
  st: Student,
  scores: Record<string, number | null> | undefined,
  subjects: Subject[]
): string {
  const parts: string[] = [];
  for (const sub of subjects) {
    const v = scores?.[sub.id];
    if (typeof v === 'number' && Number.isFinite(v)) {
      parts.push(`${sub.name}=${v}/${sub.maxScore}`);
    }
  }
  return `    - ${st.nameKm} (${st.studentId}): ${parts.join(', ')}`;
}

/**
 * Builds a compact, read-only summary of the teacher's local score data so the
 * AI can answer questions like «អ្នកណាធ្លាក់គណិត?» or «អ្នកណាពិន្ទុគណិតទាបជាងគេ?»
 * factually. Returns an empty string when there is no class data at all.
 */
export function buildScoresContext(
  input: ScoresContextInput,
  options: ScoresContextOptions
): string {
  const { classes, students, monthlyScores, semesterExams } = input;
  if (classes.length === 0) return '';

  const monthlyByKey = new Map<string, MonthlyScore>();
  const monthsByClass = new Map<number, Set<string>>();
  for (const rec of monthlyScores) {
    monthlyByKey.set(`${rec.classId}|${rec.studentRef}|${rec.month}`, rec);
    const months = monthsByClass.get(rec.classId) ?? new Set<string>();
    months.add(rec.month);
    monthsByClass.set(rec.classId, months);
  }

  const examByKey = new Map<string, SemesterExam>();
  const semestersByClass = new Map<number, Set<number>>();
  for (const ex of semesterExams) {
    examByKey.set(`${ex.classId}|${ex.studentRef}|${ex.semester}`, ex);
    const sems = semestersByClass.get(ex.classId) ?? new Set<number>();
    sems.add(ex.semester);
    semestersByClass.set(ex.classId, sems);
  }

  const sortedClasses = [...classes].sort(
    (a, b) => a.gradeLevel - b.gradeLevel || a.name.localeCompare(b.name)
  );
  const selectedClass = sortedClasses.find((c) => c.id === options.selectedClassId);

  const lines: string[] = [
    'ទិន្នន័យពិន្ទុក្នុងឧបករណ៍ (អានតែប៉ុណ្ណោះ កុំកែប្រែ កុំប្រឌិតលេខ)៖',
    `លំនាំដើម៖ ថ្នាក់ដែលជ្រើសរើស = ${
      selectedClass ? `ថ្នាក់ទី ${selectedClass.name}` : 'មិនបានជ្រើសរើស'
    }; ខែ = ${khmerMonthName(options.selectedMonth)} (${options.selectedMonth})`,
    'ចំណាំ៖ សិស្សជាប់មុខវិជ្ជាមួយ បើពិន្ទុ >= ពាក់កណ្ដាលនៃពិន្ទុពេញរបស់មុខវិជ្ជានោះ។',
    'ចំណាំ៖ «បញ្ជីសិស្សក្នុងថ្នាក់» គឺជាឈ្មោះទាំងអស់ក្នុងថ្នាក់ (រួមទាំងអ្នកបោះបង់/ផ្ទេរ)។ ផ្នែកពិន្ទុ រាយតែសិស្សដែលមានពិន្ទុប៉ុណ្ណោះ — កុំច្រឡំចំនួនទាំងពីរនេះ។',
    '',
  ];

  const classCount = Math.min(sortedClasses.length, MAX_CLASSES);
  for (let i = 0; i < classCount; i++) {
    const cls = sortedClasses[i];
    const classId = cls.id ?? -1;
    const subjects = sortSubjects(cls.subjects).filter(isSubjectActive);
    const roster = splitRoster(students, classId);

    lines.push(
      `ថ្នាក់ទី ${cls.name} (កម្រិត ${cls.gradeLevel}, ឆ្នាំ ${cls.academicYear}) — ${rosterHeader(roster)}`
    );
    lines.push(
      `  បញ្ជីសិស្សក្នុងថ្នាក់ (${roster.active.length + roster.dropped.length + roster.transferred.length} នាក់)៖`
    );
    lines.push(...rosterListLines(roster, MAX_STUDENTS_PER_CLASS));

    if (subjects.length > 0) {
      lines.push(
        `  មុខវិជ្ជា៖ ${subjects.map((s) => `${s.name} (ពេញ ${s.maxScore})`).join(', ')}`
      );
    }

    const shown = roster.active.slice(0, MAX_STUDENTS_PER_CLASS);

    const months = [...(monthsByClass.get(classId) ?? new Set<string>())].sort();
    const monthsToShow = months.slice(-MAX_MONTHS);
    for (const month of monthsToShow) {
      const monthLines: string[] = [];
      for (const st of shown) {
        const rec = monthlyByKey.get(`${classId}|${st.id ?? -1}|${month}`);
        if (hasAnyScore(rec?.scores)) {
          monthLines.push(formatStudentScores(st, rec!.scores, subjects));
        }
      }
      lines.push(`  ពិន្ទុប្រចាំខែ ${khmerMonthName(month)} (${month}) (មានតែសិស្សដែលមានពិន្ទុប៉ុណ្ណោះ):`);
      if (monthLines.length === 0) {
        lines.push('    គ្មានពិន្ទុក្នុងខែនេះ');
      } else {
        lines.push(...monthLines);
      }
      if (shown.length < roster.active.length) {
        lines.push(`    (បានបង្ហាញតែ ${shown.length}/${roster.active.length} សិស្សសកម្ម)`);
      }
    }

    const sems = [...(semestersByClass.get(classId) ?? new Set<number>())].sort((a, b) => a - b);
    for (const sem of sems) {
      const examLines: string[] = [];
      for (const st of shown) {
        const ex = examByKey.get(`${classId}|${st.id ?? -1}|${sem}`);
        if (hasAnyScore(ex?.scores)) {
          examLines.push(formatStudentScores(st, ex!.scores, subjects));
        }
      }
      lines.push(`  ពិន្ទុប្រឡងឆមាសទី ${sem} (មានតែសិស្សដែលមានពិន្ទុប៉ុណ្ណោះ):`);
      if (examLines.length === 0) {
        lines.push('    គ្មានពិន្ទុប្រឡង');
      } else {
        lines.push(...examLines);
      }
    }

    if (monthsToShow.length === 0 && sems.length === 0) {
      lines.push('  មិនទាន់មានទិន្នន័យពិន្ទុ');
    }
    lines.push('');
  }

  if (classes.length > MAX_CLASSES) {
    lines.push(`(បានបង្ហាញតែ ${MAX_CLASSES} ថ្នាក់ដំបូងប៉ុណ្ណោះ)`);
  }

  return lines.join('\n');
}
