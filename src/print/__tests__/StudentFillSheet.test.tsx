// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { StudentFillSheet } from '../StudentFillSheet';
import { FILL_SHEET_MONTHS, FILL_SHEET_SUBJECTS } from '../../lib/studentFillSheet';
import type { Profile, SchoolClass, Student } from '../../types/domain';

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
const mk = (id: number, nameKm: string, dob: string): Student => ({
  id, classId: 1, order: id, studentId: `S${id}`, nameKm, gender: 'ស្រី', dateOfBirth: dob,
  status: 'active', createdAt: 1, updatedAt: 1,
});

describe('StudentFillSheet', () => {
  it('renders one landscape page per student with name, class and birth date pre-filled', () => {
    const { container } = render(
      <StudentFillSheet cls={cls} profile={profile} students={[mk(1, 'ពិសី តេពុង', '08/02/2012'), mk(2, 'ចន្ទ្រា ចាន់រី', '01/03/2012')]} />
    );
    const pages = container.querySelectorAll('[data-fill-sheet]');
    expect(pages).toHaveLength(2);
    expect((pages[0] as HTMLElement).style.width).toBe('297mm');
    expect((pages[0] as HTMLElement).style.height).toBe('210mm');
    expect(pages[0].querySelector('[data-fill-name]')?.textContent).toBe('ពិសី តេពុង');
    expect(pages[0].querySelector('[data-fill-class]')?.textContent).toBe('៨A');
    expect(pages[0].querySelector('[data-fill-dob]')?.textContent).toBe('០៨/០២/២០១២');
    expect(pages[1].querySelector('[data-fill-name]')?.textContent).toBe('ចន្ទ្រា ចាន់រី');
  }, 30000);

  it('prints filled values plain (no dotted line) and keeps dotted lines for blank fields', () => {
    const { container } = render(<StudentFillSheet cls={cls} profile={profile} students={[mk(1, 'ពិសី តេពុង', '08/02/2012')]} />);
    for (const attr of ['data-fill-class', 'data-fill-name', 'data-fill-dob']) {
      const el = container.querySelector(`[${attr}]`) as HTMLElement;
      expect(el.style.borderBottom).toBe('');
      expect(el.parentElement?.style.borderBottom ?? '').toBe('');
    }
    // gender + phone stay dotted for handwriting
    const header = container.querySelector('[data-fill-dynamic]') as HTMLElement;
    const dotted = Array.from(header.querySelectorAll<HTMLElement>('span')).filter((e) => e.style.borderBottom.includes('dotted'));
    expect(dotted).toHaveLength(2);
  });

  it('the blank sheet has every header field empty with dotted lines', () => {
    const { container } = render(<StudentFillSheet cls={cls} profile={profile} students={[mk(1, 'ពិសី តេពុង', '08/02/2012')]} blank />);
    expect(container.querySelector('[data-fill-name]')).toBeNull();
    expect(container.querySelector('[data-fill-class]')).toBeNull();
    expect(container.querySelector('[data-fill-dob]')).toBeNull();
    const header = container.querySelector('[data-fill-dynamic]') as HTMLElement;
    const dotted = Array.from(header.querySelectorAll<HTMLElement>('span')).filter((e) => e.style.borderBottom.includes('dotted'));
    expect(dotted).toHaveLength(5);
    expect(header.textContent).not.toContain('ពិសី');
  });

  it('draws the empty grid like the form: 11 subject rows, month groups, numbered 1-39 and signatures', () => {
    const { container } = render(<StudentFillSheet cls={cls} profile={profile} students={[mk(1, 'ក', '')]} />);
    const text = container.textContent ?? '';
    expect(container.querySelectorAll('[data-fill-row]')).toHaveLength(FILL_SHEET_SUBJECTS.length);
    for (const m of FILL_SHEET_MONTHS) expect(text).toContain(m);
    expect(text).toContain('កម្រិតពិន្ទុចុងឆ្នាំ');
    expect(text).toContain('ផែនការរៀនសូត្រសិក្សាប្រចាំឆ្នាំ');
    const numbered = Array.from(container.querySelectorAll('thead tr:last-child td')).map((c) => c.textContent);
    expect(numbered).toHaveLength(39);
    expect(numbered[0]).toBe('១');
    expect(numbered[38]).toBe('៣៩');
    expect(text).toContain('គ្រូបន្ទុកថ្នាក់');
    expect(text).toContain('មាតា បិតា');
    expect(text).toContain('ហត្ថលេខា (សិស្ស)');
    // body cells stay empty for hand-writing
    const firstRow = container.querySelector('[data-fill-row]')!;
    expect(Array.from(firstRow.querySelectorAll('td')).slice(1).every((c) => c.textContent === '')).toBe(true);
  });
});
