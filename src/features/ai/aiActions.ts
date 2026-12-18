import type { SchoolClass, Student, Subject } from '../../types/domain';
import { classKey, normalizeText } from './intentText';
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
  'EDITS: You may propose attendance, score or holiday/rest-day changes (a holiday is recorded when the teacher says a date is a holiday or rest day), but you can NEVER save them yourself: ' +
  'the teacher always sees a Khmer confirm card (យល់ព្រម / បោះបង់) and only then are they saved. ' +
  'Do not say you cannot edit data. When the teacher asks to change attendance or scores ' +
  '(one or many students, or a follow-up like "I did not see the change"), reply with one short ' +
  'Khmer sentence and add ONE fenced block exactly like this (JSON array, no comments):\n' +
  '```kru-actions\n' +
  '[{"type":"attendance","class":"<class name>","student":"<student Khmer name or id>","date":"YYYY-MM-DD","status":"present|unexcused|excused|sick"},\n' +
  ' {"type":"score","class":"<class name>","student":"<student Khmer name or id>","subject":"<subject name>","value":85,"target":"monthly","month":"YYYY-MM"},\n' +
  ' {"type":"score","class":"<class name>","student":"<student>","subject":"<subject>","value":85,"target":"exam","semester":1},\n' +
  ' {"type":"holiday","date":"YYYY-MM-DD","label":"<short Khmer name, e.g. ថ្ងៃឈប់សម្រាក>"}]\n' +
  '```\n' +
  'For the WHOLE class on one date use student "*" (one item, e.g. all absent): ' +
  '{"type":"attendance","class":"<class name>","student":"*","date":"YYYY-MM-DD","status":"unexcused"}. ' +
  'status: present=មករៀន, unexcused=អច្ប, excused=ច្ប, sick=ឈ. Use only classes, students and ' +
  'subjects that exist in the data below, with the exact names. Omit the block when the ' +
  'teacher is only asking a question.';

export type ProposedAction =
  | { kind: 'attendance'; intent: AttendanceIntent }
  | { kind: 'score'; intent: ScoreIntent }
  | { kind: 'holiday'; date: string; label: string };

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

/** A tap-to-choose question shown when the AI is unsure (class, student, date, status, subject). */
export interface Clarification {
  question: string;
  options: { label: string; raw: Record<string, unknown> }[];
}

export interface ResolvedActions {
  actions: ProposedAction[];
  /** Questions to ask the teacher; each option carries a fixed raw proposal to re-resolve. */
  clarifications: Clarification[];
  /** How many proposals could not be matched safely and were dropped. */
  skipped: number;
  /** Short Khmer reasons (deduplicated) for what was dropped, so the teacher knows why. */
  reasons: string[];
}

/** Hard cap so a runaway reply cannot queue hundreds of writes. */
export const MAX_ACTIONS = 100;

/** Student values that mean «everyone in the class» (attendance only). */
const WHOLE_CLASS = new Set(['*', 'all', 'ទាំងអស់', 'ទាំងថ្នាក់', 'សិស្សទាំងអស់']);

