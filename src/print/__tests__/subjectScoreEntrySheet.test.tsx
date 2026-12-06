// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { SubjectScoreEntrySheet } from '../SubjectScoreEntrySheet';
import { usePrintLayoutStore } from '../../store/usePrintLayoutStore';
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
    nameKm: `សិស្សគំរូ ទី${idx + 1}`,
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

describe('SubjectScoreEntrySheet', () => {
  afterEach(() => {
    usePrintLayoutStore.getState().setFitOnePage(false);
    cleanup();
  });

  it('renders A4 portrait header, title, blank fill-in lines, 40 unique students with empty score cells, and «គ្រូមុខវិជ្ជា» without profile teacher name', () => {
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

    const pages = container.querySelectorAll<HTMLElement>('[data-print-page]');
    expect(pages.length).toBe(2);
    expect(pages[0].style.width).toBe('210mm');
    expect(pages[0].style.height).toBe('297mm');
    expect(pages[0].dataset.canFitOnePage).toBe('1');

    const text = container.textContent ?? '';
    expect(text).toContain('ព្រះរាជាណាចក្រកម្ពុជា');
    expect(text).toContain('បញ្ជីពិន្ទុសិស្ស');
    expect(text).toContain('មុខវិជ្ជា៖ ……………………………');
    expect(text).toContain('ខែ/ឆមាស៖ ……………………');
    expect(text).toContain('ពិន្ទុពេញ៖ …………');
    expect(text).toContain('គ្រូមុខវិជ្ជា');
    expect(text).toContain('ឈ្មោះ…………………');
    expect(text).not.toContain(TEST_PROFILE.teacherName);

    // No teacher signature image or teacher anchor should appear
    expect(container.querySelector('[data-teacher-signature]')).toBeNull();
    expect(container.querySelector('[data-teacher-sign-anchor]')).toBeNull();

    // All 40 student rows appear exactly once and score / remark cells are empty
    const bodyRows = Array.from(container.querySelectorAll('table tbody tr')).filter(
      (tr) => tr.querySelectorAll('td').length === 5
    );
    expect(bodyRows).toHaveLength(40);
    for (let i = 0; i < 40; i++) {
      const cells = bodyRows[i].querySelectorAll('td');
      expect(cells[1].textContent).toBe(students[i].nameKm);
      expect(cells[3].textContent?.trim()).toBe('');
      expect(cells[4].textContent?.trim()).toBe('');
    }
    const occurrences = text.match(/សិស្សគំរូ ទី\d+/g) ?? [];
    expect(occurrences).toHaveLength(40);
  });

  it('prints prefilled subjectName and periodLabel instead of dots and excludes inactive students', () => {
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
        periodLabel="ខែធ្នូ ២០២៦"
        useKhmerDigits
      />
    );

    const pages = container.querySelectorAll<HTMLElement>('[data-print-page]');
    expect(pages).toHaveLength(1);

    const text = container.textContent ?? '';
    expect(text).toContain('មុខវិជ្ជា៖ គណិតវិទ្យា');
    expect(text).not.toContain('មុខវិជ្ជា៖ ……………………………');
    expect(text).toContain('ខែ/ឆមាស៖ ខែធ្នូ ២០២៦');
    expect(text).not.toContain('ខែ/ឆមាស៖ ……………………');
    expect(text).not.toContain('សិស្សឈប់រៀន');
  });

  it('collapses onto 1 page when fitOnePage is enabled', () => {
    usePrintLayoutStore.getState().setFitOnePage(true);
    const { container } = render(
      <SubjectScoreEntrySheet
        cls={TEST_CLASS}
        students={makeStudents(45)}
        profile={TEST_PROFILE}
        signOptions={BASE_SIGN}
      />
    );

    const pages = container.querySelectorAll<HTMLElement>('[data-print-page]');
    expect(pages).toHaveLength(1);
    expect(pages[0].querySelector('[data-fit-body]')).toBeTruthy();
  });
});
