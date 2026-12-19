import type { DutyRosterEntry } from '../types/domain';

/** Common roles offered as suggestions, with the duty text from the owner's sample document. */
export const DUTY_ROLE_SUGGESTIONS: readonly { role: string; duty: string }[] = [
  {
    role: 'ប្រធាន',
    duty: 'គ្រប់គ្រង និងដឹកនាំរួមក្នុងថ្នាក់ សម្របសម្រួលការងារជាមួយគ្រូបន្ទុកថ្នាក់ និងតាមដានវត្តមានសិស្សប្រចាំថ្ងៃ។',
  },
  {
    role: 'អនុប្រធានទី១',
    duty: 'ជួយការងារប្រធានថ្នាក់ ទទួលបន្ទុកផ្នែកសិក្សាធិការ ប្រមូលកិច្ចការសិស្ស និងជំនួសប្រធានថ្នាក់ពេលអវត្តមាន។',
  },
  {
    role: 'អនុប្រធានទី២',
    duty: 'ទទួលបន្ទុកផ្នែកវិន័យ សណ្តាប់ធ្នាប់ ពិនិត្យកសណ្ឋានសិស្ស និងរក្សាភាពស្ងៀមស្ងាត់ក្នុងថ្នាក់។',
  },
  {
    role: 'ហិរញ្ញឹក',
    duty: 'កត់ត្រា និងគ្រប់គ្រងថវិការួមរបស់ថ្នាក់ រាយការណ៍ចំណូលចំណាយឲ្យបានច្បាស់លាស់។',
  },
  {
    role: 'ប្រធានផ្នែកអនាម័យ',
    duty: 'រៀបចំវេនបោសសម្អាតថ្នាក់រៀន លុបក្តារខៀន និងសួនច្បារ និងរក្សាអនាម័យជុំវិញបរិវេណថ្នាក់។',
  },
] as const;

export function createEmptyDutyEntry(): DutyRosterEntry {
  return { studentId: null, role: '', duty: '' };
}

/** Ids no longer in the class become empty rows (the teacher can pick again). */
export function normalizeDutyRoster(
  raw: readonly DutyRosterEntry[] | undefined,
  validStudentIds: readonly number[]
): DutyRosterEntry[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set(validStudentIds);
  const seen = new Set<number>();
  return raw.map((e) => {
    // A student can only be in one row: later repeats (old or synced data) become empty rows.
    let studentId: number | null = null;
    if (typeof e?.studentId === 'number' && valid.has(e.studentId) && !seen.has(e.studentId)) {
      studentId = e.studentId;
      seen.add(e.studentId);
    }
    return {
      studentId,
      role: typeof e?.role === 'string' ? e.role : '',
      duty: typeof e?.duty === 'string' ? convertDutyCodes(e.duty).text : '',
    };
  });
}

export function addDutyEntry(
  entries: readonly DutyRosterEntry[],
  studentId: number | null = null
): DutyRosterEntry[] {
  return [...entries, { ...createEmptyDutyEntry(), studentId }];
}

export function updateDutyEntry(
  entries: readonly DutyRosterEntry[],
  index: number,
  patch: Partial<DutyRosterEntry>
): DutyRosterEntry[] {
  // Picking a student already in another row is refused (the picker hides them too).
  if (
    typeof patch.studentId === 'number' &&
    entries.some((e, i) => i !== index && e.studentId === patch.studentId)
  ) {
    return entries.slice();
  }
  return entries.map((e, i) => (i === index ? { ...e, ...patch } : e));
}

/** Typing/picking a role: when it is a known suggestion and the duty is still empty, fill the duty. */
export function applyRoleSuggestion(
  entries: readonly DutyRosterEntry[],
  index: number,
  role: string
): DutyRosterEntry[] {
  const suggestion = DUTY_ROLE_SUGGESTIONS.find((s) => s.role === role);
  return entries.map((e, i) => {
    if (i !== index) return e;
    const duty = suggestion && !e.duty.trim() ? suggestion.duty : e.duty;
    return { ...e, role, duty };
  });
}

export function removeDutyEntry(
  entries: readonly DutyRosterEntry[],
  index: number
): DutyRosterEntry[] {
  return entries.filter((_, i) => i !== index);
}

export function remapDutyRosterStudentIds(
  entries: readonly DutyRosterEntry[],
  studentIdMap: Map<number, number>
): DutyRosterEntry[] {
  return entries.map((e) => ({
    ...e,
    studentId:
      typeof e.studentId === 'number' ? (studentIdMap.get(e.studentId) ?? e.studentId) : null,
  }));
}

/** Bullet marks the teacher can put at the start of a duty line. */
export const DUTY_BULLETS = ['●', '■'] as const;
export type DutyBullet = (typeof DUTY_BULLETS)[number];

export interface DutyTextEdit {
  text: string;
  selStart: number;
  selEnd: number;
}

const BULLET_PREFIX = /^([●■]) /;

