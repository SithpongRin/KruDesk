// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { ClassCommitteeSheet } from '../ClassCommitteeSheet';
import { createDefaultCommittee } from '../../lib/classCommittee';
import type { Profile, SchoolClass } from '../../types/domain';

afterEach(() => cleanup());

const profile: Profile = {
  teacherName: 'រិន សិទ្ធពង្ស',
  schoolName: 'អនុវិទ្យាល័យ គំរូ',
  directorName: 'ជា សារ៉ា',
  province: 'កណ្ដាល',
  academicYear: '2026-2027',
};
const cls: SchoolClass = {
  id: 1, name: '៨A', gradeLevel: 8, academicYear: '2026-2027', color: '#0071e3', subjects: [], createdAt: 1,
};

describe('ClassCommitteeSheet', () => {
  it('renders 3 A4 pages: org chart, member details, yearly plan with coloured cells', () => {
    const committee = createDefaultCommittee();
    committee.members[0] = { ...committee.members[0], name: 'យន រដ្ឋ', gender: 'ស្រី', age: '33' };
    const { container } = render(<ClassCommitteeSheet cls={cls} profile={profile} committee={committee} />);
    expect(container.querySelectorAll('[data-print-page]')).toHaveLength(3);
    const text = container.textContent ?? '';
    expect(text).toContain('គណៈកម្មការគ្រប់គ្រងថ្នាក់រៀន');
    expect(text).toContain('ថ្នាក់ទី ៨A');
    expect(text).toContain('២០២៦ - ២០២៧');
    // page 1: chair + teacher + 5 members
    expect(container.querySelectorAll('[data-org-box]')).toHaveLength(7);
    expect(container.querySelector('[data-org-box="chair"]')?.textContent).toContain('យន រដ្ឋ');
    expect(container.querySelector('[data-org-box="teacher"]')?.textContent).toContain('រិន សិទ្ធពង្ស');
    // page 2: intro + 7 members
    expect(container.querySelector('[data-committee-intro]')?.textContent).toContain('ចំនួន ៧ រូប');
    expect(container.querySelectorAll('[data-committee-member]')).toHaveLength(7);
    expect(text).toContain('អាយុ៖ ៣៣ ឆ្នាំ');
    // page 3: plan
    expect(container.querySelectorAll('[data-committee-plan] tbody tr')).toHaveLength(7);
    expect(container.querySelectorAll('[data-plan-cell="on"]')).toHaveLength(1 + 1 + 1 + 3 + 2 + 10);
    expect(text).toContain('បានឃើញ');
    expect(text).toContain('គណៈកម្មការគ្រប់គ្រងសាលារៀន');
    expect(text).toContain('គ្រូបន្ទុកថ្នាក់');
  });
});
