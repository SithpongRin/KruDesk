// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { useAppStore } from '../../../store/useAppStore';
import type { Profile } from '../../../types/domain';
import {
  AppleSidebar,
  NAV_ITEMS,
  getNavItems,
  getPhoneNavItems,
  isPhoneAllowedView,
  NAV_SECTIONS,
  NAV_TOP_ITEMS,
  NAV_BOTTOM_ITEMS,
  SIDEBAR_SECTIONS_STORAGE_KEY,
  findSectionForView,
  toggleAccordionSection,
  loadOpenSection,
  saveOpenSection,
} from '../AppleSidebar';

const TEST_PROFILE: Profile = {
  teacherName: 'សុខ ដារ៉ា',
  schoolName: 'អនុវិទ្យាល័យ ដំណាក់ព្រីង',
  directorName: 'ជា សារ៉ា',
  academicYear: '2026-2027',
};

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => (data.has(k) ? (data.get(k) as string) : null),
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe('AppleSidebar NAV_SECTIONS & accordion', () => {
  let memStorage: ReturnType<typeof memoryStorage>;

  beforeEach(() => {
    memStorage = memoryStorage();
    vi.stubGlobal('localStorage', memStorage);
    useAppStore.setState({ activeView: 'dashboard' });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('groups desktop items into 4 sections with dashboard on top and admin/settings pinned bottom', () => {
    expect(NAV_TOP_ITEMS).toEqual(['dashboard']);
    expect(NAV_SECTIONS.map((s) => [s.label, s.items])).toEqual([
      ['សិស្ស និងថ្នាក់', ['students', 'roster', 'cards']],
      ['វត្តមាន និងពិន្ទុ', ['attendance', 'scores', 'subjectScoreEntry', 'monthlyResults', 'reportCards']],
      ['កិត្តិយស និងរង្វាន់', ['honorRoll', 'certificates']],
      ['ការងារថ្នាក់', ['branchCommittee', 'cleaningDuty', 'dutyRoster', 'classCommittee', 'studentFillSheet']],
    ]);
    expect(NAV_BOTTOM_ITEMS).toEqual(['adminUsers', 'settings']);
    const grouped = [...NAV_TOP_ITEMS, ...NAV_SECTIONS.flatMap((s) => s.items), ...NAV_BOTTOM_ITEMS];
    expect([...grouped].sort()).toEqual(getNavItems(true).map((i) => i.id).sort());
  });

  it('persists single open section in localStorage and migrates gracefully from old object format', () => {
    const storage = memoryStorage();
    expect(loadOpenSection('dashboard', storage)).toBeNull();
    expect(loadOpenSection('scores', storage)).toBe('attendanceScores');

    saveOpenSection('honors', storage);
    expect(JSON.parse(storage.getItem(SIDEBAR_SECTIONS_STORAGE_KEY) as string)).toBe('honors');
    expect(loadOpenSection('dashboard', storage)).toBe('honors');

    saveOpenSection(null, storage);
    expect(loadOpenSection('students', storage)).toBeNull();

    // Old object format {studentsClass: true, ...} ignored -> falls back to activeView's section
    storage.setItem(
      SIDEBAR_SECTIONS_STORAGE_KEY,
      JSON.stringify({ studentsClass: true, attendanceScores: false, honors: true, classWork: true })
    );
    expect(loadOpenSection('dashboard', storage)).toBeNull();
    expect(loadOpenSection('certificates', storage)).toBe('honors');

    // Corrupt JSON -> falls back safely
    storage.setItem(SIDEBAR_SECTIONS_STORAGE_KEY, '{bad json');
    expect(loadOpenSection('roster', storage)).toBe('studentsClass');

    expect(findSectionForView('dashboard')).toBeNull();
    expect(findSectionForView('cleaningDuty')).toBe('classWork');
    expect(toggleAccordionSection(null, 'honors')).toBe('honors');
    expect(toggleAccordionSection('honors', 'honors')).toBeNull();
    expect(toggleAccordionSection('honors', 'classWork')).toBe('classWork');
  });

  it('operates as accordion: at most one section open, auto-opens activeView section, allows closing active section with blue dot', () => {
    render(React.createElement(AppleSidebar, { profile: TEST_PROFILE }));

    const headerStudents = screen.getByRole('button', { name: /សិស្ស និងថ្នាក់/ });
    const headerScores = screen.getByRole('button', { name: /វត្តមាន និងពិន្ទុ/ });
    const headerHonors = screen.getByRole('button', { name: /កិត្តិយស និងរង្វាន់/ });
    const headerWork = screen.getByRole('button', { name: /ការងារថ្នាក់/ });

    // On dashboard initially, all 4 sections are collapsed
    expect(headerStudents.getAttribute('aria-expanded')).toBe('false');
    expect(headerScores.getAttribute('aria-expanded')).toBe('false');
    expect(headerHonors.getAttribute('aria-expanded')).toBe('false');
    expect(headerWork.getAttribute('aria-expanded')).toBe('false');
    expect(headerStudents.getAttribute('aria-controls')).toBe('sidebar-section-panel-studentsClass');

    // Collapsed items are not focusable (tabIndex -1) and panel is aria-hidden
    const studentsPanel = document.getElementById('sidebar-section-panel-studentsClass')!;
    expect(studentsPanel.getAttribute('aria-hidden')).toBe('true');
    expect(within(studentsPanel).getByRole('button', { name: 'សិស្ស', hidden: true }).getAttribute('tabindex')).toBe('-1');

    // Open section 1 -> opens; open section 2 -> closes section 1
    fireEvent.click(headerStudents);
    expect(headerStudents.getAttribute('aria-expanded')).toBe('true');
    expect(studentsPanel.getAttribute('aria-hidden')).toBe('false');
    expect(within(studentsPanel).getByRole('button', { name: 'សិស្ស' }).getAttribute('tabindex')).toBeNull();

    fireEvent.click(headerScores);
    expect(headerScores.getAttribute('aria-expanded')).toBe('true');
    expect(headerStudents.getAttribute('aria-expanded')).toBe('false');
    expect(JSON.parse(memStorage.getItem(SIDEBAR_SECTIONS_STORAGE_KEY)!)).toBe('attendanceScores');

    // Click open section header again -> closes it (all closed allowed)
    fireEvent.click(headerScores);
    expect(headerScores.getAttribute('aria-expanded')).toBe('false');
    expect(JSON.parse(memStorage.getItem(SIDEBAR_SECTIONS_STORAGE_KEY)!)).toBeNull();

    // External navigation (e.g. dashboard quick link) opens that section automatically
    act(() => {
      useAppStore.setState({ activeView: 'certificates' });
    });
    expect(headerHonors.getAttribute('aria-expanded')).toBe('true');
    expect(headerScores.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('sidebar-section-dot-honors')).toBeNull();

    // Teacher can still close the active page's section -> blue dot appears on its header
    fireEvent.click(headerHonors);
    expect(headerHonors.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('sidebar-section-dot-honors')).toBeTruthy();
  });
});

describe('AppleSidebar NAV_ITEMS', () => {
  it('has the exact sidebar order and Khmer labels including monthlyResults, honorRoll, and certificates', () => {
    expect(NAV_ITEMS.map((item) => item.id)).toEqual([
      'dashboard',
      'students',
      'roster',
      'attendance',
      'scores',
      'subjectScoreEntry',
      'monthlyResults',
      'reportCards',
      'honorRoll',
      'certificates',
      'cards',
      'branchCommittee',
      'cleaningDuty',
      'dutyRoster',
      'classCommittee',
      'studentFillSheet',
      'settings',
    ]);
    expect(NAV_ITEMS.map((item) => item.label)).toEqual([
      'ផ្ទាំងដើម',
      'សិស្ស',
      'បញ្ជីហៅឈ្មោះ',
      'បញ្ជីវត្តមាន',
      'បញ្ជីពិន្ទុ',
      'បញ្ជីបំពេញពិន្ទុ',
      'លទ្ធផលប្រចាំខែ',
      'សិក្សាបត្រ',
      'តារាងកិត្តិយស',
      'ប័ណ្ណសរសើរ',
      'កាតសិស្ស',
      'គណៈកម្មាធិការសាខា',
      'វេនសម្អាតថ្នាក់',
      'បំណែងចែកភារកិច្ច',
      'គណៈកម្មការថ្នាក់',
      'ផែនការរៀនសូត្រសិស្ស',
      'ការកំណត់',
    ]);
  });

  it('inserts គ្រប់គ្រងអ្នកប្រើ right above ការកំណត់ only when isAdmin is true', () => {
    expect(getNavItems(false).map((item) => item.id)).not.toContain('adminUsers');
    const adminItems = getNavItems(true);
    expect(adminItems.map((item) => item.id)).toEqual([
      'dashboard',
      'students',
      'roster',
      'attendance',
      'scores',
      'subjectScoreEntry',
      'monthlyResults',
      'reportCards',
      'honorRoll',
      'certificates',
      'cards',
      'branchCommittee',
      'cleaningDuty',
      'dutyRoster',
      'classCommittee',
      'studentFillSheet',
      'adminUsers',
      'settings',
    ]);
    expect(adminItems.find((item) => item.id === 'adminUsers')?.label).toBe('គ្រប់គ្រងអ្នកប្រើ');
  });

  it('returns only attendance, students, settings (+ adminUsers for admins) for phone navigation', () => {
    expect(getPhoneNavItems(false).map((item) => item.id)).toEqual([
      'attendance',
      'students',
      'settings',
    ]);
    expect(getPhoneNavItems(false).map((item) => item.label)).toEqual([
      'បញ្ជីវត្តមាន',
      'សិស្ស',
      'ការកំណត់',
    ]);
    expect(getPhoneNavItems(true).map((item) => item.id)).toEqual([
      'attendance',
      'students',
      'settings',
      'adminUsers',
    ]);
    expect(getPhoneNavItems(true).map((item) => item.label)).toEqual([
      'បញ្ជីវត្តមាន',
      'សិស្ស',
      'ការកំណត់',
      'អ្នកប្រើ',
    ]);

    expect(isPhoneAllowedView('attendance', false)).toBe(true);
    expect(isPhoneAllowedView('students', false)).toBe(true);
    expect(isPhoneAllowedView('settings', false)).toBe(true);
    expect(isPhoneAllowedView('adminUsers', false)).toBe(false);
    expect(isPhoneAllowedView('adminUsers', true)).toBe(true);
    expect(isPhoneAllowedView('dashboard', true)).toBe(false);
    expect(isPhoneAllowedView('scores', true)).toBe(false);
    expect(isPhoneAllowedView('subjectScoreEntry', true)).toBe(false);
    expect(isPhoneAllowedView('reportCards', true)).toBe(false);
    expect(isPhoneAllowedView('cards', true)).toBe(false);
    expect(isPhoneAllowedView('cleaningDuty', true)).toBe(false);
  });
});
