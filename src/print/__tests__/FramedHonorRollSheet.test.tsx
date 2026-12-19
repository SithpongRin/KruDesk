// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { FramedHonorRollSheet, FRAMED_SLOTS } from '../FramedHonorRollSheet';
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
    expect(container.querySelectorAll('[data-ornate-frame]').length).toBe(5);
    expect(Array.from(container.querySelectorAll('[data-framed-rank]')).map((e) => e.textContent)).toEqual(['១', '២', '៣', '៤', '៥']);
    expect(container.textContent).toContain('សិស្ស 3');
  });

  it('puts 1 top centre, 2 left, 3 right and higher, 4 under 2, 5 under 3', () => {
    const [p1, p2, p3, p4, p5] = FRAMED_SLOTS;
    expect(p1.left).toBeGreaterThan(p2.left);
    expect(p1.left).toBeLessThan(p3.left);
    expect(p3.top).toBeLessThan(p2.top);
    expect(p4.left).toBe(p2.left);
    expect(p4.top).toBeGreaterThan(p2.top);
    expect(p5.left).toBe(p3.left);
    expect(p5.top).toBeGreaterThan(p3.top);
  });

  it('handles fewer than five students', () => {
    const { container } = mount(2);
    expect(container.querySelectorAll('[data-framed-card]').length).toBe(2);
    expect(container.querySelectorAll('[data-print-page]').length).toBe(1);
  });
});
