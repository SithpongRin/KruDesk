// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { MonthlyResultsSheet } from '../MonthlyResultsSheet';
import { SemesterResultsSheet } from '../SemesterResultsSheet';
import { DEFAULT_SCORE_CONFIG, type Profile, type SchoolClass } from '../../types/domain';
import type { MonthlyResultsSummary, SemesterResultsSummary } from '../../lib/monthlyResults';

const cls: SchoolClass = {
  id: 1,
  name: '8A',
  gradeLevel: 8,
  academicYear: '2026-2027',
  color: '#0071e3',
  subjects: [],
  createdAt: 1,
};

const profile: Profile = {
  teacherName: 'សុខ ដារ៉ា',
  schoolName: 'វិទ្យាល័យ កំពង់',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

const student = {
  id: 1,
  classId: 1,
  order: 1,
  studentId: 'KD-01',
  nameKm: 'កែវ ម៉ាលី',
  gender: 'ស្រី' as const,
  dateOfBirth: '01/01/2013',
  status: 'active' as const,
  createdAt: 1,
  updatedAt: 1,
};

const emptyGradeCounts = {
  A: { total: 1, female: 1 },
  B: { total: 0, female: 0 },
  C: { total: 0, female: 0 },
  D: { total: 0, female: 0 },
  E: { total: 0, female: 0 },
  F: { total: 0, female: 0 },
};

const signOptions = {
  month: '2026-11',
  lunarDate: '',
  place: 'កណ្ដាល',
  gregorianDate: '2026-11-30',
};

function parseMm(width: string): number {
  const match = width.match(/^([\d.]+)mm$/);
  return match ? Number(match[1]) : NaN;
}

function assertOtherColumnCenteredAndNarrow(container: HTMLElement, expectedNameWidthMm: number) {
  const ths = Array.from(container.querySelectorAll('thead th'));
  const otherTh = ths.find((th) => th.textContent?.trim() === 'ផ្សេងៗ');
  expect(otherTh).toBeTruthy();
  expect(otherTh?.className).toContain('text-center');
  expect(otherTh?.className).not.toContain('text-left');

  const cols = Array.from(container.querySelectorAll('colgroup col')) as HTMLElement[];
  expect(cols.length).toBeGreaterThan(2);
  const nameWidthMm = parseMm(cols[1].style.width);
  expect(nameWidthMm).toBe(expectedNameWidthMm);

  const otherWidthMm = parseMm(cols[cols.length - 1].style.width);
  expect(otherWidthMm).toBeGreaterThanOrEqual(16);
  expect(otherWidthMm).toBeLessThanOrEqual(18);

  const totalMm = cols.reduce((sum, col) => sum + parseMm(col.style.width), 0);
  expect(totalMm).toBeCloseTo(190, 5);
}

describe('MonthlyResultsSheet and SemesterResultsSheet ផ្សេងៗ column', () => {
  it('centers ផ្សេងៗ header and narrows its column to <= 18mm in MonthlyResultsSheet', () => {
    const summary: MonthlyResultsSummary = {
      rows: [
        {
          student,
          total: 520,
          average: 43.33,
          rank: 1,
          grade: 'A',
          passed: true,
          attendance: {
            present: 20,
            excused: 0,
            unexcused: 0,
            total: 0,
            sickCount: 0,
            takenDaysCount: 20,
          },
          note: '',
        },
      ],
      totalStudents: 1,
      femaleStudents: 1,
      gradeCounts: emptyGradeCounts,
      absentAllMonth: { total: 0, female: 0 },
      takenDaysCount: 20,
    };

    const { container } = render(
      <MonthlyResultsSheet
        cls={cls}
        profile={profile}
        month="2026-11"
        summary={summary}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        signOptions={signOptions}
      />
    );

    assertOtherColumnCenteredAndNarrow(container, 48);
  });

  it('centers ផ្សេងៗ header and narrows its column to <= 18mm in SemesterResultsSheet', () => {
    const summary: SemesterResultsSummary = {
      semester: 1,
      rows: [
        {
          student,
          examScores: {},
          examTotal: 520,
          examAvg: 43.33,
          monthlySum: 42.5,
          monthlyAvg: 42.5,
          semesterTotal: 85.83,
          semesterAvg: 42.92,
          rank: 1,
          grade: 'A',
          passed: true,
          attendance: {
            present: 40,
            excused: 0,
            unexcused: 0,
            total: 0,
            sickCount: 0,
            takenDaysCount: 40,
          },
          certificatesCount: 0,
          note: '',
        },
      ],
      totalStudents: 1,
      femaleStudents: 1,
      gradeCounts: emptyGradeCounts,
      absentAllSemester: { total: 0, female: 0 },
      takenDaysCount: 40,
    };

    const { container } = render(
      <SemesterResultsSheet
        cls={cls}
        profile={profile}
        summary={summary}
        scoreConfig={DEFAULT_SCORE_CONFIG}
        signOptions={signOptions}
      />
    );

    assertOtherColumnCenteredAndNarrow(container, 42);
  });
});
