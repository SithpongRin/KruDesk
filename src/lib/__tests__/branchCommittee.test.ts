import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SUB_BRANCH_COUNT,
  assignStudentToSubBranch,
  assignTopRole,
  clearSubBranches,
  createEmptyBranchCommittee,
  getAssignedStudentIds,
  getUnassignedStudentIds,
  normalizeBranchCommittee,
  randomizeSubBranches,
  remapBranchCommitteeStudentIds,
  removeStudentFromSubBranch,
  resizeSubBranches,
} from '../branchCommittee';

describe('branchCommittee logic', () => {
  const activeIds = Array.from({ length: 27 }, (_, i) => i + 1); // 1..27

  it('normalizes missing or stale student IDs and defaults to 6 sub-branches', () => {
    const normalized = normalizeBranchCommittee(
      {
        presidentId: 1,
        vicePresident1Id: 2,
        vicePresident2Id: 999, // inactive/missing
        subBranches: [
          { leaderId: 1, deputyId: 3, memberIds: [4, 4, 998] }, // 1 duplicated from president
        ],
      },
      activeIds
    );

    expect(normalized.presidentId).toBe(1);
    expect(normalized.vicePresident1Id).toBe(2);
    expect(normalized.vicePresident2Id).toBeNull();
    expect(normalized.subBranches).toHaveLength(2);
    expect(normalized.subBranches[0]).toEqual({
      leaderId: null,
      deputyId: 3,
      memberIds: [4],
    });
    expect(normalized.subBranches[1]).toEqual({
      leaderId: null,
      deputyId: null,
      memberIds: [],
    });

    const fresh = normalizeBranchCommittee(undefined, activeIds);
    expect(fresh.subBranches).toHaveLength(DEFAULT_SUB_BRANCH_COUNT);
  });

  it('assigns top 3 roles and strips the student from any previous slot', () => {
    let c = createEmptyBranchCommittee(6);
    c = assignStudentToSubBranch(c, 5, 0, 'leader');
    c = assignTopRole(c, 'president', 5);
    expect(c.presidentId).toBe(5);
    expect(c.subBranches[0]?.leaderId).toBeNull();

    c = assignTopRole(c, 'vicePresident1', 5);
    expect(c.presidentId).toBeNull();
    expect(c.vicePresident1Id).toBe(5);
  });

  it('randomly distributes remaining students across 6 sub-branches while keeping top 3 intact', () => {
    let c = createEmptyBranchCommittee(6);
    c = assignTopRole(c, 'president', 10);
    c = assignTopRole(c, 'vicePresident1', 11);
    c = assignTopRole(c, 'vicePresident2', 12);

    // Deterministic RNG
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const randomized = randomizeSubBranches(c, activeIds, { mode: 'all', rng });

    expect(randomized.presidentId).toBe(10);
    expect(randomized.vicePresident1Id).toBe(11);
    expect(randomized.vicePresident2Id).toBe(12);

    const assigned = getAssignedStudentIds(randomized);
    expect(assigned.size).toBe(27);
    expect(getUnassignedStudentIds(randomized, activeIds)).toEqual([]);

    // 24 remaining students across 6 groups -> exactly 4 per group (1 leader + 1 deputy + 2 members)
    for (const group of randomized.subBranches) {
      expect(group.leaderId).not.toBeNull();
      expect(group.deputyId).not.toBeNull();
      expect(group.memberIds).toHaveLength(2);
      expect([group.leaderId, group.deputyId, ...group.memberIds]).not.toContain(10);
      expect([group.leaderId, group.deputyId, ...group.memberIds]).not.toContain(11);
      expect([group.leaderId, group.deputyId, ...group.memberIds]).not.toContain(12);
    }
  });

  it('supports manual assignment, role promotion swap, removal, and unassignedOnly randomization', () => {
    let c = createEmptyBranchCommittee(4);
    c = assignTopRole(c, 'president', 1);
    c = assignTopRole(c, 'vicePresident1', 2);
    c = assignTopRole(c, 'vicePresident2', 3);

    c = assignStudentToSubBranch(c, 4, 0, 'leader');
    c = assignStudentToSubBranch(c, 5, 0, 'deputy');
    c = assignStudentToSubBranch(c, 6, 0, 'member');

    // Promote member 6 to leader -> previous leader 4 moves to memberIds
    c = assignStudentToSubBranch(c, 6, 0, 'leader');
    expect(c.subBranches[0]?.leaderId).toBe(6);
    expect(c.subBranches[0]?.deputyId).toBe(5);
    expect(c.subBranches[0]?.memberIds).toEqual([4]);

    // Remove student 5 back to unassigned
    c = removeStudentFromSubBranch(c, 5);
    expect(c.subBranches[0]?.deputyId).toBeNull();
    expect(getUnassignedStudentIds(c, [1, 2, 3, 4, 5, 6, 7, 8])).toEqual([5, 7, 8]);

    // Randomize only unassigned students without disturbing group 0 leader 6
    const filled = randomizeSubBranches(c, [1, 2, 3, 4, 5, 6, 7, 8], {
      mode: 'unassignedOnly',
      rng: () => 0.1,
    });
    expect(filled.subBranches[0]?.leaderId).toBe(6);
    expect(getUnassignedStudentIds(filled, [1, 2, 3, 4, 5, 6, 7, 8])).toEqual([]);
  });

  it('clears, resizes sub-branches, and remaps student IDs for backup restore', () => {
    let c = createEmptyBranchCommittee(6);
    c = assignTopRole(c, 'president', 1);
    c = assignStudentToSubBranch(c, 4, 0, 'leader');
    c = assignStudentToSubBranch(c, 5, 5, 'member');

    const cleared = clearSubBranches(c);
    expect(cleared.presidentId).toBe(1);
    expect(cleared.subBranches.every((g) => g.leaderId === null && g.memberIds.length === 0)).toBe(true);

    const resized = resizeSubBranches(c, 4);
    expect(resized.subBranches).toHaveLength(4);
    expect(resized.subBranches[0]?.leaderId).toBe(4);

    const idMap = new Map<number, number>([
      [1, 101],
      [4, 104],
      [5, 105],
    ]);
    const remapped = remapBranchCommitteeStudentIds(c, idMap);
    expect(remapped.presidentId).toBe(101);
    expect(remapped.subBranches[0]?.leaderId).toBe(104);
    expect(remapped.subBranches[5]?.memberIds).toEqual([105]);
  });
});
