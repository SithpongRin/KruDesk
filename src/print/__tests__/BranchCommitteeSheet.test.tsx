// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import {
  BranchCommitteeSheet,
  PAD_TOP,
  PAD_X,
  PAD_BOTTOM,
  BORDER_INNER_MM,
} from '../BranchCommitteeSheet';
import type { BranchCommittee, Profile, SchoolClass, Student } from '../../types/domain';

afterEach(() => {
  cleanup();
});

const profile: Profile = {
  teacherName: 'ណាង សុភណាង',
  schoolName: 'សាលាបឋមសិក្សា កុយតិប',
  directorName: 'លោក នាយក',
  province: 'កណ្ដាល',
  district: 'ស្រុក អង្គស្នួល',
  academicYear: '2026-2027',
};

const cls: SchoolClass = {
  id: 1,
  name: '៦ (ក)',
  gradeLevel: 6,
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
    dateOfBirth: '2014-05-10',
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
  }));
}

describe('BranchCommitteeSheet', () => {
  it('renders Landscape A4 structure matching the Khmer branch committee template', () => {
    const students = makeStudents(15);
    const committee: BranchCommittee = {
      presidentId: 1,
      vicePresident1Id: 2,
      vicePresident2Id: 3,
      subBranches: [
        { leaderId: 4, deputyId: 5, memberIds: [6] },
        { leaderId: 7, deputyId: 8, memberIds: [] },
        { leaderId: 9, deputyId: 10, memberIds: [] },
        { leaderId: 11, deputyId: 12, memberIds: [] },
        { leaderId: 13, deputyId: 14, memberIds: [] },
        { leaderId: 15, deputyId: null, memberIds: [] },
      ],
    };

    const { container } = render(
      <BranchCommitteeSheet
        cls={cls}
        profile={profile}
        committee={committee}
        students={students}
        signOptions={{
          month: '2026-11',
          lunarDate: 'ថ្ងៃចន្ទ ០៦រោច ខែកត្តិក ឆ្នាំមមី អដ្ឋស័ក ព.ស. ២៥៧០',
          place: 'កុយតិប',
          gregorianDate: '2026-11-30',
        }}
      />
    );

    const page = container.querySelector('[data-print-page]') as HTMLElement;
    expect(page).toBeTruthy();
    expect(page.style.width).toBe('297mm');
    expect(page.style.height).toBe('210mm');

    const text = container.textContent ?? '';
    expect(text).toContain('ព្រះរាជាណាចក្រកម្ពុជា');
    expect(text).toContain('ជាតិ សាសនា ព្រះមហាក្សត្រ');
    expect(text).toContain('រចនាសម្ព័ន្ធគណៈកម្មាធិការសាខាថ្នាក់ទី ៦ (ក)');
    expect(text).toContain('ខេត្ត កណ្ដាល');
    expect(text).toContain('ស្រុក អង្គស្នួល');
    expect(text).toContain('សាលាបឋមសិក្សា កុយតិប');
    expect(text).toContain('ណាង សុភណាង');
    expect(text).toContain('ទីប្រឹក្សា (គ្រូទទួលបន្ទុកថ្នាក់)');
    expect(text).toContain('ប្រធានសាខា');
    expect(text).toContain('អនុប្រធានទី ១');
    expect(text).toContain('អនុប្រធានទី ២');
    expect(text).toContain('សិស្ស ទី1');
    expect(text).toContain('សិស្ស ទី2');
    expect(text).toContain('សិស្ស ទី3');

    // All 6 sub-branches rendered as tables
    const tables = container.querySelectorAll('table');
    expect(tables).toHaveLength(6);
    expect(text).toContain('អនុសាខាទី ១');
    expect(text).toContain('អនុសាខាទី ៦');

    // Bottom 3-column signature block + interactive anchors
    expect(text).toContain('បានឃើញ និង ឯកភាព');
    expect(text).toContain('នាយកសាលា');
    expect(text).toContain('បានពិនិត្យត្រឹមត្រូវ');
    expect(text).toContain('គ្រូទទួលបន្ទុកការងារយុវជន/កុមារ');
    expect(text).toContain('(ទីប្រឹក្សា) គ្រូទទួលបន្ទុកថ្នាក់');
    expect(container.querySelector('[data-director-seal-anchor]')).toBeTruthy();
    expect(container.querySelector('[data-teacher-sign-anchor]')).toBeTruthy();
  });

  // Printer-safe margins: outer border >= 6 mm from the paper edge, content >= 9 mm padding.
  it('keeps printer-safe margins and supports an optional page border', () => {
    const committee: BranchCommittee = {
      presidentId: 1,
      vicePresident1Id: 2,
      vicePresident2Id: 3,
      subBranches: [
        { leaderId: 4, deputyId: 5, memberIds: [] },
        { leaderId: 6, deputyId: 7, memberIds: [8] },
      ],
    };
    const props = {
      cls,
      profile,
      committee,
      students: makeStudents(8),
      signOptions: {
        month: '2026-11',
        lunarDate: '',
        place: 'កុយតិប',
        gregorianDate: '2026-11-30',
      },
    };

    const withBorder = render(<BranchCommitteeSheet {...props} />);
    const page = withBorder.container.querySelector('[data-print-page]') as HTMLElement;
    expect(withBorder.container.querySelector('[data-page-border]')).toBeTruthy();
    const outer = withBorder.container.querySelector('[data-border-outer]')!;
    expect(parseFloat(outer.getAttribute('x')!)).toBeGreaterThanOrEqual(6);
    expect(parseFloat(outer.getAttribute('y')!)).toBeGreaterThanOrEqual(6);
    expect(PAD_TOP).toBeGreaterThanOrEqual(9);
    expect(PAD_BOTTOM).toBeGreaterThanOrEqual(9);
    expect(PAD_X).toBeGreaterThanOrEqual(9);
    expect(page.style.paddingTop).toBe(`${PAD_TOP}mm`);
    expect(page.style.paddingRight).toBe(`${PAD_X}mm`);
    expect(page.style.paddingBottom).toBe(`${PAD_BOTTOM}mm`);
    expect(page.style.paddingLeft).toBe(`${PAD_X}mm`);
    // content stays >= 2.5 mm inside the inner border line
    expect(PAD_TOP - BORDER_INNER_MM).toBeGreaterThanOrEqual(2.5);
    expect(PAD_X - BORDER_INNER_MM).toBeGreaterThanOrEqual(2.5);
    expect(PAD_BOTTOM - BORDER_INNER_MM).toBeGreaterThanOrEqual(2.5);
    withBorder.unmount();

    const noBorder = render(<BranchCommitteeSheet {...props} showBorder={false} />);
    expect(noBorder.container.querySelector('[data-page-border]')).toBeNull();
    const page2 = noBorder.container.querySelector('[data-print-page]') as HTMLElement;
    expect(page2.style.paddingTop).toBe(`${PAD_TOP}mm`);
    expect(page2.style.paddingLeft).toBe(`${PAD_X}mm`);
  });

  it('uses card-size photos (27 x 35 mm) and draws the director stamp behind the text', () => {
    const students = makeStudents(8);
    const committee: BranchCommittee = {
      presidentId: 1,
      vicePresident1Id: 2,
      vicePresident2Id: 3,
      subBranches: [
        { leaderId: 4, deputyId: 5, memberIds: [] },
        { leaderId: 6, deputyId: 7, memberIds: [8] },
      ],
    };
    const { container } = render(
      <BranchCommitteeSheet
        cls={cls}
        profile={profile}
        committee={committee}
        students={students}
        signOptions={{
          month: '2026-11',
          lunarDate: '',
          place: 'កុយតិប',
          gregorianDate: '2026-11-30',
          directorStamp: { dataUrl: 'data:image/png;base64,AAAA', width: 400, height: 400 },
        }}
      />
    );

    const photoBoxes = Array.from(container.querySelectorAll<HTMLElement>('div')).filter(
      (d) => d.style.width === '27mm' && d.style.height === '35mm'
    );
    // Teacher + president + 2 vice presidents
    expect(photoBoxes).toHaveLength(4);

    const seal = container.querySelector<HTMLImageElement>('[data-director-seal]')!;
    expect(seal).toBeTruthy();
    expect(seal.style.mixBlendMode).toBe('multiply');
    expect(seal.style.zIndex).toBe('0');
    const titleLine = Array.from(container.querySelectorAll<HTMLElement>('div')).find(
      (d) => d.textContent === 'នាយកសាលា' && d.style.zIndex === '1'
    );
    expect(titleLine).toBeTruthy();
  });
});
