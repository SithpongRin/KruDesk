import { db } from './database';
import type { MonthlyScore, SemesterExam } from '../types/domain';

export interface SetStudentScoreInput {
  classId: number;
  studentRef: number;
  subjectId: string;
  value: number;
  target: 'monthly' | 'exam';
  /** Required when target is 'monthly'. */
  month?: string;
  /** Semester number when target is 'exam' (defaults to 1). */
  semester?: 1 | 2;
}

/**
 * Upserts one subject score for a student, keeping the other subjects and the
 * note intact. Used by the AI assistant's confirm-before-write flow.
 */
export async function setStudentScore(input: SetStudentScoreInput): Promise<void> {
  if (input.target === 'exam') {
    const semester = input.semester ?? 1;
    const existing = await db.semesterExams.get([input.classId, semester, input.studentRef]);
    const record: SemesterExam = {
      classId: input.classId,
      studentRef: input.studentRef,
      semester,
      scores: { ...(existing?.scores ?? {}), [input.subjectId]: input.value },
    };
    if (existing?.note) record.note = existing.note;
    await db.semesterExams.put(record);
    return;
  }

  const month = input.month;
  if (!month) throw new Error('month is required for a monthly score');
  const existing = await db.monthlyScores.get([input.classId, month, input.studentRef]);
  const record: MonthlyScore = {
    classId: input.classId,
    studentRef: input.studentRef,
    month,
    scores: { ...(existing?.scores ?? {}), [input.subjectId]: input.value },
  };
  if (existing?.note) record.note = existing.note;
  await db.monthlyScores.put(record);
}
