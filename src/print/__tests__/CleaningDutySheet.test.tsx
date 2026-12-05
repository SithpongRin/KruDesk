// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, within } from '@testing-library/react';
import { CleaningDutySheet } from '../CleaningDutySheet';
import type { CleaningDutyRoster, Profile, SchoolClass, Student } from '../../types/domain';

afterEach(() => {
  cleanup();
});

const profile: Profile = {
  teacherName: 'សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ គំរូ',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

const cls: SchoolClass = {
  id: 1,
  name: '៨ A',
  gradeLevel: 8,
  academicYear: '2026-2027',
  color: '#0071e3',
  subjects: [],
  createdAt: 1,
};

function makeStudents(count: number): Student[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    classId: 1,
    order: idx + 1,
    studentId: `S${String(idx + 1).padStart(3, '0')}`,
    nameKm: `សិស្ស ទី${idx + 1}`,
    gender: idx % 2 === 0 ? 'ប្រុស' : 'ស្រី',
    dateOfBirth: '2013-05-10',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  }));
}

describe('CleaningDutySheet', () => {
  it('renders A4 portrait header, officers, both session tables without Saturday when inactive, Khmer numerals, and signatures', () => {
    const students = makeStudents(14);
    const roster: CleaningDutyRoster = {
      activeDays: {
        morning: ['mon', 'tue', 'wed', 'thu', 'fri'],
        afternoon: ['tue', 'wed'],
      },
      slots: {
        morning: {
          mon: [4, 5],
          tue: [6],
          wed: [7],
          thu: [8],
          fri: [9],
        },
        afternoon: {
          tue: [10, 11, 12],
          wed: [13, 14],
        },
      },
      officers: [
        { studentId: 1, roleLabel: 'ប្រធានថ្នាក់', dutyLabel: 'ទទួលបន្ទុក ក្តារខៀន' },
        { studentId: 2, roleLabel: 'អនុប្រធានទី១', dutyLabel: 'ទទួលបន្ទុក វិន័យ សណ្តាប់ធ្នាប់' },
        { studentId: 3, roleLabel: 'អនុប្រធានទី២', dutyLabel: 'ទទួលបន្ទុក អនាម័យ' },
      ],
      excludeOfficers: true,
    };

    const { container } = render(
      <CleaningDutySheet
        cls={cls}
        profile={profile}
        roster={roster}
        students={students}
        signOptions={{
          month: '2026-11',
          lunarDate: '',
          place: 'ភូមិគំរូ',
          gregorianDate: '2026-11-30',
        }}
      />
    );

    const page = container.querySelector('[data-print-page]') as HTMLElement;
    expect(page).toBeTruthy();
    expect(page.style.width).toBe('210mm');
    expect(page.style.height).toBe('297mm');

    const text = container.textContent ?? '';
    expect(text).toContain('ព្រះរាជាណាចក្រកម្ពុជា');
    expect(text).toContain('ជាតិ សាសនា ព្រះមហាក្សត្រ');
    expect(container.querySelector('[data-flourish]')).toBeTruthy();
    expect(text).toContain('អនុវិទ្យាល័យ គំរូ');
    expect(text).toContain('វេនសម្អាតថ្នាក់ទី ៨ A');
    expect(text).toContain('ឆ្នាំសិក្សា ២០២៦-២០២៧');

    // Officers block
    expect(text).toContain('- ឈ្មោះ: សិស្ស ទី1');
    expect(text).toContain('ប្រធានថ្នាក់');
    expect(text).toContain('ទទួលបន្ទុក ក្តារខៀន');
    expect(text).toContain('- ឈ្មោះ: សិស្ស ទី2');
    expect(text).toContain('អនុប្រធានទី១');
    expect(text).toContain('ទទួលបន្ទុក វិន័យ សណ្តាប់ធ្នាប់');
    expect(text).toContain('- ឈ្មោះ: សិស្ស ទី3');
    expect(text).toContain('អនុប្រធានទី២');
    expect(text).toContain('ទទួលបន្ទុក អនាម័យ');

    // Both session tables
    expect(text).toContain('ពេលព្រឹក');
    expect(text).toContain('ពេលរសៀល');

    const morningTable = container.querySelector('[data-session-table="morning"]') as HTMLElement;
    const afternoonTable = container.querySelector('[data-session-table="afternoon"]') as HTMLElement;
    expect(morningTable).toBeTruthy();
    expect(afternoonTable).toBeTruthy();

    const expectedHeaders = ['ល.រ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ'];
    for (const table of [morningTable, afternoonTable]) {
      const ths = Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent?.trim());
      expect(ths).toEqual(expectedHeaders);
    }

    // Morning has 2 rows (max in morning), afternoon has 3 rows (max in afternoon)
    expect(morningTable.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(afternoonTable.querySelectorAll('tbody tr')).toHaveLength(3);

    // Khmer numerals in ល.រ
    const afternoonRowNums = Array.from(afternoonTable.querySelectorAll('tbody tr td:first-child')).map(
      (td) => td.textContent?.trim()
    );
    expect(afternoonRowNums).toEqual(['១', '២', '៣']);

    // Afternoon inactive days (mon, thu, fri) stay blank
    const firstAfternoonRowCells = Array.from(
      afternoonTable.querySelectorAll('tbody tr:first-child td')
    ).map((td) => td.textContent?.trim());
    expect(firstAfternoonRowCells[1]).toBe('');
    expect(firstAfternoonRowCells[2]).toBe('សិស្ស ទី10');
    expect(firstAfternoonRowCells[3]).toBe('សិស្ស ទី13');
    expect(firstAfternoonRowCells[4]).toBe('');
    expect(firstAfternoonRowCells[5]).toBe('');

    // Signature labels & anchors
    expect(text).toContain('បានឃើញ និង ឯកភាព');
    expect(text).toContain('នាយកសាលា');
    expect(text).toContain('គ្រូទទួលបន្ទុកថ្នាក់');
    expect(text).toContain('សុខ ដារ៉ា');
    expect(text).toContain('ភូមិគំរូ');
    expect(container.querySelector('[data-director-seal-anchor]')).toBeTruthy();
    expect(container.querySelector('[data-teacher-sign-anchor]')).toBeTruthy();

    // No photos on cleaning duty sheet (only flourish image)
    expect(within(page).queryAllByRole('img')).toHaveLength(0); // alt="" flourish is presentation
  });

  it('adds Saturday column to all tables only when Saturday is active in any session', () => {
    const students = makeStudents(6);
    const roster: CleaningDutyRoster = {
      activeDays: {
        morning: ['mon', 'tue', 'wed', 'thu', 'fri'],
        afternoon: ['sat'],
      },
      slots: {
        morning: { mon: [4], tue: [], wed: [], thu: [], fri: [] },
        afternoon: { sat: [5, 6] },
      },
      officers: [
        { studentId: 1, roleLabel: 'ប្រធានថ្នាក់', dutyLabel: 'ទទួលបន្ទុក ក្តារខៀន' },
        { studentId: 2, roleLabel: 'អនុប្រធានទី១', dutyLabel: 'ទទួលបន្ទុក វិន័យ សណ្តាប់ធ្នាប់' },
        { studentId: 3, roleLabel: 'អនុប្រធានទី២', dutyLabel: 'ទទួលបន្ទុក អនាម័យ' },
      ],
      excludeOfficers: true,
    };

    const { container } = render(
      <CleaningDutySheet cls={cls} profile={profile} roster={roster} students={students} />
    );

    const tables = Array.from(container.querySelectorAll('table'));
    expect(tables).toHaveLength(2);
    for (const table of tables) {
      const ths = Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent?.trim());
      expect(ths).toEqual(['ល.រ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍']);
    }
  });
});
