import type { BranchCommittee, BranchSubGroup } from '../types/domain';

export const DEFAULT_SUB_BRANCH_COUNT = 6;
export const MIN_SUB_BRANCH_COUNT = 2;
export const MAX_SUB_BRANCH_COUNT = 8;

export type TopCommitteeRole = 'president' | 'vicePresident1' | 'vicePresident2';
export type SubBranchRole = 'leader' | 'deputy' | 'member';

export function clampSubBranchCount(count: number): number {
  if (!Number.isFinite(count)) return DEFAULT_SUB_BRANCH_COUNT;
  return Math.min(MAX_SUB_BRANCH_COUNT, Math.max(MIN_SUB_BRANCH_COUNT, Math.round(count)));
}

export function createEmptySubGroup(): BranchSubGroup {
  return { leaderId: null, deputyId: null, memberIds: [] };
}

export function createEmptyBranchCommittee(
  subBranchCount: number = DEFAULT_SUB_BRANCH_COUNT
): BranchCommittee {
  const safeCount = clampSubBranchCount(subBranchCount);
  return {
    presidentId: null,
    vicePresident1Id: null,
    vicePresident2Id: null,
    subBranches: Array.from({ length: safeCount }, () => createEmptySubGroup()),
  };
}

function cloneCommittee(committee: BranchCommittee): BranchCommittee {
  return {
    presidentId: committee.presidentId ?? null,
    vicePresident1Id: committee.vicePresident1Id ?? null,
    vicePresident2Id: committee.vicePresident2Id ?? null,
    subBranches: committee.subBranches.map((g) => ({
      leaderId: g.leaderId ?? null,
      deputyId: g.deputyId ?? null,
      memberIds: [...g.memberIds],
    })),
  };
}

/**
 * Normalizes a saved BranchCommittee against the current list of active student IDs:
 * - Ensures `subBranches` has a valid length (default 6, clamped 2..8)
 * - Drops any student ID that is no longer active in the class
 * - Guarantees each student ID appears at most once across the entire structure
 */
export function normalizeBranchCommittee(
  raw: BranchCommittee | undefined | null,
  activeStudentIds: readonly number[],
  fallbackGroupCount: number = DEFAULT_SUB_BRANCH_COUNT
): BranchCommittee {
  const activeSet = new Set(activeStudentIds);
  const seen = new Set<number>();

  const claim = (id: number | null | undefined): number | null => {
    if (typeof id !== 'number' || !activeSet.has(id) || seen.has(id)) {
      return null;
    }
    seen.add(id);
    return id;
  };

  const presidentId = claim(raw?.presidentId);
  const vicePresident1Id = claim(raw?.vicePresident1Id);
  const vicePresident2Id = claim(raw?.vicePresident2Id);

  const rawGroups = Array.isArray(raw?.subBranches) ? raw.subBranches : [];
  const targetCount = clampSubBranchCount(
    rawGroups.length > 0 ? rawGroups.length : fallbackGroupCount
  );

  const subBranches: BranchSubGroup[] = Array.from({ length: targetCount }, (_, i) => {
    const src = rawGroups[i];
    if (!src) return createEmptySubGroup();
    const leaderId = claim(src.leaderId);
    const deputyId = claim(src.deputyId);
    const memberIds: number[] = [];
    if (Array.isArray(src.memberIds)) {
      for (const mId of src.memberIds) {
        const claimed = claim(mId);
        if (claimed !== null) memberIds.push(claimed);
      }
    }
    return { leaderId, deputyId, memberIds };
  });

  return {
    presidentId,
    vicePresident1Id,
    vicePresident2Id,
    subBranches,
  };
}

/** Removes `studentId` from every slot in the committee (top 3 and all sub-branches). */
export function stripStudentFromCommittee(
  committee: BranchCommittee,
  studentId: number
): BranchCommittee {
  const next = cloneCommittee(committee);
  if (next.presidentId === studentId) next.presidentId = null;
  if (next.vicePresident1Id === studentId) next.vicePresident1Id = null;
  if (next.vicePresident2Id === studentId) next.vicePresident2Id = null;
  for (const g of next.subBranches) {
    if (g.leaderId === studentId) g.leaderId = null;
    if (g.deputyId === studentId) g.deputyId = null;
    g.memberIds = g.memberIds.filter((id) => id !== studentId);
  }
  return next;
}

/**
 * Assigns (or clears with `null`) one of the 3 top leadership roles chosen by the teacher.
 * If the chosen student was previously in another top role or a sub-branch, they are moved
 * cleanly without duplicating anyone.
 */
