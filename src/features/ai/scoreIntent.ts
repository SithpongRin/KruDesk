import type { SchoolClass, Student, Subject } from '../../types/domain';
import { toArabicNumerals } from '../../utils/khmerNumerals';
import { khmerMonthName } from './khmerMonth';

export type ScoreTarget = 'monthly' | 'exam';

export interface ScoreIntent {
  classId: number;
  className: string;
  studentRef: number;
  studentName: string;
  subjectId: string;
  subjectName: string;
  value: number;
  target: ScoreTarget;
  /** Present when target is 'monthly' (YYYY-MM). */
  month?: string;
  /** Present when target is 'exam'. */
  semester?: 1 | 2;
}

export interface ScoreIntentInput {
  classes: SchoolClass[];
  students: Student[];
}

export interface ScoreIntentOptions {
  selectedClassId: number | null;
  selectedMonth: string; // YYYY-MM
}

/** Khmer label for the confirm card, e.g. «ពិន្ទុប្រចាំខែ វិច្ឆិកា 2026». */
export function scoreTargetLabel(intent: ScoreIntent): string {
  return intent.target === 'exam'
    ? `ពិន្ទុប្រឡងឆមាសទី ${intent.semester ?? 1}`
    : `ពិន្ទុប្រចាំខែ ${intent.month ? khmerMonthName(intent.month) : ''}`;
}

function normalize(value: string): string {
  return toArabicNumerals(value).replace(/\s+/g, '').toLowerCase();
}

function findClassByName(message: string, classes: SchoolClass[]): SchoolClass | null {
  const msg = normalize(message);
  for (const c of classes) {
    const name = normalize(c.name);
    if (name.length >= 2 && msg.includes(name)) return c;
  }
  return null;
}

function findStudent(message: string, students: Student[]): Student | null {
  const msg = normalize(message);

  const bySid = students.filter((s) => {
    const sid = normalize(s.studentId);
    return sid.length >= 2 && msg.includes(sid);
  });
  if (bySid.length === 1) return bySid[0];
  if (bySid.length > 1) return null;

  const byName = students.filter((s) => {
    const nm = normalize(s.nameKm);
    const en = normalize(s.nameEn ?? '');
    return (nm.length >= 2 && msg.includes(nm)) || (en.length >= 2 && msg.includes(en));
  });
  if (byName.length === 0) return null;
  if (byName.length === 1) return byName[0];

  const sorted = [...byName].sort(
    (a, b) => normalize(b.nameKm).length - normalize(a.nameKm).length
  );
  const longest = normalize(sorted[0].nameKm);
  const second = normalize(sorted[1].nameKm);
  if (longest.length > second.length && longest.includes(second)) return sorted[0];
  return null;
}

function findSubject(message: string, subjects: Subject[]): Subject | null {
  const msg = normalize(message);
  const full = subjects.filter((s) => {
    const sn = normalize(s.name);
    return sn.length >= 2 && msg.includes(sn);
  });
  if (full.length === 1) return full[0];
  if (full.length > 1) return null;

  const tokens = toArabicNumerals(message)
    .split(/[\s.,;:?«»"'()]+/)
    .filter(Boolean);
  const prefix = subjects.filter((s) => {
    const sn = normalize(s.name);
    return tokens.some((t) => {
      const tn = normalize(t);
      return tn.length >= 2 && sn.startsWith(tn);
    });
  });
  if (prefix.length === 1) return prefix[0];
  return null;
}

const QUESTION_MARKERS = ['តើ', 'ប៉ុន្មាន', 'ណា', 'អ្វី', 'ឬ', 'មែនទេ', 'អត់'] as const;

/** True when the message is a question rather than an imperative score-edit request. */
function looksLikeQuestion(message: string): boolean {
  const trimmed = message.trim();
  if (trimmed.endsWith('?') || trimmed.endsWith('？')) return true;
  return QUESTION_MARKERS.some((m) => message.includes(m));
}

function extractValue(message: string): number | null {
  const normalized = toArabicNumerals(message);
  const afterVerb = normalized.match(/(?:បាន|ដាក់|កែ|set|=)\s*(\d+(?:\.\d+)?)/i);
  if (afterVerb) return Number(afterVerb[1]);
  const nums = normalized.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  return Number(nums[nums.length - 1]);
}

function resolveTarget(
  message: string,
  selectedMonth: string
): { target: ScoreTarget; month?: string; semester?: 1 | 2 } {
  const isExam =
    message.includes('ប្រឡង') || message.includes('ឆមាស') || /semester|exam/i.test(message);
  if (isExam) {
    const m = toArabicNumerals(message).match(/ឆមាស(?:\s*ទី)?\s*([12])/);
    return { target: 'exam', semester: (m ? (Number(m[1]) as 1 | 2) : 1) };
  }
  const mm = message.match(/(20\d{2})[-/](\d{1,2})/);
  const month = mm ? `${mm[1]}-${mm[2].padStart(2, '0')}` : selectedMonth;
  return { target: 'monthly', month };
}

/**
 * Parses a Khmer score-edit request («ឲ្យ កែវ ម៉ាលី បាន ៨៥ គណិតវិទ្យា») into a
 * concrete intent using the teacher's local data, without calling the AI.
 * Returns null when it is not an action request or can't be resolved
 * unambiguously, so it falls through to the normal chat.
 */
export function parseScoreIntent(
  message: string,
  input: ScoreIntentInput,
  options: ScoreIntentOptions
): ScoreIntent | null {
  // Questions are answered read-only by the chat, never treated as a write.
  if (looksLikeQuestion(message)) return null;

  const value = extractValue(message);
  if (value === null) return null;

  const namedClass = findClassByName(message, input.classes);
  let cls: SchoolClass | null;
  let student: Student | null;

  if (namedClass) {
    cls = namedClass;
    student = findStudent(
      message,
      input.students.filter((s) => s.classId === namedClass.id)
    );
  } else {
    student = findStudent(message, input.students);
    cls = student ? (input.classes.find((c) => c.id === student!.classId) ?? null) : null;
    if (!cls) {
      cls = input.classes.find((c) => c.id === options.selectedClassId) ?? null;
    }
  }

  if (!cls || cls.id == null || !student || student.id == null) return null;

  const subject = findSubject(message, cls.subjects);
  if (!subject) return null;

  const target = resolveTarget(message, options.selectedMonth);
  return {
    classId: cls.id,
    className: cls.name,
    studentRef: student.id,
    studentName: student.nameKm,
    subjectId: subject.id,
    subjectName: subject.name,
    value,
    target: target.target,
    month: target.month,
    semester: target.semester,
  };
}
