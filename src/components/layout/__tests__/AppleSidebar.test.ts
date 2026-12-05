import { describe, it, expect } from 'vitest';
import {
  NAV_ITEMS,
  getNavItems,
  getPhoneNavItems,
  isPhoneAllowedView,
} from '../AppleSidebar';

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
