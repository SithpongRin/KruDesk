import type { AbsenceCode, SchoolClass, Student } from '../../types/domain';
import { toArabicNumerals } from '../../utils/khmerNumerals';

/** null = present (មករៀន); otherwise one of the app's absence codes. */
export type AttendanceActionStatus = AbsenceCode | null;

export interface AttendanceIntent {
  classId: number;
  className: string;
  studentRef: number;
  studentName: string;
  date: string; // YYYY-MM-DD
  status: AttendanceActionStatus;
}

export interface AttendanceIntentInput {
  classes: SchoolClass[];
  students: Student[];
}

export interface AttendanceIntentOptions {
  selectedClassId: number | null;
  today: string; // YYYY-MM-DD
}

/** Short Khmer label for the confirm card and confirmation message. */
export function attendanceStatusLabel(status: AttendanceActionStatus): string {
  if (status === null) return 'មករៀន (វត្តមាន)';
  if (status === 'ច្ប') return 'ច្ប — ឈប់មានច្បាប់';
  if (status === 'អច្ប') return 'អច្ប — ឈប់អត់ច្បាប់';
  return 'ឈ — ឈឺ';
}

/**
 * Detects the attendance status the teacher asked for. Returns undefined when
 * the message is not an attendance-action request (e.g. a data question).
 */
function detectStatus(message: string): AttendanceActionStatus | undefined {
  if (message.includes('ឈឺ')) return 'ឈ';
  if (
    message.includes('អច្ប') ||
    message.includes('អត់ច្បាប់') ||
    message.includes('អវត្តមាន') ||
    message.includes('អត់មក')
  ) {
    return 'អច្ប';
  }
  // Excused leave (មានច្បាប់ / ច្ប) before a bare ឈប់, which defaults to unexcused.
  if (message.includes('ច្បាប់') || message.includes('ច្ប')) return 'ច្ប';
  if (message.includes('ឈប់')) return 'អច្ប';
  if (message.includes('មក') || message.includes('វត្តមាន')) return null;
  return undefined;
}

const QUESTION_MARKERS = ['តើ', 'ប៉ុន្មាន', 'ណា', 'អ្វី', 'ឬ', 'មែនទេ', 'អត់'] as const;

/**
 * True when the message is a question rather than an imperative action request
 * («កែវ ម៉ាលី ឈប់ប៉ុន្មានថ្ងៃ?»). Such messages should fall through to the
 * normal read-only chat instead of showing the confirm-write card.
 */
function looksLikeQuestion(message: string): boolean {
  const trimmed = message.trim();
  if (trimmed.endsWith('?') || trimmed.endsWith('？')) return true;
  return QUESTION_MARKERS.some((m) => message.includes(m));
}

function normalize(value: string): string {
  return toArabicNumerals(value).replace(/\s+/g, '').toLowerCase();
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${dt.getFullYear()}-${mm}-${dd}`;
}

function resolveDate(message: string, today: string): string {
  if (message.includes('ម្សិលមិញ')) return shiftDateKey(today, -1);
  if (message.includes('ថ្ងៃនេះ')) return today;
  const explicit = message.match(/(20\d{2})[-/](\d{1,2})[-/](\d{1,2})/);
  if (explicit) {
    return `${explicit[1]}-${explicit[2].padStart(2, '0')}-${explicit[3].padStart(2, '0')}`;
  }
  return today;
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
  // Accept only when one name is clearly the fuller form of the other.
  if (longest.length > second.length && longest.includes(second)) return sorted[0];
  return null;
}

/**
 * Parses a Khmer attendance-action request («ឲ្យ កែវ ម៉ាលី ឈប់ថ្ងៃនេះ») into a
 * concrete intent using the teacher's local data, without calling the AI.
 * Returns null when the message is not an action request or can't be resolved
 * unambiguously, so it falls through to the normal chat.
 */
export function parseAttendanceIntent(
  message: string,
  input: AttendanceIntentInput,
  options: AttendanceIntentOptions
): AttendanceIntent | null {
  // Questions are answered read-only by the chat, never treated as a write.
  if (looksLikeQuestion(message)) return null;

  const status = detectStatus(message);
  if (status === undefined) return null;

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

  return {
    classId: cls.id,
    className: cls.name,
    studentRef: student.id,
    studentName: student.nameKm,
    date: resolveDate(message, options.today),
    status,
  };
}
