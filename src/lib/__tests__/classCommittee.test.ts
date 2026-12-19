import { describe, it, expect } from 'vitest';
import {
  addActivity,
  addMember,
  ageFromDateOfBirth,
  applyStudentToMember,
  buildCommitteeIntro,
  createDefaultCommittee,
  normalizeCommittee,
  remapCommitteeStudentIds,
  removeMember,
  toggleActivityMonth,
} from '../classCommittee';
import type { Student } from '../../types/domain';

describe('classCommittee', () => {
  it('default committee: chair, homeroom teacher, 5 members and the 7 sample activities', () => {
    const c = createDefaultCommittee();
    expect(c.members).toHaveLength(7);
    expect(c.members[0]).toMatchObject({ kind: 'parent', role: 'ប្រធាន' });
    expect(c.members[1]).toMatchObject({ kind: 'teacher', role: 'អនុប្រធាន' });
    expect(c.members.filter((m) => m.kind === 'student')).toHaveLength(3);
    expect(c.activities).toHaveLength(7);
    expect(c.activities[3].months).toEqual([3, 6, 9]);
    expect(c.activities[5].months).toHaveLength(10);
  });

  it('normalize: missing → defaults; unknown student ids dropped; chair/teacher kinds forced', () => {
    expect(normalizeCommittee(undefined, [])).toEqual(createDefaultCommittee());
    const c = createDefaultCommittee();
    c.members[4] = { ...c.members[4], studentId: 99 };
    c.members[0] = { ...c.members[0], kind: 'student' };
    const n = normalizeCommittee(c, [1]);
    expect(n.members[4].studentId).toBeNull();
    expect(n.members[0].kind).toBe('parent');
    expect(n.members[1].kind).toBe('teacher');
  });

  it('add/remove members keeps the chair and teacher and the 1–8 limit', () => {
    let c = createDefaultCommittee();
    expect(removeMember(c, 0)).toBe(c);
    expect(removeMember(c, 1)).toBe(c);
    c = removeMember(c, 6);
    expect(c.members).toHaveLength(6);
    for (let i = 0; i < 10; i++) c = addMember(c, 'parent');
    expect(c.members).toHaveLength(10);
  });

  it('toggles activity months, ignoring out-of-range ones, and adds rows', () => {
    let c = createDefaultCommittee();
    c = toggleActivityMonth(c, 6, 4);
    expect(c.activities[6].months).toEqual([4]);
    c = toggleActivityMonth(c, 6, 4);
    expect(c.activities[6].months).toEqual([]);
    expect(toggleActivityMonth(c, 6, 11)).toBe(c);
    expect(addActivity(c).activities).toHaveLength(8);
  });

  it('picking a roster student copies name, gender and age', () => {
    const st = { id: 5, nameKm: 'ពិសី តេពុង', gender: 'ស្រី', dateOfBirth: '2013-01-01' } as Student;
    const c = applyStudentToMember(createDefaultCommittee(), 4, st);
    expect(c.members[4]).toMatchObject({ studentId: 5, name: 'ពិសី តេពុង', gender: 'ស្រី' });
    expect(Number(c.members[4].age)).toBeGreaterThanOrEqual(13);
    expect(ageFromDateOfBirth('10/04/2013', new Date(2026, 11, 1))).toBe('13');
    expect(ageFromDateOfBirth('nonsense')).toBe('');
  });

  it('intro counts members by group; remap changes student ids', () => {
    const c = createDefaultCommittee();
    const intro = buildCommitteeIntro({ name: '៨A' }, { schoolName: 'សាលា គំរូ' }, c.members);
    expect(intro).toContain('ថ្នាក់ទី ៨A សាលា គំរូ');
    expect(intro).toContain('ចំនួន ៧ រូប');
    expect(intro).toContain('តំណាងមាតាបិតាចំនួន ៣ រូប');
    expect(intro).toContain('គ្រូបន្ទុកថ្នាក់ចំនួន ១ រូប');
    const withId = applyStudentToMember(c, 4, { id: 5, nameKm: 'ក', gender: 'ប្រុស', dateOfBirth: '' } as Student);
    expect(remapCommitteeStudentIds(withId, new Map([[5, 50]])).members[4].studentId).toBe(50);
  });
});
