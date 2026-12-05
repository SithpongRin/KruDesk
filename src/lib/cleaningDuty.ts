import type {
  BranchCommittee,
  CleaningDutyOfficer,
  CleaningDutyRoster,
  DutySession,
  DutyWeekday,
} from '../types/domain';
import { shuffleIds } from './branchCommittee';

export const DUTY_WEEKDAYS: readonly DutyWeekday[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
] as const;

export const DUTY_SESSIONS: readonly DutySession[] = ['morning', 'afternoon'] as const;

export const WEEKDAY_LABELS: Record<DutyWeekday, string> = {
  mon: 'ចន្ទ',
  tue: 'អង្គារ',
  wed: 'ពុធ',
  thu: 'ព្រហស្បតិ៍',
  fri: 'សុក្រ',
  sat: 'សៅរ៍',
};

export const SESSION_LABELS: Record<DutySession, string> = {
  morning: 'ពេលព្រឹក',
  afternoon: 'ពេលរសៀល',
};

export const DEFAULT_MORNING_DAYS: readonly DutyWeekday[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
] as const;

export const DEFAULT_AFTERNOON_DAYS: readonly DutyWeekday[] = [] as const;

export const DEFAULT_OFFICERS_SPEC: readonly { roleLabel: string; dutyLabel: string }[] = [
  { roleLabel: 'ប្រធានថ្នាក់', dutyLabel: 'ទទួលបន្ទុក ក្តារខៀន' },
  { roleLabel: 'អនុប្រធានទី១', dutyLabel: 'ទទួលបន្ទុក វិន័យ សណ្តាប់ធ្នាប់' },
  { roleLabel: 'អនុប្រធានទី២', dutyLabel: 'ទទួលបន្ទុក អនាម័យ' },
] as const;

export const DEFAULT_MAX_PER_MORNING_DAY = 5;

export type CleaningDutyFillMode = 'even' | 'morningFirst';

export interface RandomizeCleaningDutyOptions {
  mode?: CleaningDutyFillMode;
  maxPerMorningDay?: number;
  balanceGender?: boolean;
  genderById?: ReadonlyMap<number, 'ប្រុស' | 'ស្រី'>;
  rng?: () => number;
}

const WEEKDAY_SET = new Set<string>(DUTY_WEEKDAYS);

export function sortWeekdays(days: readonly DutyWeekday[]): DutyWeekday[] {
  const picked = new Set<DutyWeekday>();
  for (const d of days) {
    if (WEEKDAY_SET.has(d)) picked.add(d);
  }
  return DUTY_WEEKDAYS.filter((d) => picked.has(d));
}

export function createDefaultOfficers(
  branchCommittee?: BranchCommittee | null
): CleaningDutyOfficer[] {
  const defaultIds: (number | null)[] = [
    branchCommittee?.presidentId ?? null,
    branchCommittee?.vicePresident1Id ?? null,
    branchCommittee?.vicePresident2Id ?? null,
  ];
  return DEFAULT_OFFICERS_SPEC.map((spec, idx) => ({
    studentId: defaultIds[idx] ?? null,
    roleLabel: spec.roleLabel,
    dutyLabel: spec.dutyLabel,
  }));
}

export function createEmptyCleaningDuty(
  branchCommittee?: BranchCommittee | null
): CleaningDutyRoster {
  return {
    activeDays: {
      morning: [...DEFAULT_MORNING_DAYS],
      afternoon: [...DEFAULT_AFTERNOON_DAYS],
    },
    slots: {
      morning: {},
      afternoon: {},
    },
    officers: createDefaultOfficers(branchCommittee),
    excludeOfficers: true,
  };
}

function cloneRoster(roster: CleaningDutyRoster): CleaningDutyRoster {
  const cloneSessionSlots = (
    src: Partial<Record<DutyWeekday, number[]>> | undefined
  ): Partial<Record<DutyWeekday, number[]>> => {
    const out: Partial<Record<DutyWeekday, number[]>> = {};
    if (!src) return out;
    for (const day of DUTY_WEEKDAYS) {
      const list = src[day];
      if (Array.isArray(list)) {
        out[day] = [...list];
      }
    }
    return out;
  };

  return {
    activeDays: {
      morning: [...roster.activeDays.morning],
      afternoon: [...roster.activeDays.afternoon],
    },
    slots: {
      morning: cloneSessionSlots(roster.slots.morning),
      afternoon: cloneSessionSlots(roster.slots.afternoon),
    },
    officers: roster.officers.map((o) => ({
      studentId: o.studentId ?? null,
      roleLabel: o.roleLabel,
      dutyLabel: o.dutyLabel,
    })),
    excludeOfficers: roster.excludeOfficers,
  };
}

