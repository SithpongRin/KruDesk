// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, clearAllAppData } from '../database';
import { setStudentScore } from '../scoresRepo';

describe('scoresRepo.setStudentScore', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData(db);
  });

  it('upserts a monthly subject score and keeps the other subjects + note', async () => {
    await db.monthlyScores.put({
      classId: 1,
      studentRef: 10,
      month: '2026-12',
      scores: { khmer: 40 },
      note: 'abc',
    });

    await setStudentScore({
      classId: 1,
      studentRef: 10,
      subjectId: 'math',
      value: 85,
      target: 'monthly',
      month: '2026-12',
    });

    const rec = await db.monthlyScores.get([1, '2026-12', 10]);
    expect(rec?.scores).toEqual({ khmer: 40, math: 85 });
    expect(rec?.note).toBe('abc');
  });

  it('creates a new record when none exists', async () => {
    await setStudentScore({
      classId: 1,
      studentRef: 11,
      subjectId: 'math',
      value: 50,
      target: 'monthly',
      month: '2026-12',
    });

    const rec = await db.monthlyScores.get([1, '2026-12', 11]);
    expect(rec?.scores).toEqual({ math: 50 });
  });

  it('upserts an exam score with a semester', async () => {
    await setStudentScore({
      classId: 1,
      studentRef: 10,
      subjectId: 'math',
      value: 15,
      target: 'exam',
      semester: 1,
    });

    const rec = await db.semesterExams.get([1, 1, 10]);
    expect(rec?.scores).toEqual({ math: 15 });
  });
});
