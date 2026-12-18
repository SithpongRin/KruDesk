import type { SchoolClass, Student, Subject } from '../../types/domain';
import { toArabicNumerals } from '../../utils/khmerNumerals';
import type { AttendanceActionStatus, AttendanceIntent } from './attendanceIntent';
import type { ScoreIntent } from './scoreIntent';

/**
 * Structured edit proposals from the AI provider. The provider writes a fenced
 * block named `kru-actions` containing a JSON array; the app resolves each
 * item against the teacher's local data and ALWAYS shows a confirm card
 * before anything is written. Nothing here touches the database.
 */

/** Instructions appended to the data system text so the provider knows the protocol. */
export const ACTION_PROTOCOL_TEXT =
  'EDITS: You may propose attendance or score changes, but you can NEVER save them yourself: ' +
  'the teacher always sees a Khmer confirm card (យល់ព្រម / បោះបង់) and only then are they saved. ' +
  'Do not say you cannot edit data. When the teacher asks to change attendance or scores ' +
  '(one or many students, or a follow-up like "I did not see the change"), reply with one short ' +
  'Khmer sentence and add ONE fenced block exactly like this (JSON array, no comments):\n' +
  '```kru-actions\n' +
  '[{"type":"attendance","class":"<class name>","student":"<student Khmer name or id>","date":"YYYY-MM-DD","status":"present|unexcused|excused|sick"},\n' +
  ' {"type":"score","class":"<class name>","student":"<student Khmer name or id>","subject":"<subject name>","value":85,"target":"monthly","month":"YYYY-MM"},\n' +
  ' {"type":"score","class":"<class name>","student":"<student>","subject":"<subject>","value":85,"target":"exam","semester":1}]\n' +
  '```\n' +
  'status: present=មករៀន, unexcused=អច្ប, excused=ច្ប, sick=ឈ. Use only classes, students and ' +
  'subjects that exist in the data below, with the exact names. Omit the block when the ' +
  'teacher is only asking a question.';

export type ProposedAction =
  | { kind: 'attendance'; intent: AttendanceIntent }
  | { kind: 'score'; intent: ScoreIntent };

export interface ParsedAiReply {
  /** The reply without the machine-readable block. */
  text: string;
  /** Raw proposals found in the block (unvalidated). */
  raw: unknown[];
}

const BLOCK_RE = /```kru-actions\s*([\s\S]*?)```/i;

/** Splits a provider reply into its visible text and the raw proposal list. */
export function extractActionBlock(reply: string): ParsedAiReply {
  const match = reply.match(BLOCK_RE);
  if (!match) return { text: reply, raw: [] };
  const text = reply.replace(BLOCK_RE, '').trim();
  try {
    const parsed: unknown = JSON.parse(match[1]);
    return { text, raw: Array.isArray(parsed) ? parsed : [] };
  } catch {
    return { text, raw: [] };
  }
}

export interface ActionData {
  classes: SchoolClass[];
  students: Student[];
}

export interface ActionOptions {
  selectedClassId: number | null;
  selectedMonth: string; // YYYY-MM
  today: string; // YYYY-MM-DD
}

export interface ResolvedActions {
  actions: ProposedAction[];
  /** How many proposals could not be matched safely and were dropped. */
  skipped: number;
}

/** Hard cap so a runaway reply cannot queue hundreds of writes. */
export const MAX_ACTIONS = 40;

function norm(value: unknown): string {
  return typeof value === 'string'
    ? toArabicNumerals(value).replace(/\s+/g, '').toLowerCase()
    : '';
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

const STATUS_MAP: Record<string, AttendanceActionStatus> = {
  present: null,
  unexcused: 'អច្ប',
  excused: 'ច្ប',
  sick: 'ឈ',
  អច្ប: 'អច្ប',
  ច្ប: 'ច្ប',
  ឈ: 'ឈ',
};

function validDate(value: string): boolean {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return (
    d.getFullYear() === Number(m[1]) &&
    d.getMonth() === Number(m[2]) - 1 &&
    d.getDate() === Number(m[3])
  );
}

function findClass(name: string, data: ActionData, selectedClassId: number | null) {
  const n = norm(name);
  if (n) {
    const hit = data.classes.filter((c) => norm(c.name) === n);
    return hit.length === 1 ? hit[0] : null;
  }
  return data.classes.find((c) => c.id === selectedClassId) ?? null;
}

function findStudentIn(name: string, students: Student[]): Student | null {
  const n = norm(name);
  if (!n) return null;
  const hit = students.filter(
    (s) => norm(s.nameKm) === n || norm(s.nameEn) === n || (s.studentId && norm(s.studentId) === n)
  );
  return hit.length === 1 ? hit[0] : null;
}

function findSubjectIn(name: string, subjects: Subject[]): Subject | null {
  const n = norm(name);
  if (!n) return null;
  const hit = subjects.filter((s) => norm(s.name) === n);
  return hit.length === 1 ? hit[0] : null;
}

/**
 * Validates each raw proposal against local data. Anything ambiguous, unknown
 * or out of range is skipped (never guessed), so the teacher only ever sees
 * concrete, correct cards.
 */
export function resolveActions(
  raw: unknown[],
  data: ActionData,
  options: ActionOptions
): ResolvedActions {
  const actions: ProposedAction[] = [];
  let skipped = 0;

  for (const item of raw.slice(0, MAX_ACTIONS)) {
    const a = (item ?? {}) as Record<string, unknown>;
    const cls = findClass(str(a.class), data, options.selectedClassId);
    const student =
      cls && cls.id != null
        ? findStudentIn(
            str(a.student),
            data.students.filter((s) => s.classId === cls.id)
          )
        : null;
    if (!cls || cls.id == null || !student || student.id == null) {
      skipped++;
      continue;
    }

    if (a.type === 'attendance') {
      const statusKey = str(a.status);
      const date = str(a.date) || options.today;
      if (!(statusKey in STATUS_MAP) || !validDate(date)) {
        skipped++;
        continue;
      }
      actions.push({
        kind: 'attendance',
        intent: {
          classId: cls.id,
          className: cls.name,
          studentRef: student.id,
          studentName: student.nameKm,
          date,
          status: STATUS_MAP[statusKey],
        },
      });
      continue;
    }

    if (a.type === 'score') {
      const subject = findSubjectIn(str(a.subject), cls.subjects);
      const value = typeof a.value === 'number' ? a.value : Number.NaN;
      if (!subject || !Number.isFinite(value) || value < 0 || value > subject.maxScore) {
        skipped++;
        continue;
      }
      const base = {
        classId: cls.id,
        className: cls.name,
        studentRef: student.id,
        studentName: student.nameKm,
        subjectId: subject.id,
        subjectName: subject.name,
        value,
      };
      if (a.target === 'exam') {
        const semester = a.semester === 2 ? 2 : a.semester === 1 || a.semester == null ? 1 : null;
        if (semester == null) {
          skipped++;
          continue;
        }
        actions.push({ kind: 'score', intent: { ...base, target: 'exam', semester } });
      } else {
        const month = str(a.month) || options.selectedMonth;
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
          skipped++;
          continue;
        }
        actions.push({ kind: 'score', intent: { ...base, target: 'monthly', month } });
      }
      continue;
    }

    skipped++;
  }

  skipped += Math.max(0, raw.length - MAX_ACTIONS);
  return { actions, skipped };
}
