import { describe, expect, it } from 'vitest';
import { extractActionBlock, resolveActions, MAX_ACTIONS } from '../aiActions';
import type { SchoolClass, Student } from '../../../types/domain';

const cls: SchoolClass = {
  id: 1,
  name: '៨A',
  gradeLevel: 8,
  academicYear: '2026-2027',
  color: '#0071e3',
  subjects: [{ id: 'math', name: 'គណិតវិទ្យា', maxScore: 50, order: 1 }],
  createdAt: 1,
};

function stu(id: number, nameKm: string): Student {
  return {
    id,
    classId: 1,
    order: id,
    studentId: `S${id}`,
    nameKm,
    gender: 'ស្រី',
    dateOfBirth: '2014-01-01',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  };
}

const data = { classes: [cls], students: [stu(1, 'កែវ ម៉ាលី'), stu(2, 'ចាន់ សុភា')] };
const opts = { selectedClassId: 1, selectedMonth: '2026-12', today: '2026-12-18' };

describe('extractActionBlock', () => {
  it('splits the visible text from the kru-actions JSON block', () => {
    const r = extractActionBlock('បាទ\n```kru-actions\n[{"type":"attendance"}]\n```');
    expect(r.text).toBe('បាទ');
    expect(r.raw).toHaveLength(1);
  });

  it('returns the reply untouched when there is no block or the JSON is broken', () => {
    expect(extractActionBlock('សួស្តី')).toEqual({ text: 'សួស្តី', raw: [] });
    expect(extractActionBlock('ok ```kru-actions\n{bad\n```').raw).toEqual([]);
  });
});

describe('resolveActions', () => {
  it('resolves several attendance and score proposals against local data', () => {
    const r = resolveActions(
      [
        { type: 'attendance', class: '៨A', student: 'កែវ ម៉ាលី', date: '2026-12-17', status: 'sick' },
        { type: 'attendance', class: '៨A', student: 'ចាន់ សុភា', status: 'present' },
        { type: 'score', class: '៨A', student: 'កែវ ម៉ាលី', subject: 'គណិតវិទ្យា', value: 45, target: 'monthly' },
        { type: 'score', class: '៨A', student: 'S2', subject: 'គណិតវិទ្យា', value: 40, target: 'exam', semester: 2 },
      ],
      data,
      opts
    );
    expect(r.skipped).toBe(0);
    expect(r.actions).toHaveLength(4);
    const [a1, a2, s1, s2] = r.actions;
    expect(a1).toMatchObject({ kind: 'attendance', intent: { studentRef: 1, date: '2026-12-17', status: 'ឈ' } });
    expect(a2).toMatchObject({ intent: { date: '2026-12-18', status: null } });
    expect(s1).toMatchObject({ kind: 'score', intent: { value: 45, target: 'monthly', month: '2026-12' } });
    expect(s2).toMatchObject({ intent: { studentRef: 2, target: 'exam', semester: 2 } });
  });

  it('skips unknown students, bad status, bad date, out-of-range scores and unknown types', () => {
    const r = resolveActions(
      [
        { type: 'attendance', class: '៨A', student: 'អ្នកដែលមិនមាន', status: 'sick' },
        { type: 'attendance', class: '៨A', student: 'កែវ ម៉ាលី', status: 'late' },
        { type: 'attendance', class: '៨A', student: 'កែវ ម៉ាលី', date: '2026-02-31', status: 'sick' },
        { type: 'score', class: '៨A', student: 'កែវ ម៉ាលី', subject: 'គណិតវិទ្យា', value: 99 },
        { type: 'score', class: '៨A', student: 'កែវ ម៉ាលី', subject: 'វិទ្យាសាស្ត្រ', value: 10 },
        { type: 'delete', class: '៨A', student: 'កែវ ម៉ាលី' },
        null,
      ],
      data,
      opts
    );
    expect(r.actions).toHaveLength(0);
    // Bad status, bad date and unknown subject become tap-to-fix questions; the rest are skipped.
    expect(r.clarifications).toHaveLength(3);
    expect(r.skipped).toBe(4);
  });

  it('caps the number of proposals', () => {
    const many = Array.from({ length: MAX_ACTIONS + 5 }, () => ({
      type: 'attendance',
      class: '៨A',
      student: 'កែវ ម៉ាលី',
      status: 'sick',
    }));
    const r = resolveActions(many, data, opts);
    expect(r.actions).toHaveLength(MAX_ACTIONS);
    expect(r.skipped).toBe(5);
  });
});

