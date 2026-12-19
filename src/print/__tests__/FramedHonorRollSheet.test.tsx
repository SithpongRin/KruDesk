// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { FramedHonorRollSheet, FRAMED_ROWS } from '../FramedHonorRollSheet';
import { createDefaultSignOptions } from '../DocumentSignature';
import type { MonthlyResultRow } from '../../lib/monthlyResults';
import type { Profile, SchoolClass } from '../../types/domain';

const profile: Profile = { teacherName: 'រិន សុជាតិ', schoolName: 'អនុវិទ្យាល័យ ដំណាក់ព្រីង', directorName: 'ជា សារ៉ា', province: 'កណ្ដាល', academicYear: '2026-2027' };
const cls = { id: 1, name: '៧ ខ', gradeLevel: 7, academicYear: '2026-2027', color: '#000', subjects: [], createdAt: 1 } as SchoolClass;
const row = (n: number): MonthlyResultRow =>
  ({ student: { id: n, nameKm: `សិស្ស ${n}` }, rank: n, total: 0, average: 0, grade: null, passed: true, attendance: {}, note: '' }) as unknown as MonthlyResultRow;

const mount = (n: number) =>
  render(
    <FramedHonorRollSheet cls={cls} profile={profile} month="2026-12" items={Array.from({ length: n }, (_, i) => row(i + 1))} signOptions={createDefaultSignOptions('2026-12', 'ដំណាក់ព្រីង')} />,
  );

describe('FramedHonorRollSheet', () => {
  afterEach(cleanup);

  it('renders title, month, class, one A4 page and five framed cards with Khmer rank digits', () => {
    const { container, getByText } = mount(5);
    expect(getByText('តារាងកិត្តិយស')).toBeTruthy();
    expect(container.textContent).toContain('ប្រចាំខែ ធ្នូ ថ្នាក់ទី ៧ ខ');
    expect(container.querySelectorAll('[data-print-page]').length).toBe(1);
    expect(container.querySelectorAll('[data-framed-card]').length).toBe(5);
    expect(container.querySelectorAll('[data-framed-card] img').length).toBe(5);
    expect(Array.from(container.querySelectorAll('[data-framed-rank]')).map((e) => e.textContent)).toEqual(['១', '២', '៣', '៤', '៥']);
    expect(container.textContent).toContain('សិស្ស 3');
  });

  it('lays out 1 on top, then 2 3 and 4 5 on equal rows, all with the same frame', () => {
    expect(FRAMED_ROWS).toEqual([[0], [1, 2], [3, 4]]);
    const { container } = mount(5);
    const rows = Array.from(container.querySelectorAll('[data-framed-row]'));
    expect(rows.map((r) => r.querySelectorAll('[data-framed-card]').length)).toEqual([1, 2, 2]);
    const srcs = new Set(Array.from(container.querySelectorAll('[data-framed-card] img')).map((i) => i.getAttribute('src')));
    expect(srcs.size).toBe(1);
    expect(container.querySelector('[data-ornate-frame]')).toBeNull();
  });

  it('handles fewer than five students', () => {
    const { container } = mount(2);
    expect(container.querySelectorAll('[data-framed-card]').length).toBe(2);
    expect(container.querySelectorAll('[data-print-page]').length).toBe(1);
  });
});
