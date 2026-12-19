import type {
  ClassCommittee,
  ClassCommitteeActivity,
  ClassCommitteeKind,
  ClassCommitteeMember,
  Profile,
  SchoolClass,
  Student,
} from '../types/domain';
import { toKhmerNumerals } from '../utils/khmerNumerals';

/** Number of month columns in the yearly plan (the owner's sample uses 1–10). */
export const COMMITTEE_MONTHS = 10;
export const COMMITTEE_MIN_OTHERS = 1;
export const COMMITTEE_MAX_OTHERS = 8;

export const COMMITTEE_KIND_LABEL: Record<ClassCommitteeKind, string> = {
  parent: 'តំណាងមាតាបិតាសិស្ស',
  student: 'ក្រុមប្រឹក្សាកុមារយុវជន',
  teacher: 'គ្រូបន្ទុកថ្នាក់',
};

export const COMMITTEE_KIND_OCCUPATION: Record<ClassCommitteeKind, string> = {
  parent: '',
  student: 'ក្រុមប្រឹក្សាកុមារ/យុវជនថ្នាក់រៀន',
  teacher: 'គ្រូបន្ទុកថ្នាក់',
};

export const COMMITTEE_ROLE_SUGGESTIONS = ['ប្រធាន', 'អនុប្រធាន', 'សមាជិក'] as const;

const RESPONSIBILITY_PREFIX = 'គណៈកម្មការគ្រប់គ្រងថ្នាក់រៀន ទទួល';

export const DEFAULT_ACTIVITIES: ReadonlyArray<{ title: string; months: number[] }> = [
  { title: 'ចូលរួមក្នុងសកម្មភាពតេស្តដើមឆ្នាំ', months: [1] },
  { title: 'ចូលរួមពិភាក្សា និងគាំទ្រផែនការសិក្សាប្រចាំឆ្នាំរបស់សិស្ស', months: [1] },
  { title: 'ចូលរួមពិភាក្សា និងគាំទ្រផែនការបង្រៀនឆ្នាំរបស់គ្រូ', months: [1] },
  { title: 'ចូលរួមពិភាក្សា និងគាំទ្រផែនការបង្រៀនខែរបស់គ្រូ', months: [3, 6, 9] },
  { title: 'ចូលរួមសកម្មភាពកែលម្អថ្នាក់រៀន', months: [2, 7] },
  { title: 'ប្រជុំពិនិត្យតាមដានលទ្ធផលសិក្សាសិស្សប្រចាំខែ', months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  { title: 'មាតាបិតាមកសង្កេតក្នុងថ្នាក់បាន២ដងក្នុង១ឆ្នាំ', months: [] },
];

function emptyMember(kind: ClassCommitteeKind, role: string, responsibility: string): ClassCommitteeMember {
  return {
    kind,
    studentId: null,
    name: '',
    gender: '',
    age: '',
    role,
    responsibility,
    occupation: COMMITTEE_KIND_OCCUPATION[kind],
  };
}

/** Starting committee: chair (parent), homeroom teacher (vice chair) and 5 members like the sample. */
export function createDefaultCommittee(): ClassCommittee {
  return {
    members: [
      emptyMember('parent', 'ប្រធាន', `${RESPONSIBILITY_PREFIX}បន្ទុកមើលការខុសត្រូវប្រតិបត្តិការរួម ក្នុងការធ្វើផែនការ និងអនុវត្តផែនការកែលម្អថ្នាក់រៀន។`),
      emptyMember('teacher', 'អនុប្រធាន', `${RESPONSIBILITY_PREFIX}ការងារផែនការ និងរបាយការណ៍កែលម្អថ្នាក់រៀន។`),
      emptyMember('parent', 'សមាជិក', `${RESPONSIBILITY_PREFIX}ការងារបរិក្ខារ និងធនធានសម្រាប់កែលម្អថ្នាក់រៀន។`),
      emptyMember('parent', 'សមាជិក', `${RESPONSIBILITY_PREFIX}ការងារប្រជុំពិនិត្យតាមដានប្រចាំខែ។`),
      emptyMember('student', 'សមាជិក', `${RESPONSIBILITY_PREFIX}ការងារប្រមូលព័ត៌មាន និងជួយសម្របសម្រួលក្នុងថ្នាក់រៀន។`),
      emptyMember('student', 'សមាជិក', `${RESPONSIBILITY_PREFIX}ការជួយសិស្សមកពីគ្រួសារជួបការលំបាក និងមានគ្រោះថ្នាក់។`),
      emptyMember('student', 'សមាជិក', `${RESPONSIBILITY_PREFIX}ការគ្រប់គ្រងបរិស្ថានថ្នាក់រៀន និងសាលារៀន។`),
    ],
    activities: DEFAULT_ACTIVITIES.map((a) => ({ title: a.title, months: [...a.months] })),
  };
}

function cleanMember(raw: unknown): ClassCommitteeMember | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ClassCommitteeMember>;
  const kind: ClassCommitteeKind =
    r.kind === 'student' || r.kind === 'teacher' ? r.kind : 'parent';
  return {
    kind,
    studentId: typeof r.studentId === 'number' ? r.studentId : null,
    name: typeof r.name === 'string' ? r.name : '',
    gender: r.gender === 'ប្រុស' || r.gender === 'ស្រី' ? r.gender : '',
    age: typeof r.age === 'string' ? r.age : '',
    role: typeof r.role === 'string' ? r.role : '',
    responsibility: typeof r.responsibility === 'string' ? r.responsibility : '',
    occupation: typeof r.occupation === 'string' ? r.occupation : '',
  };
}