describe('resolveActions bulk edits', () => {
  const many = Array.from({ length: 29 }, (_, i) => stu(i + 1, `សិស្ស ${i + 1}`));
  const big = { classes: [cls], students: many };

  it('expands student "*" into every student of the class', () => {
    const r = resolveActions(
      [{ type: 'attendance', class: '៨A', student: '*', date: '2026-12-18', status: 'unexcused' }],
      big,
      opts
    );
    expect(r.actions).toHaveLength(29);
    expect(r.skipped).toBe(0);
  });

  it('accepts 29 explicit items (above the old limit of 20 is fine)', () => {
    const raw = many.map((s) => ({
      type: 'attendance', class: '៨A', student: s.nameKm, date: '2026-12-18', status: 'unexcused',
    }));
    const r = resolveActions(raw, big, opts);
    expect(r.actions).toHaveLength(29);
  });

  it('explains why items were skipped', () => {
    const r = resolveActions(
      [{ type: 'attendance', class: '៩Z', student: 'x', status: 'unexcused' }],
      big,
      opts
    );
    expect(r.actions).toHaveLength(0);
    expect(r.clarifications[0].question).toContain('៩Z');
  });
});

describe('class matching and clarifications (L43)', () => {
  const cls9: SchoolClass = { ...cls, id: 2, name: '9A', gradeLevel: 9 };
  const two = {
    classes: [cls9, { ...cls, id: 3, name: '9B', gradeLevel: 9 }],
    students: [
      { ...stu(1, 'កែវ ម៉ាលី'), classId: 2 },
      { ...stu(2, 'កែវ សុភា'), classId: 2 },
    ],
  };

  it('matches «ថ្នាក់ទី 9A» to a class stored as «9A» (prefix, spaces, digit script)', () => {
    for (const name of ['ថ្នាក់ទី 9A', 'ថ្នាក់ ៩A', '9A', 'ថ្នាក់ទី\u200B 9a']) {
      const r = resolveActions(
        [{ type: 'attendance', class: name, student: '*', date: '2026-12-18', status: 'unexcused' }],
        two,
        { ...opts, selectedClassId: null }
      );
      expect(r.actions).toHaveLength(2);
      expect(r.clarifications).toHaveLength(0);
    }
  });

  it('uses the selected class when none is named', () => {
    const r = resolveActions(
      [{ type: 'attendance', class: '', student: '*', status: 'unexcused' }],
      two,
      { ...opts, selectedClassId: 2 }
    );
    expect(r.actions).toHaveLength(2);
  });

  it('asks which class when it is unknown, with one choice per class', () => {
    const r = resolveActions(
      [{ type: 'attendance', class: 'ថ្នាក់ទី 12Z', student: '*', status: 'unexcused' }],
      two,
      { ...opts, selectedClassId: null }
    );
    expect(r.actions).toHaveLength(0);
    expect(r.clarifications).toHaveLength(1);
    expect(r.clarifications[0].options.map((o) => o.label)).toEqual(['ថ្នាក់ទី 9A', 'ថ្នាក់ទី 9B']);
    const fixed = resolveActions([r.clarifications[0].options[0].raw], two, opts);
    expect(fixed.actions).toHaveLength(2);
  });

  it('asks which student when the name is only close, and which date when invalid', () => {
    const s = resolveActions(
      [{ type: 'attendance', class: '9A', student: 'កែវ', date: '2026-12-18', status: 'sick' }],
      two,
      opts
    );
    expect(s.clarifications[0].options.map((o) => o.label)).toEqual(['កែវ ម៉ាលី', 'កែវ សុភា']);
    const d = resolveActions(
      [{ type: 'attendance', class: '9A', student: 'កែវ ម៉ាលី', date: 'ថ្ងៃនេះ', status: 'sick' }],
      two,
      opts
    );
    expect(d.clarifications[0].options).toHaveLength(2);
    expect(resolveActions([d.clarifications[0].options[0].raw], two, opts).actions).toHaveLength(1);
  });
});