export function assignTopRole(
  committee: BranchCommittee,
  role: TopCommitteeRole,
  studentId: number | null
): BranchCommittee {
  let next = cloneCommittee(committee);
  if (studentId !== null) {
    next = stripStudentFromCommittee(next, studentId);
  }
  if (role === 'president') next.presidentId = studentId;
  else if (role === 'vicePresident1') next.vicePresident1Id = studentId;
  else next.vicePresident2Id = studentId;
  return next;
}

/** Returns all student IDs currently assigned to any slot (top 3 or sub-branches). */
export function getAssignedStudentIds(committee: BranchCommittee): Set<number> {
  const assigned = new Set<number>();
  if (committee.presidentId !== null) assigned.add(committee.presidentId);
  if (committee.vicePresident1Id !== null) assigned.add(committee.vicePresident1Id);
  if (committee.vicePresident2Id !== null) assigned.add(committee.vicePresident2Id);
  for (const g of committee.subBranches) {
    if (g.leaderId !== null) assigned.add(g.leaderId);
    if (g.deputyId !== null) assigned.add(g.deputyId);
    for (const id of g.memberIds) assigned.add(id);
  }
  return assigned;
}

/** Returns active student IDs (preserving class order) that are not yet assigned anywhere. */
export function getUnassignedStudentIds(
  committee: BranchCommittee,
  activeStudentIds: readonly number[]
): number[] {
  const assigned = getAssignedStudentIds(committee);
  return activeStudentIds.filter((id) => !assigned.has(id));
}

