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
      duty: typeof e?.duty === 'string' ? e.duty : '',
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