/**
 * Normalizes a saved CleaningDutyRoster against the current active student IDs:
 * - Drops IDs of deleted/inactive students
 * - Drops slots for days that are no longer active
 * - Deduplicates so each student appears in at most one sweeping slot
 * - When `excludeOfficers` is true, strips officer IDs from sweeping slots
 */
export function normalizeCleaningDuty(
  raw: CleaningDutyRoster | undefined | null,
  activeStudentIds: readonly number[],
  branchCommittee?: BranchCommittee | null
): CleaningDutyRoster {
  const source = raw ?? createEmptyCleaningDuty(branchCommittee);
  const activeSet = new Set(activeStudentIds);

  const morningDays = Array.isArray(source.activeDays?.morning)
    ? sortWeekdays(source.activeDays.morning)
    : [...DEFAULT_MORNING_DAYS];
  const afternoonDays = Array.isArray(source.activeDays?.afternoon)
    ? sortWeekdays(source.activeDays.afternoon)
    : [...DEFAULT_AFTERNOON_DAYS];

  const excludeOfficers =
    typeof source.excludeOfficers === 'boolean' ? source.excludeOfficers : true;

  const rawOfficers = Array.isArray(source.officers) ? source.officers : [];
  const defaultOfficers = createDefaultOfficers(branchCommittee);
  const seenOfficers = new Set<number>();

  const officers: CleaningDutyOfficer[] = DEFAULT_OFFICERS_SPEC.map((spec, idx) => {
    const item = rawOfficers[idx];
    const fallback = defaultOfficers[idx]!;
    const rawId = item ? item.studentId : fallback.studentId;
    let studentId: number | null = null;
    if (typeof rawId === 'number' && activeSet.has(rawId) && !seenOfficers.has(rawId)) {
      seenOfficers.add(rawId);
      studentId = rawId;
    }
    return {
      studentId,
      roleLabel: typeof item?.roleLabel === 'string' ? item.roleLabel : spec.roleLabel,
      dutyLabel: typeof item?.dutyLabel === 'string' ? item.dutyLabel : spec.dutyLabel,
    };
  });

  const seenInSlots = new Set<number>(excludeOfficers ? seenOfficers : []);
  const slots: CleaningDutyRoster['slots'] = { morning: {}, afternoon: {} };

  const normalizeSession = (session: DutySession, days: DutyWeekday[]) => {
    const rawSession = source.slots?.[session];
    for (const day of days) {
      const rawList = rawSession?.[day];
      const cleaned: number[] = [];
      if (Array.isArray(rawList)) {
        for (const id of rawList) {
          if (typeof id === 'number' && activeSet.has(id) && !seenInSlots.has(id)) {
            seenInSlots.add(id);
            cleaned.push(id);
          }
        }
      }
      slots[session][day] = cleaned;
    }
  };

  normalizeSession('morning', morningDays);
  normalizeSession('afternoon', afternoonDays);

  return {
    activeDays: {
      morning: morningDays,
      afternoon: afternoonDays,
    },
    slots,
    officers,
    excludeOfficers,
  };
}

export function getOfficerStudentIds(roster: CleaningDutyRoster): Set<number> {
  const ids = new Set<number>();
  for (const o of roster.officers) {
    if (typeof o.studentId === 'number') ids.add(o.studentId);
  }
  return ids;
}

export function getSlotAssignedStudentIds(roster: CleaningDutyRoster): Set<number> {
  const ids = new Set<number>();
  for (const session of DUTY_SESSIONS) {
    for (const day of roster.activeDays[session]) {
      const list = roster.slots[session]?.[day];
      if (!list) continue;
      for (const id of list) ids.add(id);
    }
  }
  return ids;
}