/**
 * Turns typed codes into symbols (see DUTY_SYMBOL_CODES, e.g. \dotc → ●) (plus one space; a space already after the code is reused).
 * The codes never overlap (\dotc vs \dots…), so each converts the moment its last letter is typed.
 * `caret` is moved to stay in the same place in the new text.
 */
/** Typed codes the teacher can use in the duties box. No code is the start of another, so each converts at its last letter. */
export const DUTY_SYMBOL_CODES = [
  { code: '\\dotc', symbol: '●', label: 'ចំណុចមូល' },
  { code: '\\dotsq', symbol: '■', label: 'ចំណុចការ៉េ' },
  { code: '\\hand', symbol: '☞', label: 'ដៃចង្អុល' },
  { code: '\\check', symbol: '✓', label: 'ធីក' },
  { code: '\\star', symbol: '★', label: 'ផ្កាយ' },
  { code: '\\arrow', symbol: '➤', label: 'ព្រួញ' },
  { code: '\\diam', symbol: '◆', label: 'ពេជ្រ' },
  { code: '\\circ', symbol: '○', label: 'រង្វង់ទទេ' },
  { code: '\\sq', symbol: '□', label: 'ការ៉េទទេ' },
] as const;

const CODE_SYMBOL = new Map<string, string>(DUTY_SYMBOL_CODES.map((c) => [c.code, c.symbol]));
const CODE_RE = new RegExp(
  `(${[...DUTY_SYMBOL_CODES].map((c) => c.code.replace('\\', '\\\\')).sort((a, b) => b.length - a.length).join('|')}) ?`,
  'g'
);

export function convertDutyCodes(text: string, caret = text.length): { text: string; caret: number } {
  let out = '';
  let newCaret = caret;
  let last = 0;
  const re = new RegExp(CODE_RE.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const sym = `${CODE_SYMBOL.get(m[1])} `;
    out += text.slice(last, m.index) + sym;
    last = m.index + m[0].length;
    if (caret >= last) newCaret += sym.length - m[0].length;
    else if (caret > m.index) newCaret = out.length;
  }
  return { text: out + text.slice(last), caret: newCaret };
}

/** Splits a duty line into its bullet (if any) and the text after it. */
export function parseDutyLine(line: string): { bullet: DutyBullet | null; text: string } {
  const m = BULLET_PREFIX.exec(line);
  return m ? { bullet: m[1] as DutyBullet, text: line.slice(m[0].length) } : { bullet: null, text: line };
}

/**
 * Toggles a bullet at the start of the current line, or of every selected line.
 * If all those lines already have this bullet it is removed; otherwise it is set (replacing the other bullet).
 */
export function toggleDutyBullet(
  text: string,
  selStart: number,
  selEnd: number,
  bullet: DutyBullet
): DutyTextEdit {
  const lines = text.split('\n');
  const starts: number[] = [];
  let pos = 0;
  for (const l of lines) {
    starts.push(pos);
    pos += l.length + 1;
  }
  const lineAt = (offset: number) => {
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1] <= offset) i++;
    return i;
  };
  const first = lineAt(selStart);
  let last = lineAt(selEnd);
  if (selEnd > selStart && last > first && selEnd === starts[last]) last -= 1;

  const allHave = lines.slice(first, last + 1).every((l) => parseDutyLine(l).bullet === bullet);
  let delta = 0;
  let startDelta = 0;
  const next = lines.map((l, i) => {
    if (i < first || i > last) return l;
    const { text: body } = parseDutyLine(l);
    const out = allHave ? body : `${bullet} ${body}`;
    const d = out.length - l.length;
    if (i === first) startDelta = d;
    delta += d;
    return out;
  });
  const clamp = (n: number) => Math.max(0, n);
  return {
    text: next.join('\n'),
    selStart: clamp(selStart + startDelta),
    selEnd: clamp(selEnd + delta),
  };
}

/**
 * Enter inside a bulleted line: continue the same bullet on the new line;
 * Enter on an empty bullet line removes the bullet. Returns null when the browser's normal Enter should run.
 */
export function continueDutyBulletOnEnter(
  text: string,
  selStart: number,
  selEnd: number
): DutyTextEdit | null {
  if (selStart !== selEnd) return null;
  const lineStart = text.lastIndexOf('\n', selStart - 1) + 1;
  const nl = text.indexOf('\n', selStart);
  const lineEnd = nl === -1 ? text.length : nl;
  const line = text.slice(lineStart, lineEnd);
  const { bullet, text: body } = parseDutyLine(line);
  if (!bullet) return null;
  const prefixLen = 2;
  if (body.trim() === '') {
    return { text: text.slice(0, lineStart) + text.slice(lineEnd), selStart: lineStart, selEnd: lineStart };
  }
  if (selStart - lineStart < prefixLen) return null;
  const insert = `\n${bullet} `;
  const at = selStart;
  return {
    text: text.slice(0, at) + insert + text.slice(at),
    selStart: at + insert.length,
    selEnd: at + insert.length,
  };
}
