// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { SubjectScoreEntrySheet } from '../SubjectScoreEntrySheet';
import type { DocumentSignOptions } from '../DocumentSignature';
import type { Profile, SchoolClass, Student } from '../../types/domain';

const TEST_PROFILE: Profile = {
  teacherName: 'លោកគ្រូ សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ គំរូ',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};

const TEST_CLASS: SchoolClass = {
  id: 1,
  name: '7A',
  gradeLevel: 7,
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
    studentId: `S-${1001 + idx}`,
    nameKm: `សិស្សគំរូទី${idx + 1}`,
    gender: idx % 2 === 0 ? 'ស្រី' : 'ប្រុស',
    dateOfBirth: '01/01/2013',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  }));
}

const BASE_SIGN: DocumentSignOptions = {
  month: '2026-12',
  lunarDate: 'ថ្ងៃអាទិត្យ ១២រោច ខែកត្តិក ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០',
  place: 'ដំណាក់ព្រីង',
  gregorianDate: '2026-12-06',
};

describe('SubjectScoreEntrySheet (one-page side-by-side)', () => {
  afterEach(() => {
    cleanup();
  });

  it.each([20, 40, 45, 60])('always renders exactly 1 A4 portrait [data-print-page] for %i students', (count) => {
    const students = makeStudents(count);
    const { container } = render(
      <SubjectScoreEntrySheet
        cls={TEST_CLASS}
        students={students}
        profile={TEST_PROFILE}
        signOptions={BASE_SIGN}
      />
    );

    const pages = container.querySelectorAll<HTMLElement>('[data-print-page]');
    expect(pages).toHaveLength(1);
    expect(pages[0].style.width).toBe('210mm');
    expect(pages[0].style.height).toBe('297mm');
    expect(pages[0].dataset.canFitOnePage).toBeUndefined();

    // Check each student name appears exactly once in the name columns (cols 1 and 6)
    const bodyRows = Array.from(container.querySelectorAll('table tbody tr')).filter(
      (tr) => tr.querySelectorAll('td').length === 10
    );
    const leftNames = bodyRows.map((tr) => tr.querySelectorAll('td')[1].textContent?.trim()).filter(Boolean);
    const rightNames = bodyRows.map((tr) => tr.querySelectorAll('td')[6].textContent?.trim()).filter(Boolean);
    expect([...leftNames, ...rightNames]).toEqual(students.map((s) => s.nameKm));
  });

  it('splits 40 students into left half 1..20 and right half 21..40 with empty score/remark cells and «គ្រូមុខវិជ្ជា» without profile teacher name', () => {
    const students = makeStudents(40);
    const { container } = render(
      <SubjectScoreEntrySheet
        cls={TEST_CLASS}
        students={students}
        profile={TEST_PROFILE}
        signOptions={{
          ...BASE_SIGN,
          teacherSignature: { dataUrl: 'data:image/png;base64,AAAA', width: 20, height: 10 },
        }}
      />
    );

    const text = container.textContent ?? '';
    expect(text).toContain('ព្រះរាជាណាចក្រកម្ពុជា');
    const heading = container.querySelector('h2');
    expect(heading?.textContent).toBe(`បញ្ជីពិន្ទុសិស្សថ្នាក់ទី ${TEST_CLASS.name}`);
    expect(text).toContain('ឆ្នាំសិក្សា ២០២៦ - ២០២៧');
    expect(text).toContain('មុខវិជ្ជា៖ ……………………………');
    expect(text).not.toContain('ខែ/ឆមាស');
    expect(text).not.toContain('ពិន្ទុពេញ');
    expect(text).toContain('គ្រូមុខវិជ្ជា');
    expect(text).toContain('ឈ្មោះ…………………');
    expect(text).not.toContain(TEST_PROFILE.teacherName);
    expect(container.querySelector('[data-teacher-signature]')).toBeNull();
    expect(container.querySelector('[data-teacher-sign-anchor]')).toBeNull();

    const bodyRows = Array.from(container.querySelectorAll('table tbody tr')).filter(
      (tr) => tr.querySelectorAll('td').length === 10
    );
    expect(bodyRows).toHaveLength(20);
    // 40 students -> 20 rows -> ~8mm rows
    expect(parseFloat((bodyRows[0] as HTMLElement).style.height)).toBeGreaterThanOrEqual(7.8);

    for (let i = 0; i < 20; i++) {
      const cells = bodyRows[i].querySelectorAll('td');
      // Left half: 1..20
      expect(cells[0].textContent).toBe(String(i + 1));
      expect(cells[1].textContent).toBe(students[i].nameKm);
      expect(cells[3].textContent?.trim()).toBe('');
      expect(cells[4].textContent?.trim()).toBe('');
      // Right half: 21..40
      expect(cells[5].textContent).toBe(String(20 + i + 1));
      expect(cells[6].textContent).toBe(students[20 + i].nameKm);
      expect(cells[8].textContent?.trim()).toBe('');
      expect(cells[9].textContent?.trim()).toBe('');
    }
  });

  it('pads the right half with 1 empty bordered row when student count is odd (45)', () => {
    const students = makeStudents(45);
    const { container } = render(
      <SubjectScoreEntrySheet
        cls={TEST_CLASS}
        students={students}
        profile={TEST_PROFILE}
        signOptions={BASE_SIGN}
      />
    );

    const bodyRows = Array.from(container.querySelectorAll('table tbody tr')).filter(
      (tr) => tr.querySelectorAll('td').length === 10
    );
    expect(bodyRows).toHaveLength(23);

    // Last row: left half has student #23, right half is completely empty padded cells
    const lastCells = bodyRows[22].querySelectorAll('td');
    expect(lastCells[0].textContent).toBe('23');
    expect(lastCells[1].textContent).toBe(students[22].nameKm);
    expect(lastCells[5].textContent?.trim()).toBe('');
    expect(lastCells[6].textContent?.trim()).toBe('');
    expect(lastCells[7].textContent?.trim()).toBe('');
    expect(lastCells[8].textContent?.trim()).toBe('');
    expect(lastCells[9].textContent?.trim()).toBe('');
  });

  it('prints prefilled subjectName instead of dots and excludes inactive students', () => {
    const students = [
      ...makeStudents(10),
      {
        id: 99,
        classId: 1,
        order: 11,
        studentId: 'S-9999',
        nameKm: 'សិស្សឈប់រៀន',
        gender: 'ប្រុស' as const,
        dateOfBirth: '01/01/2013',
        status: 'dropped' as const,
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    const { container } = render(
      <SubjectScoreEntrySheet
        cls={TEST_CLASS}
        students={students}
        profile={TEST_PROFILE}
        signOptions={BASE_SIGN}
        subjectName="គណិតវិទ្យា"
        useKhmerDigits
      />
    );

    const text = container.textContent ?? '';
    expect(text).toContain('មុខវិជ្ជា៖ គណិតវិទ្យា');
    expect(text).not.toContain('មុខវិជ្ជា៖ ……………………………');
    expect(text).not.toContain('ខែ/ឆមាស');
    expect(text).not.toContain('ពិន្ទុពេញ');
    expect(text).not.toContain('សិស្សឈប់រៀន');
  });
});