export function getEligibleSweepingStudentIds(
  roster: CleaningDutyRoster,
  activeStudentIds: readonly number[]
): number[] {
  const excluded = roster.excludeOfficers ? getOfficerStudentIds(roster) : new Set<number>();
  const seen = new Set<number>();
  const out: number[] = [];
  for (const id of activeStudentIds) {
    if (!excluded.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function getUnassignedStudentIds(
  roster: CleaningDutyRoster,
  activeStudentIds: readonly number[]
): number[] {
  const inSlots = getSlotAssignedStudentIds(roster);
  return getEligibleSweepingStudentIds(roster, activeStudentIds).filter((id) => !inSlots.has(id));
}

export function getActiveCells(
  roster: CleaningDutyRoster
): Array<{ session: DutySession; day: DutyWeekday }> {
  const cells: Array<{ session: DutySession; day: DutyWeekday }> = [];
  for (const session of DUTY_SESSIONS) {
    for (const day of sortWeekdays(roster.activeDays[session])) {
      cells.push({ session, day });
    }
  }
  return cells;
}

export function getDisplayedWeekdays(roster: CleaningDutyRoster): DutyWeekday[] {
  const hasSaturday =
    roster.activeDays.morning.includes('sat') || roster.activeDays.afternoon.includes('sat');
  return hasSaturday ? [...DUTY_WEEKDAYS] : [...DEFAULT_MORNING_DAYS];
}

function stripFromSlots(roster: CleaningDutyRoster, studentId: number): void {
  for (const session of DUTY_SESSIONS) {
    for (const day of DUTY_WEEKDAYS) {
      const list = roster.slots[session]?.[day];
      if (list) {
        roster.slots[session][day] = list.filter((id) => id !== studentId);
      }
    }
  }
}

export function setActiveDays(
  roster: CleaningDutyRoster,
  session: DutySession,
  days: readonly DutyWeekday[]
): CleaningDutyRoster {
  const next = cloneRoster(roster);
  const sorted = sortWeekdays(days);
  const allowed = new Set(sorted);
  next.activeDays[session] = sorted;
  const nextSessionSlots: Partial<Record<DutyWeekday, number[]>> = {};
  for (const day of sorted) {
    nextSessionSlots[day] = next.slots[session]?.[day] ?? [];
  }
  for (const day of DUTY_WEEKDAYS) {
    if (!allowed.has(day)) {
      delete nextSessionSlots[day];
    }
  }
  next.slots[session] = nextSessionSlots;
  return next;
}

export function toggleActiveDay(
  roster: CleaningDutyRoster,
  session: DutySession,
  day: DutyWeekday
): CleaningDutyRoster {
  const current = roster.activeDays[session];
  const exists = current.includes(day);
  const nextDays = exists ? current.filter((d) => d !== day) : [...current, day];
  return setActiveDays(roster, session, nextDays);
}

export function setExcludeOfficers(
  roster: CleaningDutyRoster,
  excludeOfficers: boolean
): CleaningDutyRoster {
  const next = cloneRoster(roster);
  next.excludeOfficers = excludeOfficers;
  if (excludeOfficers) {
    const officerIds = getOfficerStudentIds(next);
    for (const id of officerIds) {
      stripFromSlots(next, id);
    }
  }
  return next;
}

export function updateOfficer(
  roster: CleaningDutyRoster,
  index: number,
  patch: Partial<CleaningDutyOfficer>
): CleaningDutyRoster {
  if (index < 0 || index >= roster.officers.length) return roster;
  const next = cloneRoster(roster);
  const target = next.officers[index]!;

  if (patch.roleLabel !== undefined) target.roleLabel = patch.roleLabel;
  if (patch.dutyLabel !== undefined) target.dutyLabel = patch.dutyLabel;

  if (patch.studentId !== undefined) {
    const newId = patch.studentId;
    if (newId !== null) {
      for (let i = 0; i < next.officers.length; i++) {
        if (i !== index && next.officers[i]!.studentId === newId) {
          next.officers[i]!.studentId = null;
        }
      }
      if (next.excludeOfficers) {
        stripFromSlots(next, newId);
      }
    }
    target.studentId = newId;
  }

  return next;
}

export function assignStudentToSlot(
  roster: CleaningDutyRoster,
  studentId: number,
  session: DutySession,
  day: DutyWeekday,
  insertIndex?: number
): CleaningDutyRoster {
  if (!roster.activeDays[session].includes(day)) return roster;
  if (roster.excludeOfficers && getOfficerStudentIds(roster).has(studentId)) {
    return roster;
  }
  const next = cloneRoster(roster);
  stripFromSlots(next, studentId);
  const list = next.slots[session][day] ?? [];
  if (insertIndex === undefined) {
    list.push(studentId);
  } else {
    const clamped = Math.max(0, Math.min(list.length, insertIndex));
    list.splice(clamped, 0, studentId);
  }
  next.slots[session][day] = list;
  return next;
}

export function removeStudentFromSlot(
  roster: CleaningDutyRoster,
  studentId: number
): CleaningDutyRoster {
  const next = cloneRoster(roster);
  stripFromSlots(next, studentId);
  return next;
}

export function moveStudent(
  roster: CleaningDutyRoster,
  studentId: number,
  targetSession: DutySession,
  targetDay: DutyWeekday,
  targetIndex?: number
): CleaningDutyRoster {
  return assignStudentToSlot(roster, studentId, targetSession, targetDay, targetIndex);
}

export function clearRoster(roster: CleaningDutyRoster): CleaningDutyRoster {
  const next = cloneRoster(roster);
  for (const session of DUTY_SESSIONS) {
    const cleared: Partial<Record<DutyWeekday, number[]>> = {};
    for (const day of sortWeekdays(next.activeDays[session])) {
      cleared[day] = [];
    }
    next.slots[session] = cleared;
  }
  return next;
}

function orderPoolForDistribution(
  pool: readonly number[],
  rng: () => number,
  balanceGender: boolean,
  genderById?: ReadonlyMap<number, 'ប្រុស' | 'ស្រី'>
): number[] {
  if (!balanceGender || !genderById) {
    return shuffleIds(pool, rng);
  }
  const boys: number[] = [];
  const girls: number[] = [];
  const other: number[] = [];
  for (const id of pool) {
    const g = genderById.get(id);
    if (g === 'ប្រុស') boys.push(id);
    else if (g === 'ស្រី') girls.push(id);
    else other.push(id);
  }
  // Placing all shuffled boys round-robin followed by all shuffled girls guarantees
  // boy count and girl count each differ by at most 1 across all cells, while total cell
  // counts also differ by at most 1.
  return [...shuffleIds(boys, rng), ...shuffleIds(girls, rng), ...shuffleIds(other, rng)];
}

function distributeRoundRobin(
  orderedIds: readonly number[],
  cells: ReadonlyArray<{ session: DutySession; day: DutyWeekday }>,
  slots: CleaningDutyRoster['slots']
): void {
  if (cells.length === 0) return;
  orderedIds.forEach((studentId, idx) => {
    const cell = cells[idx % cells.length]!;
    const arr = slots[cell.session][cell.day] ?? [];
    arr.push(studentId);
    slots[cell.session][cell.day] = arr;
  });
}

/**
 * Randomly distributes eligible students across all active (session, day) cells.
 *
 * - `mode === 'even'` (default): spreads students as evenly as possible over all active
 *   cells, morning first then afternoon (sizes differ by at most 1).
 * - `mode === 'morningFirst'`: fills morning days up to `maxPerMorningDay` each (evenly
 *   across morning days), then spreads remaining students evenly across active afternoon days.
 *   If no afternoon days are active, all students are spread evenly across morning days.
 */
export function randomizeCleaningDuty(
  roster: CleaningDutyRoster,
  studentIds: readonly number[],
  rngOrOptions?: (() => number) | RandomizeCleaningDutyOptions
): CleaningDutyRoster {
  const options: RandomizeCleaningDutyOptions =
    typeof rngOrOptions === 'function' ? { rng: rngOrOptions } : (rngOrOptions ?? {});
  const rng = options.rng ?? Math.random;
  const mode: CleaningDutyFillMode = options.mode ?? 'even';
  const balanceGender = Boolean(options.balanceGender && options.genderById);
  const genderById = options.genderById;
  const maxPerMorningDay = Math.max(
    1,
    Math.round(
      Number.isFinite(options.maxPerMorningDay)
        ? (options.maxPerMorningDay as number)
        : DEFAULT_MAX_PER_MORNING_DAY
    )
  );

  const next = clearRoster(roster);
  const morningCells = sortWeekdays(next.activeDays.morning).map((day) => ({
    session: 'morning' as const,
    day,
  }));
  const afternoonCells = sortWeekdays(next.activeDays.afternoon).map((day) => ({
    session: 'afternoon' as const,
    day,
  }));
  const allCells = [...morningCells, ...afternoonCells];
  if (allCells.length === 0) return next;

  const eligible = getEligibleSweepingStudentIds(next, studentIds);
  if (eligible.length === 0) return next;

  if (mode === 'morningFirst' && morningCells.length > 0 && afternoonCells.length > 0) {
    const morningTarget = Math.min(eligible.length, morningCells.length * maxPerMorningDay);
    if (balanceGender && genderById) {
      const boys = shuffleIds(
        eligible.filter((id) => genderById.get(id) === 'ប្រុស'),
        rng
      );
      const girls = shuffleIds(
        eligible.filter((id) => genderById.get(id) === 'ស្រី'),
        rng
      );
      const other = shuffleIds(
        eligible.filter((id) => {
          const g = genderById.get(id);
          return g !== 'ប្រុស' && g !== 'ស្រី';
        }),
        rng
      );
      const idealBoysMorning = Math.round((boys.length * morningTarget) / eligible.length);
      const boysForMorning = Math.min(boys.length, Math.max(0, Math.min(morningTarget, idealBoysMorning)));
      const girlsForMorning = Math.min(girls.length, morningTarget - boysForMorning);
      const otherForMorning = Math.min(other.length, morningTarget - boysForMorning - girlsForMorning);

      const morningPool = [
        ...boys.slice(0, boysForMorning),
        ...girls.slice(0, girlsForMorning),
        ...other.slice(0, otherForMorning),
      ];
      const afternoonPool = [
        ...boys.slice(boysForMorning),
        ...girls.slice(girlsForMorning),
        ...other.slice(otherForMorning),
      ];
      // Fill any shortfall if rounding left room in morning
      while (morningPool.length < morningTarget && afternoonPool.length > 0) {
        morningPool.push(afternoonPool.shift()!);
      }
      distributeRoundRobin(morningPool, morningCells, next.slots);
      distributeRoundRobin(afternoonPool, afternoonCells, next.slots);
      return next;
    }

    const shuffled = shuffleIds(eligible, rng);
    const morningPool = shuffled.slice(0, morningTarget);
    const afternoonPool = shuffled.slice(morningTarget);
    distributeRoundRobin(morningPool, morningCells, next.slots);
    distributeRoundRobin(afternoonPool, afternoonCells, next.slots);
    return next;
  }

  const ordered = orderPoolForDistribution(eligible, rng, balanceGender, genderById);
  distributeRoundRobin(ordered, allCells, next.slots);
  return next;
}

/** Remaps student IDs inside a CleaningDutyRoster (used when restoring backups with new IDs). */
export function remapCleaningDutyStudentIds(
  roster: CleaningDutyRoster,
  studentIdMap: Map<number, number>
): CleaningDutyRoster {
  const mapId = (id: number | null | undefined): number | null => {
    if (typeof id !== 'number') return null;
    return studentIdMap.get(id) ?? id;
  };

  const remapSession = (
    src: Partial<Record<DutyWeekday, number[]>> | undefined
  ): Partial<Record<DutyWeekday, number[]>> => {
    const out: Partial<Record<DutyWeekday, number[]>> = {};
    if (!src) return out;
    for (const day of DUTY_WEEKDAYS) {
      const list = src[day];
      if (Array.isArray(list)) {
        out[day] = list
          .map((id) => studentIdMap.get(id) ?? id)
          .filter((id): id is number => typeof id === 'number');
      }
    }
    return out;
  };

  return {
    activeDays: {
      morning: sortWeekdays(roster.activeDays?.morning ?? []),
      afternoon: sortWeekdays(roster.activeDays?.afternoon ?? []),
    },
    slots: {
      morning: remapSession(roster.slots?.morning),
      afternoon: remapSession(roster.slots?.afternoon),
    },
    officers: (roster.officers ?? []).map((o) => ({
      studentId: mapId(o.studentId),
      roleLabel: o.roleLabel,
      dutyLabel: o.dutyLabel,
    })),
    excludeOfficers: Boolean(roster.excludeOfficers),
  };
}