function cleanActivity(raw: unknown): ClassCommitteeActivity | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ClassCommitteeActivity>;
  const months = Array.isArray(r.months)
    ? Array.from(
        new Set(
          r.months.filter(
            (m): m is number => Number.isInteger(m) && m >= 1 && m <= COMMITTEE_MONTHS
          )
        )
      ).sort((a, b) => a - b)
    : [];
  return { title: typeof r.title === 'string' ? r.title : '', months };
}

/**
 * Stored committee → safe committee. Missing/invalid → defaults; student ids that no longer exist
 * in the class are dropped (the typed name stays).
 */
export function normalizeCommittee(
  raw: ClassCommittee | undefined,
  validStudentIds: readonly number[]
): ClassCommittee {
  if (!raw || !Array.isArray(raw.members)) return createDefaultCommittee();
  const valid = new Set(validStudentIds);
  let members = raw.members.map(cleanMember).filter((m): m is ClassCommitteeMember => m !== null);
  const defaults = createDefaultCommittee().members;
  // The chart always has a chair at [0] and the homeroom teacher at [1].
  if (members.length < 2) members = [...members, ...defaults.slice(members.length)];
  members = members.map((m, i) => {
    const fixed = i === 0 ? { ...m, kind: 'parent' as const } : i === 1 ? { ...m, kind: 'teacher' as const } : m;
    return fixed.studentId !== null && !valid.has(fixed.studentId) ? { ...fixed, studentId: null } : fixed;
  });
  const others = Math.min(members.length - 2, COMMITTEE_MAX_OTHERS);
  members = members.slice(0, 2 + Math.max(others, COMMITTEE_MIN_OTHERS));
  const activities = Array.isArray(raw.activities)
    ? raw.activities.map(cleanActivity).filter((a): a is ClassCommitteeActivity => a !== null)
    : createDefaultCommittee().activities;
  const intro = typeof raw.intro === 'string' && raw.intro.trim() ? raw.intro : undefined;
  return { members, activities, ...(intro !== undefined ? { intro } : {}) };
}

export function updateMember(
  committee: ClassCommittee,
  index: number,
  patch: Partial<ClassCommitteeMember>
): ClassCommittee {
  return {
    ...committee,
    members: committee.members.map((m, i) => (i === index ? { ...m, ...patch } : m)),
  };
}

export function addMember(committee: ClassCommittee, kind: ClassCommitteeKind): ClassCommittee {
  if (committee.members.length - 2 >= COMMITTEE_MAX_OTHERS) return committee;
  return {
    ...committee,
    members: [
      ...committee.members,
      emptyMember(kind, 'សមាជិក', `${RESPONSIBILITY_PREFIX}`),
    ],
  };
}

/** The chair (0) and homeroom teacher (1) can never be removed. */
export function removeMember(committee: ClassCommittee, index: number): ClassCommittee {
  if (index < 2 || committee.members.length - 2 <= COMMITTEE_MIN_OTHERS) return committee;
  return { ...committee, members: committee.members.filter((_, i) => i !== index) };
}

export function addActivity(committee: ClassCommittee): ClassCommittee {
  return { ...committee, activities: [...committee.activities, { title: '', months: [] }] };
}

