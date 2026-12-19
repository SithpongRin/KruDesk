export interface Profile {
  teacherName: string;
  schoolName: string;
  directorName: string;
  academicYear: string;
  province?: string;
  district?: string;
}

export interface Subject {
  id: string;
  name: string;
  group?: string;
  maxScore: number;
  order: number;
  isActive?: boolean;
  isBonus?: boolean;
}

export type StudyTrack = 'science' | 'social';

export interface BranchSubGroup {
  leaderId: number | null;
  deputyId: number | null;
  memberIds: number[];
}

export interface BranchCommittee {
  presidentId: number | null;
  vicePresident1Id: number | null;
  vicePresident2Id: number | null;
  subBranches: BranchSubGroup[];
}

export type DutyWeekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
export type DutySession = 'morning' | 'afternoon';

export interface CleaningDutyOfficer {
  studentId: number | null;
  roleLabel: string;
  dutyLabel: string;
}

export interface CleaningDutyRoster {
  /** Which (session, day) cells are active; e.g. afternoon only tue + wed. */
  activeDays: Record<DutySession, DutyWeekday[]>;
  /** Student IDs per session per day; array order = row order (ល.រ). */
  slots: Record<DutySession, Partial<Record<DutyWeekday, number[]>>>;
  /** The 3 officers shown at the top; default taken from branchCommittee. */
  officers: CleaningDutyOfficer[];
  /** Default true: officers are excluded from sweeping slots. */
  excludeOfficers: boolean;
}

export interface DutyRosterEntry {
  /** Roster student; name and gender are read live from the student. */
  studentId: number | null;
  /** តួនាទី/មុខងារ, e.g. ប្រធាន. */
  role: string;
  /** ភារកិច្ចទទួលខុសត្រូវ. */
  duty: string;
}

export type ClassCommitteeKind = 'parent' | 'student' | 'teacher';

export interface ClassCommitteeMember {
  kind: ClassCommitteeKind;
  /** Set when picked from the class roster (name/gender/age are copied and stay editable). */
  studentId: number | null;
  name: string;
  gender: 'ប្រុស' | 'ស្រី' | '';
  age: string;
  /** ប្រធាន / អនុប្រធាន / សមាជិក */
  role: string;
  responsibility: string;
  occupation: string;
}

export interface ClassCommitteeActivity {
  title: string;
  /** Coloured months of the yearly plan, 1–10. */
  months: number[];
}

/** គណៈកម្មការគ្រប់គ្រងថ្នាក់រៀន: members[0] = chair, members[1] = homeroom teacher, rest = members. */
export interface ClassCommittee {
  members: ClassCommitteeMember[];
  /** Page 2 paragraph; undefined = built automatically. */
  intro?: string;
  activities: ClassCommitteeActivity[];
}

export interface SchoolClass {
  id?: number;
  name: string;
  gradeLevel: number;
  track?: StudyTrack;
  academicYear: string;
  color: string;
  subjects: Subject[];
  branchCommittee?: BranchCommittee;
  cleaningDuty?: CleaningDutyRoster;
  /** Class duty roster (បំណែងចែកភារកិច្ចថ្នាក់): one row per chosen student. */
  dutyRoster?: DutyRosterEntry[];
  /** Class management committee (គណៈកម្មការគ្រប់គ្រងថ្នាក់រៀន) 3-page document. */
  classCommittee?: ClassCommittee;
  createdAt: number;
}

export type StudentStatus = 'active' | 'dropped' | 'transferred';

export interface Student {
  id?: number;
  classId: number;
  order: number;
  studentId: string;
  nameKm: string;
  nameEn?: string;
  gender: 'ប្រុស' | 'ស្រី';
  dateOfBirth: string;
  placeOfBirth?: string;
  fatherName?: string;
  fatherOccupation?: string;
  motherName?: string;
  motherOccupation?: string;
  address?: string;
  phone?: string;
  cardNumber?: string;
  photoBlob?: Blob;
  status: StudentStatus;
  statusChangedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type AbsenceCode = 'ច្ប' | 'អច្ប' | 'ឈ';

export interface Attendance {
  classId: number;
  studentRef: number;
  date: string; // YYYY-MM-DD
  status: AbsenceCode;
}

export interface AttendanceSession {
  classId: number;
  date: string; // YYYY-MM-DD
  savedAt: number;
  migrated?: boolean;
}

export interface Holiday {
  id?: number;
  date: string; // YYYY-MM-DD
  label: string;
}

export interface MonthlyScore {
  classId: number;
  studentRef: number;
  month: string; // YYYY-MM
  scores: Record<string, number | null>;
  note?: string;
}

export interface SemesterExam {
  classId: number;
  studentRef: number;
  semester: 1 | 2;
  scores: Record<string, number | null>;
  note?: string;
}

export interface AppSetting {
  key: string;
  value: unknown;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export type AverageDecimalMode = 'truncate' | 'round';
export type AbsenceFailCountType = 'unexcused' | 'all';

export interface ScoreConfig {
  scale: 10 | 20 | 50 | 100;
  countBlankAsZero: boolean;
  averageDecimalMode?: AverageDecimalMode;
  absenceFailLimit?: number;
  absenceFailCountType?: AbsenceFailCountType;
  wMonthly: number;
  wExam: number;
  wSem1: number;
  wSem2: number;
  sem1Months: number[]; // e.g. [11, 12, 1]
  sem2Months: number[]; // e.g. [3, 4, 5, 6, 7]
  /** Which default rules this saved config was written under (see SCORE_RULES_VERSION). */
  rulesVersion?: number;
}

export interface AttendanceConfig {
  restWeekdays: number[]; // 0 = Sunday, 6 = Saturday
}

/**
 * 2 = MoEYS instruction ៦៧ អយក.សណន for 2026-2027 (adopted by the teacher 2026-11-19):
 * grades 7–8 sit the semester-1 exam in February and semester 2 in August, so the monthly
 * months are Nov–Jan and Mar–Jul; averages divide by the full total (blank = 0).
 */
export const SCORE_RULES_VERSION = 2;

export const DEFAULT_SCORE_CONFIG: ScoreConfig = {
  scale: 50,
  countBlankAsZero: true,
  averageDecimalMode: 'truncate',
  absenceFailLimit: 30,
  absenceFailCountType: 'unexcused',
  wMonthly: 1,
  wExam: 1,
  wSem1: 1,
  wSem2: 1,
  sem1Months: [11, 12, 1],
  sem2Months: [3, 4, 5, 6, 7],
  rulesVersion: SCORE_RULES_VERSION,
};

/**
 * Saved settings + defaults. A config saved under older rules (or restored from an older
 * backup) gets the ministry semester months and blank = 0 once; later edits in Settings
 * are saved with the current rulesVersion and are kept.
 */
export function resolveScoreConfig(stored?: Partial<ScoreConfig> | null): ScoreConfig {
  const merged: ScoreConfig = { ...DEFAULT_SCORE_CONFIG, ...(stored ?? {}) };
  if ((stored?.rulesVersion ?? 1) < SCORE_RULES_VERSION) {
    merged.sem1Months = [...DEFAULT_SCORE_CONFIG.sem1Months];
    merged.sem2Months = [...DEFAULT_SCORE_CONFIG.sem2Months];
    merged.countBlankAsZero = DEFAULT_SCORE_CONFIG.countBlankAsZero;
    merged.rulesVersion = SCORE_RULES_VERSION;
  }
  return merged;
}

export const DEFAULT_ATTENDANCE_CONFIG: AttendanceConfig = {
  restWeekdays: [0], // Sunday by default
};