/** Fisher-Yates shuffle returning a new array. */
export function shuffleIds(
  ids: readonly number[],
  rng: () => number = Math.random
): number[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/**
 * Randomly distributes students across the sub-branches (`អនុសាខា`), keeping the
 * teacher-chosen President and 2 Vice-Presidents intact.
 *
 * - `mode === 'all'`: clears all sub-branches and randomly distributes ALL remaining
 *   active students (excluding top 3) evenly across the sub-branches, setting the 1st
 *   student in each group as `ប្រធាន`, 2nd as `អនុប្រធាន`, and the rest as `សមាជិក`.
 * - `mode === 'unassignedOnly'`: keeps existing sub-branch placements and randomly places
 *   only currently unassigned active students into the sub-branches (balancing group sizes,
 *   filling empty `ប្រធាន` / `អនុប្រធាន` slots first).
 */
export function randomizeSubBranches(
  committee: BranchCommittee,
  activeStudentIds: readonly number[],
  options?: {
    mode?: 'all' | 'unassignedOnly';
    rng?: () => number;
  }
): BranchCommittee {
  const mode = options?.mode ?? 'all';
  const rng = options?.rng ?? Math.random;
  const activeSet = new Set(activeStudentIds);

  const next = cloneCommittee(committee);
  if (next.subBranches.length === 0) {
    next.subBranches = Array.from({ length: DEFAULT_SUB_BRANCH_COUNT }, () =>
      createEmptySubGroup()
    );
  }

  const top3 = new Set<number>();
  if (next.presidentId !== null && activeSet.has(next.presidentId)) top3.add(next.presidentId);
  if (next.vicePresident1Id !== null && activeSet.has(next.vicePresident1Id)) {
    top3.add(next.vicePresident1Id);
  }
  if (next.vicePresident2Id !== null && activeSet.has(next.vicePresident2Id)) {
    top3.add(next.vicePresident2Id);
  }

  if (mode === 'all') {
    next.subBranches = next.subBranches.map(() => createEmptySubGroup());
    const pool = shuffleIds(
      activeStudentIds.filter((id) => !top3.has(id)),
      rng
    );
    const groupCount = next.subBranches.length;
    pool.forEach((studentId, index) => {
      const group = next.subBranches[index % groupCount]!;
      if (group.leaderId === null) {
        group.leaderId = studentId;
      } else if (group.deputyId === null) {
        group.deputyId = studentId;
      } else {
        group.memberIds.push(studentId);
      }
    });
    return next;
  }

  // unassignedOnly: balance into smallest groups first
  const unassigned = shuffleIds(getUnassignedStudentIds(next, activeStudentIds), rng);
  const groupTotalSize = (g: BranchSubGroup) =>
    (g.leaderId !== null ? 1 : 0) + (g.deputyId !== null ? 1 : 0) + g.memberIds.length;

  for (const studentId of unassigned) {
    let targetIdx = 0;
    let minSize = Infinity;
    for (let i = 0; i < next.subBranches.length; i++) {
      const size = groupTotalSize(next.subBranches[i]!);
      if (size < minSize) {
        minSize = size;
        targetIdx = i;
      }
    }
    const target = next.subBranches[targetIdx]!;
    if (target.leaderId === null) {
      target.leaderId = studentId;
    } else if (target.deputyId === null) {
      target.deputyId = studentId;
    } else {
      target.memberIds.push(studentId);
    }
  }

  return next;
}

/**
 * Manually assigns a student to a specific sub-branch and role (`leader`, `deputy`, `member`).
 * - Removes the student from any previous slot first (never duplicates).
 * - When replacing an existing `leader` or `deputy` in the target sub-branch:
 *   - If the student was already in the SAME group (e.g., promoting a member or swapping leader/deputy),
 *     the displaced holder moves smoothly to the student's old role (or becomes a `member`) so no one is lost.
 *   - If the student came from outside, the displaced holder moves down to `memberIds` instead of being lost.
 */
export function assignStudentToSubBranch(
  committee: BranchCommittee,
  studentId: number,
  groupIndex: number,
  role: SubBranchRole
): BranchCommittee {
  if (groupIndex < 0 || groupIndex >= committee.subBranches.length) {
    return committee;
  }

  // Remember previous role inside the target group (for clean swaps)
  const targetBefore = committee.subBranches[groupIndex]!;
  let prevRoleInSameGroup: SubBranchRole | null = null;
  if (targetBefore.leaderId === studentId) prevRoleInSameGroup = 'leader';
  else if (targetBefore.deputyId === studentId) prevRoleInSameGroup = 'deputy';
  else if (targetBefore.memberIds.includes(studentId)) prevRoleInSameGroup = 'member';

  const next = stripStudentFromCommittee(committee, studentId);
  const group = next.subBranches[groupIndex]!;

  if (role === 'leader') {
    const displaced = group.leaderId;
    group.leaderId = studentId;
    if (displaced !== null) {
      if (prevRoleInSameGroup === 'deputy' && group.deputyId === null) {
        group.deputyId = displaced;
      } else {
        group.memberIds.unshift(displaced);
      }
    }
  } else if (role === 'deputy') {
    const displaced = group.deputyId;
    group.deputyId = studentId;
    if (displaced !== null) {
      if (prevRoleInSameGroup === 'leader' && group.leaderId === null) {
        group.leaderId = displaced;
      } else {
        group.memberIds.unshift(displaced);
      }
    }
  } else {
    group.memberIds.push(studentId);
  }

  return next;
}

/** Removes a student from any sub-branch (leaving them unassigned). */
export function removeStudentFromSubBranch(
  committee: BranchCommittee,
  studentId: number
): BranchCommittee {
  const next = cloneCommittee(committee);
  for (const g of next.subBranches) {
    if (g.leaderId === studentId) g.leaderId = null;
    if (g.deputyId === studentId) g.deputyId = null;
    g.memberIds = g.memberIds.filter((id) => id !== studentId);
  }
  return next;
}

/** Clears all sub-branches while keeping the top 3 leaders and group count. */
export function clearSubBranches(committee: BranchCommittee): BranchCommittee {
  return {
    presidentId: committee.presidentId,
    vicePresident1Id: committee.vicePresident1Id,
    vicePresident2Id: committee.vicePresident2Id,
    subBranches: committee.subBranches.map(() => createEmptySubGroup()),
  };
}

/** Resizes the number of sub-branches (2..8), preserving existing groups up to the new count. */
export function resizeSubBranches(
  committee: BranchCommittee,
  newCount: number
): BranchCommittee {
  const safeCount = clampSubBranchCount(newCount);
  const next = cloneCommittee(committee);
  if (safeCount === next.subBranches.length) return next;
  if (safeCount > next.subBranches.length) {
    while (next.subBranches.length < safeCount) {
      next.subBranches.push(createEmptySubGroup());
    }
    return next;
  }
  next.subBranches = next.subBranches.slice(0, safeCount);
  return next;
}

/** Remaps student IDs inside a BranchCommittee (used when restoring backups with new IDs). */
export function remapBranchCommitteeStudentIds(
  committee: BranchCommittee,
  studentIdMap: Map<number, number>
): BranchCommittee {
  const mapId = (id: number | null | undefined): number | null => {
    if (typeof id !== 'number') return null;
    return studentIdMap.get(id) ?? id;
  };
  return {
    presidentId: mapId(committee.presidentId),
    vicePresident1Id: mapId(committee.vicePresident1Id),
    vicePresident2Id: mapId(committee.vicePresident2Id),
    subBranches: (committee.subBranches ?? []).map((g) => ({
      leaderId: mapId(g.leaderId),
      deputyId: mapId(g.deputyId),
      memberIds: (g.memberIds ?? [])
        .map((id) => studentIdMap.get(id) ?? id)
        .filter((id): id is number => typeof id === 'number'),
    })),
  };
}
