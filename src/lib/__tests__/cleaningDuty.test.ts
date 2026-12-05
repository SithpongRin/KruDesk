import { describe, it, expect } from 'vitest';
import {
  assignStudentToSlot,
  clearRoster,
  createEmptyCleaningDuty,
  getDisplayedWeekdays,
  getSlotAssignedStudentIds,
  getUnassignedStudentIds,
  moveStudent,
  normalizeCleaningDuty,
  randomizeCleaningDuty,
  remapCleaningDutyStudentIds,
  removeStudentFromSlot,
  setActiveDays,
  setExcludeOfficers,
  toggleActiveDay,
  updateOfficer,
} from '../cleaningDuty';
import { buildClassDocEntry } from '../../services/sync/syncCodec';
import type { BranchCommittee, SchoolClass } from '../../types/domain';

function makeSeededRng(seedStart: number): () => number {
  let seed = seedStart;
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe('cleaningDuty logic', () => {
  const ids39 = Array.from({ length: 39 }, (_, i) => i + 1); // 1..39

  it('creates default roster with morning Mon–Fri, empty afternoon, and prefilled officers from branchCommittee', () => {
    const bc: BranchCommittee = {
      presidentId: 1,
      vicePresident1Id: 2,
      vicePresident2Id: 3,
      subBranches: [],
    };
    const roster = createEmptyCleaningDuty(bc);
    expect(roster.activeDays.morning).toEqual(['mon', 'tue', 'wed', 'thu', 'fri']);
    expect(roster.activeDays.afternoon).toEqual([]);
    expect(roster.excludeOfficers).toBe(true);
    expect(roster.officers).toEqual([
      { studentId: 1, roleLabel: 'ប្រធានថ្នាក់', dutyLabel: 'ទទួលបន្ទុក ក្តារខៀន' },
      { studentId: 2, roleLabel: 'អនុប្រធានទី១', dutyLabel: 'ទទួលបន្ទុក វិន័យ សណ្តាប់ធ្នាប់' },
      { studentId: 3, roleLabel: 'អនុប្រធានទី២', dutyLabel: 'ទទួលបន្ទុក អនាម័យ' },
    ]);
  });

  it('distributes 39 - 3 = 36 students evenly across 7 active cells (5 morning + 2 afternoon) with no duplicates', () => {
    let roster = createEmptyCleaningDuty({
      presidentId: 1,
      vicePresident1Id: 2,
      vicePresident2Id: 3,
      subBranches: [],
    });
    roster = setActiveDays(roster, 'afternoon', ['tue', 'wed']);

    const randomized = randomizeCleaningDuty(roster, ids39, makeSeededRng(42));

    const morningCounts = roster.activeDays.morning.map(
      (d) => randomized.slots.morning[d]?.length ?? 0
    );
    const afternoonCounts = roster.activeDays.afternoon.map(
      (d) => randomized.slots.afternoon[d]?.length ?? 0
    );
    const allCounts = [...morningCounts, ...afternoonCounts];
    expect(allCounts).toHaveLength(7);
    expect(allCounts.reduce((a, b) => a + b, 0)).toBe(36);
    expect(Math.max(...allCounts) - Math.min(...allCounts)).toBeLessThanOrEqual(1);
    expect(allCounts.filter((c) => c === 5)).toHaveLength(6);
    expect(allCounts.filter((c) => c === 6)).toHaveLength(1);

    // No duplicates & officers excluded
    const allPlaced = [
      ...roster.activeDays.morning.flatMap((d) => randomized.slots.morning[d] ?? []),
      ...roster.activeDays.afternoon.flatMap((d) => randomized.slots.afternoon[d] ?? []),
    ];
    expect(allPlaced).toHaveLength(36);
    expect(new Set(allPlaced).size).toBe(36);
    expect(allPlaced).not.toContain(1);
    expect(allPlaced).not.toContain(2);
    expect(allPlaced).not.toContain(3);
    expect(getUnassignedStudentIds(randomized, ids39)).toEqual([]);
  });

  it('supports morningFirst mode (5x5 = 25 morning, 11 afternoon split 6 and 5)', () => {
    let roster = createEmptyCleaningDuty({
      presidentId: 1,
      vicePresident1Id: 2,
      vicePresident2Id: 3,
      subBranches: [],
    });
    roster = setActiveDays(roster, 'afternoon', ['tue', 'wed']);

    const randomized = randomizeCleaningDuty(roster, ids39, {
      mode: 'morningFirst',
      maxPerMorningDay: 5,
      rng: makeSeededRng(7),
    });

    const morningCounts = roster.activeDays.morning.map(
      (d) => randomized.slots.morning[d]?.length ?? 0
    );
    const afternoonCounts = roster.activeDays.afternoon.map(
      (d) => randomized.slots.afternoon[d]?.length ?? 0
    );
    expect(morningCounts).toEqual([5, 5, 5, 5, 5]);
    expect(afternoonCounts).toEqual([6, 5]);

    const assigned = getSlotAssignedStudentIds(randomized);
    expect(assigned.size).toBe(36);
    expect(assigned.has(1)).toBe(false);
    expect(assigned.has(2)).toBe(false);
    expect(assigned.has(3)).toBe(false);
  });

  it('includes officers in sweeping slots when excludeOfficers is false', () => {
    let roster = createEmptyCleaningDuty({
      presidentId: 1,
      vicePresident1Id: 2,
      vicePresident2Id: 3,
      subBranches: [],
    });
    roster = setExcludeOfficers(roster, false);

    const randomized = randomizeCleaningDuty(roster, ids39, makeSeededRng(99));
    const assigned = getSlotAssignedStudentIds(randomized);
    expect(assigned.size).toBe(39);
    expect(assigned.has(1)).toBe(true);
    expect(assigned.has(2)).toBe(true);
    expect(assigned.has(3)).toBe(true);
  });

  it('balances boys and girls per cell when balanceGender is enabled', () => {
    let roster = createEmptyCleaningDuty({
      presidentId: 1,
      vicePresident1Id: 2,
      vicePresident2Id: 3,
      subBranches: [],
    });
    roster = setActiveDays(roster, 'afternoon', ['tue', 'wed']);

    const genderById = new Map<number, 'ប្រុស' | 'ស្រី'>();
    ids39.forEach((id, idx) => genderById.set(id, idx % 2 === 0 ? 'ប្រុស' : 'ស្រី'));

    const randomized = randomizeCleaningDuty(roster, ids39, {
      mode: 'even',
      balanceGender: true,
      genderById,
      rng: makeSeededRng(123),
    });

    const boyCounts = [
      ...roster.activeDays.morning.map(
        (d) => (randomized.slots.morning[d] ?? []).filter((id) => genderById.get(id) === 'ប្រុស').length
      ),
      ...roster.activeDays.afternoon.map(
        (d) => (randomized.slots.afternoon[d] ?? []).filter((id) => genderById.get(id) === 'ប្រុស').length
      ),
    ];
    expect(Math.max(...boyCounts) - Math.min(...boyCounts)).toBeLessThanOrEqual(1);
  });

  it('normalizes deleted student IDs, inactive days, duplicate IDs, and excluded officers', () => {
    const activeIds = [1, 2, 3, 4, 5, 6];
    const normalized = normalizeCleaningDuty(
      {
        activeDays: {
          morning: ['wed', 'mon'], // unsorted
          afternoon: ['tue'],
        },
        slots: {
          morning: {
            mon: [1, 4, 4, 999], // 1 is officer, 4 duplicated, 999 deleted
            tue: [5], // inactive day -> must be dropped
            wed: [4, 5], // 4 already claimed in mon -> dropped
          },
          afternoon: {
            tue: [6, 998], // 998 deleted
            fri: [3], // inactive day -> dropped
          },
        },
        officers: [
          { studentId: 1, roleLabel: 'ប្រធានថ្នាក់', dutyLabel: 'ក្តារខៀន' },
          { studentId: 999, roleLabel: 'អនុប្រធានទី១', dutyLabel: 'វិន័យ' }, // deleted
          { studentId: 1, roleLabel: 'អនុប្រធានទី២', dutyLabel: 'អនាម័យ' }, // duplicated officer
        ],
        excludeOfficers: true,
      },
      activeIds
    );

    expect(normalized.activeDays.morning).toEqual(['mon', 'wed']);
    expect(normalized.activeDays.afternoon).toEqual(['tue']);
    expect(normalized.officers[0]?.studentId).toBe(1);
    expect(normalized.officers[1]?.studentId).toBeNull();
    expect(normalized.officers[2]?.studentId).toBeNull();
    expect(normalized.slots.morning.mon).toEqual([4]);
    expect(normalized.slots.morning.tue).toBeUndefined();
    expect(normalized.slots.morning.wed).toEqual([5]);
    expect(normalized.slots.afternoon.tue).toEqual([6]);
    expect(normalized.slots.afternoon.fri).toBeUndefined();
  });

  it('supports assign, remove, move/reorder, toggle day, clearRoster, and Saturday column detection', () => {
    let roster = createEmptyCleaningDuty();
    expect(getDisplayedWeekdays(roster)).toEqual(['mon', 'tue', 'wed', 'thu', 'fri']);

    roster = toggleActiveDay(roster, 'afternoon', 'sat');
    expect(getDisplayedWeekdays(roster)).toEqual(['mon', 'tue', 'wed', 'thu', 'fri', 'sat']);

    roster = assignStudentToSlot(roster, 10, 'morning', 'mon');
    roster = assignStudentToSlot(roster, 11, 'morning', 'mon');
    roster = assignStudentToSlot(roster, 12, 'morning', 'mon');
    expect(roster.slots.morning.mon).toEqual([10, 11, 12]);

    // Reorder inside same day: move 10 to index 2
    roster = moveStudent(roster, 10, 'morning', 'mon', 2);
    expect(roster.slots.morning.mon).toEqual([11, 12, 10]);

    // Move across sessions to afternoon sat
    roster = moveStudent(roster, 12, 'afternoon', 'sat');
    expect(roster.slots.morning.mon).toEqual([11, 10]);
    expect(roster.slots.afternoon.sat).toEqual([12]);

    // Remove student from slot
    roster = removeStudentFromSlot(roster, 11);
    expect(roster.slots.morning.mon).toEqual([10]);

    // Update officer strips them from slot when excludeOfficers is true
    roster = updateOfficer(roster, 0, { studentId: 10 });
    expect(roster.officers[0]?.studentId).toBe(10);
    expect(roster.slots.morning.mon).toEqual([]);

    // Clear keeps activeDays and officers
    const cleared = clearRoster(roster);
    expect(cleared.officers[0]?.studentId).toBe(10);
    expect(cleared.activeDays.afternoon).toEqual(['sat']);
    expect(cleared.slots.afternoon.sat).toEqual([]);
  });

  it('remaps student IDs for backup restore and preserves cleaningDuty in syncCodec', () => {
    let roster = createEmptyCleaningDuty({
      presidentId: 1,
      vicePresident1Id: 2,
      vicePresident2Id: null,
      subBranches: [],
    });
    roster = setActiveDays(roster, 'afternoon', ['tue']);
    roster = assignStudentToSlot(roster, 4, 'morning', 'mon');
    roster = assignStudentToSlot(roster, 5, 'afternoon', 'tue');

    const idMap = new Map<number, number>([
      [1, 101],
      [2, 102],
      [4, 104],
      [5, 105],
    ]);
    const remapped = remapCleaningDutyStudentIds(roster, idMap);
    expect(remapped.officers[0]?.studentId).toBe(101);
    expect(remapped.officers[1]?.studentId).toBe(102);
    expect(remapped.officers[2]?.studentId).toBeNull();
    expect(remapped.slots.morning.mon).toEqual([104]);
    expect(remapped.slots.afternoon.tue).toEqual([105]);

    const cls: SchoolClass & { id: number } = {
      id: 7,
      name: '៨A',
      gradeLevel: 8,
      academicYear: '2026-2027',
      color: '#0071e3',
      subjects: [],
      cleaningDuty: remapped,
      createdAt: 1000,
    };
    const synced = buildClassDocEntry(cls);
    expect(synced.value.cleaningDuty).toEqual(remapped);
  });
});