function norm(value: unknown): string {
  return typeof value === 'string' ? normalizeText(value) : '';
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

const MAX_CHOICES = 8;

/** Local ISO date key, shifted by `offsetDays` from `base` (YYYY-MM-DD). */
function shiftDate(base: string, offsetDays: number): string {
  const m = base.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return base;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + offsetDays);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

type ClassLookup = { cls: SchoolClass | null; candidates: SchoolClass[] };

/** Class names compare without «ថ្នាក់/ថ្នាក់ទី», spaces, zero-width chars or digit script. */
function findClass(name: string, data: ActionData, selectedClassId: number | null): ClassLookup {
  const k = classKey(name);
  if (k) {
    const exact = data.classes.filter((c) => classKey(c.name) === k);
    if (exact.length === 1) return { cls: exact[0], candidates: [] };
    if (exact.length > 1) return { cls: null, candidates: exact.slice(0, MAX_CHOICES) };
    const near = data.classes.filter((c) => {
      const ck = classKey(c.name);
      return ck && (ck.includes(k) || k.includes(ck));
    });
    return { cls: null, candidates: (near.length > 0 ? near : data.classes).slice(0, MAX_CHOICES) };
  }
  const selected = data.classes.find((c) => c.id === selectedClassId) ?? null;
  if (selected) return { cls: selected, candidates: [] };
  return { cls: null, candidates: data.classes.slice(0, MAX_CHOICES) };
}

function studentMatches(s: Student, n: string): boolean {
  return norm(s.nameKm) === n || norm(s.nameEn) === n || (!!s.studentId && norm(s.studentId) === n);
}

function findStudentIn(
  name: string,
  students: Student[]
): { student: Student | null; candidates: Student[] } {
  const n = norm(name);
  if (!n) return { student: null, candidates: [] };
  const hit = students.filter((s) => studentMatches(s, n));
  if (hit.length === 1) return { student: hit[0], candidates: [] };
  if (hit.length > 1) return { student: null, candidates: hit.slice(0, MAX_CHOICES) };
  const near = students.filter((s) => {
    const k = norm(s.nameKm);
    return k && (k.includes(n) || n.includes(k));
  });
  return { student: null, candidates: near.slice(0, MAX_CHOICES) };
}

function findSubjectIn(name: string, subjects: Subject[]): Subject | null {
  const n = norm(name);
  if (!n) return null;
  const hit = subjects.filter((s) => norm(s.name) === n);
  return hit.length === 1 ? hit[0] : null;
}

const STATUS_CHOICES: { label: string; key: string }[] = [
  { label: 'មករៀន', key: 'present' },
  { label: 'អច្ប (អត់ច្បាប់)', key: 'unexcused' },
  { label: 'ច្ប (មានច្បាប់)', key: 'excused' },
  { label: 'ឈ (ឈឺ)', key: 'sick' },
];

/**
 * Validates each raw proposal against local data. Anything that cannot be
 * matched safely is never guessed: when the teacher can fix it with one tap
 * (which class, which student, which date or status) a clarification with
 * choices is returned; otherwise the item is skipped with a reason.
 */
export function resolveActions(
  raw: unknown[],
  data: ActionData,
  options: ActionOptions
): ResolvedActions {
  const actions: ProposedAction[] = [];
  const clarifications: Clarification[] = [];
  let skipped = 0;
  const reasons = new Set<string>();
  const skip = (reason: string, count = 1) => {
    skipped += count;
    reasons.add(reason);
  };
  const ask = (question: string, opts: Clarification['options']) => {
    if (opts.length === 0) return false;
    clarifications.push({ question, options: opts });
    return true;
  };

  for (const item of raw.slice(0, MAX_ACTIONS)) {
    if (actions.length >= MAX_ACTIONS) {
      skip('មានការកែប្រែច្រើនពេក (អតិបរមា ' + MAX_ACTIONS + ' ក្នុងម្ដង)');
      continue;
    }
    const a = (item ?? {}) as Record<string, unknown>;

    // A holiday / rest day needs no class or student.
    if (a.type === 'holiday') {
      const date = str(a.date);
      if (!validDate(date)) {
        if (
          !ask(
            'តើថ្ងៃឈប់សម្រាកនេះជាថ្ងៃណា?',
            [0, -1].map((off) => ({
              label: (off === 0 ? 'ថ្ងៃនេះ ' : 'ម្សិលមិញ ') + shiftDate(options.today, off),
              raw: { ...a, date: shiftDate(options.today, off) },
            }))
          )
        ) {
          skip('កាលបរិច្ឆេទថ្ងៃឈប់សម្រាកមិនត្រឹមត្រូវ');
        }
        continue;
      }
      const label = str(a.label).trim().slice(0, 60) || 'ថ្ងៃឈប់សម្រាក';
      actions.push({ kind: 'holiday', date, label });
      continue;
    }

    if (a.type !== 'attendance' && a.type !== 'score') {
      skip('ប្រភេទការកែប្រែមិនស្គាល់');
      continue;
    }

    const { cls, candidates } = findClass(str(a.class), data, options.selectedClassId);
    if (!cls || cls.id == null) {
      const named = str(a.class).trim();
      const ok = ask(
        named ? `រកមិនឃើញថ្នាក់ "${named}" ជ្រើសរើសថ្នាក់មួយ៖` : 'តើថ្នាក់មួយណា?',
        candidates.map((c) => ({ label: 'ថ្នាក់ទី ' + c.name, raw: { ...a, class: c.name } }))
      );
      if (!ok) skip('រកមិនឃើញឈ្មោះថ្នាក់ "' + named + '"');
      continue;
    }
    const roster = data.students.filter((s) => s.classId === cls.id);

    // Whole-class attendance: one item expands to every student of that class.
    if (a.type === 'attendance' && WHOLE_CLASS.has(str(a.student).trim().toLowerCase())) {
      const statusKey = str(a.status);
      const date = str(a.date) || options.today;
      if (!(statusKey in STATUS_MAP)) {
        if (!ask('តើស្ថានភាពវត្តមានអ្វី?', STATUS_CHOICES.map((c) => ({ label: c.label, raw: { ...a, class: cls.name, status: c.key } })))) {
          skip('ស្ថានភាពមិនត្រឹមត្រូវ');
        }
        continue;
      }
      if (!validDate(date)) {
        if (!ask('តើថ្ងៃណា?', [0, -1].map((off) => ({ label: (off === 0 ? 'ថ្ងៃនេះ ' : 'ម្សិលមិញ ') + shiftDate(options.today, off), raw: { ...a, class: cls.name, date: shiftDate(options.today, off) } })))) {
          skip('កាលបរិច្ឆេទមិនត្រឹមត្រូវ');
        }
        continue;
      }
      const withId = roster.filter((s) => s.id != null);
      if (withId.length === 0) {
        skip('ថ្នាក់នេះមិនមានសិស្ស');
        continue;
      }
      for (const s of withId) {
        if (actions.length >= MAX_ACTIONS) {
          skip('មានការកែប្រែច្រើនពេក (អតិបរមា ' + MAX_ACTIONS + ' ក្នុងម្ដង)');
          break;
        }
        actions.push({
          kind: 'attendance',
          intent: {
            classId: cls.id,
            className: cls.name,
            studentRef: s.id as number,
            studentName: s.nameKm,
            date,
            status: STATUS_MAP[statusKey],
          },
        });
      }
      continue;
    }

    const found = findStudentIn(str(a.student), roster);
    const student = found.student;
    if (!student || student.id == null) {
      const named = str(a.student).trim();
      const ok = ask(
        `តើសិស្សណាក្នុងថ្នាក់ ${cls.name}${named ? ' (“' + named + '”)' : ''}?`,
        found.candidates.map((s) => ({ label: s.nameKm, raw: { ...a, class: cls.name, student: s.nameKm } }))
      );
      if (!ok) skip('រកមិនឃើញឈ្មោះសិស្ស "' + named + '" ក្នុងថ្នាក់ ' + cls.name);
      continue;
    }

    if (a.type === 'attendance') {
      const statusKey = str(a.status);
      const date = str(a.date) || options.today;
      if (!(statusKey in STATUS_MAP)) {
        if (!ask(`តើ ${student.nameKm} មានស្ថានភាពអ្វី?`, STATUS_CHOICES.map((c) => ({ label: c.label, raw: { ...a, class: cls.name, student: student.nameKm, status: c.key } })))) {
          skip('ស្ថានភាពមិនត្រឹមត្រូវ');
        }
        continue;
      }
      if (!validDate(date)) {
        if (!ask('តើថ្ងៃណា?', [0, -1].map((off) => ({ label: (off === 0 ? 'ថ្ងៃនេះ ' : 'ម្សិលមិញ ') + shiftDate(options.today, off), raw: { ...a, class: cls.name, student: student.nameKm, date: shiftDate(options.today, off) } })))) {
          skip('កាលបរិច្ឆេទមិនត្រឹមត្រូវ');
        }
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

    // score
    const subject = findSubjectIn(str(a.subject), cls.subjects);
    if (!subject) {
      if (!ask('តើមុខវិជ្ជាអ្វី?', cls.subjects.map((s) => ({ label: s.name, raw: { ...a, class: cls.name, student: student.nameKm, subject: s.name } })).slice(0, MAX_CHOICES))) {
        skip('មុខវិជ្ជា ឬពិន្ទុមិនត្រឹមត្រូវ');
      }
      continue;
    }
    const value = typeof a.value === 'number' ? a.value : Number.NaN;
    if (!Number.isFinite(value) || value < 0 || value > subject.maxScore) {
      skip('មុខវិជ្ជា ឬពិន្ទុមិនត្រឹមត្រូវ');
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
        skip('ឆមាសមិនត្រឹមត្រូវ');
        continue;
      }
      actions.push({ kind: 'score', intent: { ...base, target: 'exam', semester } });
    } else {
      const month = str(a.month) || options.selectedMonth;
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        skip('ខែមិនត្រឹមត្រូវ');
        continue;
      }
      actions.push({ kind: 'score', intent: { ...base, target: 'monthly', month } });
    }
  }

  if (raw.length > MAX_ACTIONS) skip('មានការកែប្រែច្រើនពេក (អតិបរមា ' + MAX_ACTIONS + ' ក្នុងម្ដង)', raw.length - MAX_ACTIONS);
  return { actions, clarifications, skipped, reasons: [...reasons] };
}
