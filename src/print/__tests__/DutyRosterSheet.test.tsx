// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { DutyRosterSheet } from '../DutyRosterSheet';
import type { Profile, SchoolClass, Student } from '../../types/domain';

afterEach(() => cleanup());

const profile: Profile = {
  teacherName: 'សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ គំរូ',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};
const cls: SchoolClass = {
  id: 1, name: '៧ក', gradeLevel: 7, academicYear: '2026-2027', color: '#0071e3', subjects: [], createdAt: 1,
};
const students: Student[] = [
  { id: 1, classId: 1, order: 1, studentId: 'S1', nameKm: 'ពិសី តេពុង', gender: 'ប្រុស', dateOfBirth: '2013-05-10', status: 'active', createdAt: 1, updatedAt: 1 },
  { id: 2, classId: 1, order: 2, studentId: 'S2', nameKm: 'ចន្ទ្រា ចាន់រី', gender: 'ស្រី', dateOfBirth: '2013-05-10', status: 'active', createdAt: 1, updatedAt: 1 },
];

describe('DutyRosterSheet', () => {
  it('prints header, title, 5 columns, filled name/gender, and both signature blocks', () => {
    const { container } = render(
      <DutyRosterSheet
        cls={cls}
        profile={profile}
        students={students}
        entries={[
          { studentId: 1, role: 'ប្រធាន', duty: 'គ្រប់គ្រងថ្នាក់' },
          { studentId: 2, role: 'ហិរញ្ញវត្ថុ', duty: 'កត់ត្រាថវិកា' },
        ]}
      />
    );
    const text = container.textContent ?? '';
    expect(text).toContain('ព្រះរាជាណាចក្រកម្ពុជា');
    expect(text).toContain('ជាតិ សាសនា ព្រះមហាក្សត្រ');
    expect(text).toContain('អនុវិទ្យាល័យ គំរូ');
    expect(text).toContain('បំណែងចែកភារកិច្ចថ្នាក់ទី ៧ក');
    const heads = Array.from(container.querySelectorAll('thead th')).map((t) => t.textContent);
    expect(heads).toEqual(['ល.រ', 'ឈ្មោះ', 'ភេទ', 'តួនាទី/មុខងារ', 'ភារកិច្ចទទួលខុសត្រូវ']);
    const rows = container.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('ពិសី តេពុង');
    expect(rows[0].textContent).toContain('ប្រុស');
    expect(rows[1].textContent).toContain('ស្រី');
    expect(rows[0].querySelector('td')?.textContent).toBe('១');
    expect(text).toContain('បានឃើញ');
    expect(text).toContain('នាយកសាលា');
    expect(text).toContain('គ្រូបន្ទុកថ្នាក់');
    expect(container.querySelectorAll('[data-print-page]')).toHaveLength(1);
  });

  it('shows line breaks and bullets, each bullet line hanging', () => {
    const { container } = render(
      <DutyRosterSheet
        cls={cls}
        profile={profile}
        students={students}
        entries={[{ studentId: 1, role: 'ប្រធាន', duty: 'សេចក្តីផ្តើម\n● មួយ\n■ ពីរ' }]}
      />
    );
    const lines = container.querySelectorAll('tbody [data-duty-line]');
    expect(lines).toHaveLength(3);
    expect(lines[0].hasAttribute('data-duty-bullet')).toBe(false);
    expect(lines[1].getAttribute('data-duty-bullet')).toBe('●');
    expect(lines[2].getAttribute('data-duty-bullet')).toBe('■');
    expect(lines[1].textContent).toBe('●មួយ');
  });
});