export function updateActivityTitle(
  committee: ClassCommittee,
  index: number,
  title: string
): ClassCommittee {
  return {
    ...committee,
    activities: committee.activities.map((a, i) => (i === index ? { ...a, title } : a)),
  };
}

export function removeActivity(committee: ClassCommittee, index: number): ClassCommittee {
  return { ...committee, activities: committee.activities.filter((_, i) => i !== index) };
}

export function toggleActivityMonth(
  committee: ClassCommittee,
  index: number,
  month: number
): ClassCommittee {
  if (month < 1 || month > COMMITTEE_MONTHS) return committee;
  return {
    ...committee,
    activities: committee.activities.map((a, i) => {
      if (i !== index) return a;
      const months = a.months.includes(month)
        ? a.months.filter((m) => m !== month)
        : [...a.months, month].sort((x, y) => x - y);
      return { ...a, months };
    }),
  };
}

/** Whole years from a student's birth date (YYYY-MM-DD or DD/MM/YYYY); '' when unreadable. */
export function ageFromDateOfBirth(dob: string | undefined, today: Date = new Date()): string {
  const text = (dob ?? '').trim();
  let y = NaN;
  let m = NaN;
  let d = NaN;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return '';
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age >= 0 && age < 120 ? String(age) : '';
}

/** Picking a roster student copies name, gender and age into the member (still editable). */
export function applyStudentToMember(
  committee: ClassCommittee,
  index: number,
  student: Student | undefined
): ClassCommittee {
  if (!student) return updateMember(committee, index, { studentId: null });
  return updateMember(committee, index, {
    studentId: student.id ?? null,
    name: student.nameKm,
    gender: student.gender,
    age: ageFromDateOfBirth(student.dateOfBirth),
  });
}

/** Name shown for a member; the homeroom teacher falls back to the Settings profile. */
export function memberDisplayName(member: ClassCommitteeMember, profile: Profile): string {
  const typed = member.name.trim();
  if (typed) return typed;
  return member.kind === 'teacher' ? profile.teacherName : '';
}

export function countByKind(members: readonly ClassCommitteeMember[]) {
  return {
    total: members.length,
    parent: members.filter((m) => m.kind === 'parent').length,
    student: members.filter((m) => m.kind === 'student').length,
    teacher: members.filter((m) => m.kind === 'teacher').length,
  };
}

/** Auto paragraph for page 2 (the teacher can replace it with their own text). */
export function buildCommitteeIntro(
  cls: Pick<SchoolClass, 'name'>,
  profile: Pick<Profile, 'schoolName'>,
  members: readonly ClassCommitteeMember[]
): string {
  const n = countByKind(members);
  const k = toKhmerNumerals;
  return (
    `គណៈកម្មការគ្រប់គ្រងថ្នាក់ទី ${cls.name} ${profile.schoolName} មានសមាសភាពចំនួន ${k(n.total)} រូប ` +
    `ក្នុងនោះមានតំណាងមាតាបិតាចំនួន ${k(n.parent)} រូប ក្រុមប្រឹក្សាកុមារយុវជនចំនួន ${k(n.student)} រូប ` +
    `និងគ្រូបន្ទុកថ្នាក់ចំនួន ${k(n.teacher)} រូប។ គណៈកម្មការគ្រប់គ្រងថ្នាក់រៀនគឺជាតំណាងមាតាបិតា ` +
    `និងអ្នកអាណាព្យាបាលសិស្សក្នុងថ្នាក់ទាំងអស់ ក្នុងការដឹកនាំ និងគ្រប់គ្រងសកម្មភាពរៀនរបស់សិស្ស ` +
    `ការបង្រៀនរបស់គ្រូ និងការកែលម្អបរិស្ថានថ្នាក់រៀន។`
  );
}

export function resolveIntro(
  committee: ClassCommittee,
  cls: Pick<SchoolClass, 'name'>,
  profile: Pick<Profile, 'schoolName'>
): string {
  return committee.intro ?? buildCommitteeIntro(cls, profile, committee.members);
}

export function remapCommitteeStudentIds(
  committee: ClassCommittee,
  studentIdMap: Map<number, number>
): ClassCommittee {
  return {
    ...committee,
    members: committee.members.map((m) => ({
      ...m,
      studentId:
        typeof m.studentId === 'number' ? (studentIdMap.get(m.studentId) ?? m.studentId) : null,
    })),
  };
}
