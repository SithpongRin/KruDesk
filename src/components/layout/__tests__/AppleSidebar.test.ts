import { describe, it, expect } from 'vitest';
import {
  NAV_ITEMS,
  getNavItems,
  getPhoneNavItems,
  isPhoneAllowedView,
  NAV_SECTIONS,
  NAV_TOP_ITEMS,
  NAV_BOTTOM_ITEMS,
  SIDEBAR_SECTIONS_STORAGE_KEY,
  defaultSectionState,
  loadSectionState,
  saveSectionState,
  isSectionExpanded,
} from '../AppleSidebar';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => (data.has(k) ? (data.get(k) as string) : null),
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe('AppleSidebar NAV_SECTIONS', () => {
  it('groups desktop items into 4 sections with dashboard on top and admin/settings pinned bottom', () => {
    expect(NAV_TOP_ITEMS).toEqual(['dashboard']);
    expect(NAV_SECTIONS.map((s) => [s.label, s.items])).toEqual([
      ['សិស្ស និងថ្នាក់', ['students', 'roster', 'cards']],
      ['វត្តមាន និងពិន្ទុ', ['attendance', 'scores', 'monthlyResults']],
      ['កិត្តិយស និងរង្វាន់', ['honorRoll', 'certificates']],
      ['ការងារថ្នាក់', ['branchCommittee', 'cleaningDuty']],
    ]);
    expect(NAV_BOTTOM_ITEMS).toEqual(['adminUsers', 'settings']);
    const grouped = [...NAV_TOP_ITEMS, ...NAV_SECTIONS.flatMap((s) => s.items), ...NAV_BOTTOM_ITEMS];
    expect([...grouped].sort()).toEqual(getNavItems(true).map((i) => i.id).sort());
  });

  it('persists open/closed state in localStorage key krudesk.sidebarSections', () => {
    const storage = memoryStorage();
    expect(loadSectionState(storage)).toEqual(defaultSectionState());
    saveSectionState({ ...defaultSectionState(), honors: false }, storage);
    expect(JSON.parse(storage.getItem(SIDEBAR_SECTIONS_STORAGE_KEY) as string).honors).toBe(false);
    expect(loadSectionState(storage).honors).toBe(false);
    expect(loadSectionState(storage).studentsClass).toBe(true);
    storage.setItem(SIDEBAR_SECTIONS_STORAGE_KEY, '{bad json');
    expect(loadSectionState(storage)).toEqual(defaultSectionState());
  });

  it('always expands the section containing the active view', () => {
    const honors = NAV_SECTIONS.find((s) => s.id === 'honors')!;
    const closed = { ...defaultSectionState(), honors: false };
    expect(isSectionExpanded(honors, closed, 'dashboard')).toBe(false);
    expect(isSectionExpanded(honors, closed, 'certificates')).toBe(true);
    expect(isSectionExpanded(honors, defaultSectionState(), 'dashboard')).toBe(true);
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
      'monthlyResults',
      'honorRoll',
      'certificates',
      'cards',
      'branchCommittee',
      'cleaningDuty',
      'settings',
    ]);
    expect(NAV_ITEMS.map((item) => item.label)).toEqual([
      'ផ្ទាំងដើម',
      'សិស្ស',
      'បញ្ជីហៅឈ្មោះ',
      'បញ្ជីវត្តមាន',
      'បញ្ជីពិន្ទុ',
      'លទ្ធផលប្រចាំខែ',
      'តារាងកិត្តិយស',
      'ប័ណ្ណសរសើរ',
      'កាតសិស្ស',
      'គណៈកម្មាធិការសាខា',
      'វេនសម្អាតថ្នាក់',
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
      'monthlyResults',
      'honorRoll',
      'certificates',
      'cards',
      'branchCommittee',
      'cleaningDuty',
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
    expect(isPhoneAllowedView('cards', true)).toBe(false);
    expect(isPhoneAllowedView('cleaningDuty', true)).toBe(false);
  });
});
