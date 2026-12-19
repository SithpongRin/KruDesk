// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clearAllAppData, db } from '../../../db/database';
import { useAuthStore } from '../../auth/useAuthStore';
import { useAppStore } from '../../../store/useAppStore';
import { SettingsView } from '../SettingsView';

const profile = { teacherName: 'គ្រូ', schoolName: 'សាលា', directorName: 'នាយក', academicYear: '2026-2027' };

describe('Settings pop-up with side menu', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData(db);
    useAuthStore.setState({ user: null } as any);
    // desktop viewport (useIsPhone reads matchMedia)
    window.matchMedia = ((q: string) => ({
      matches: false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    })) as any;
  });
  afterEach(() => cleanup());

  it('shows a menu of sections and the first section directly (no collapsing)', () => {
    render(<SettingsView profile={profile} onClose={() => {}} />);
    const menu = screen.getByRole('navigation', { name: 'ផ្នែកការកំណត់' });
    expect(menu).toBeTruthy();
    expect(screen.getByRole('button', { name: /ព័ត៌មានគ្រូ និងសាលា/ }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: /ជំនួយការ AI/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /វត្តមាន និងថ្ងៃឈប់/ })).toBeTruthy();
    // first section content is visible straight away
    expect(screen.getByText('ប្រើដោយស្វ័យប្រវត្តិលើក្បាលក្រដាស ហត្ថលេខា និងកាតសិស្ស')).toBeVisible();
  });

  it('switches the section on the right when a menu item is clicked', () => {
    render(<SettingsView profile={profile} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /បង្ហាញ/ }));
    expect(screen.getByText('កំណត់រូបរាងអេក្រង់ និងទម្រង់លេខ')).toBeVisible();
    expect(screen.queryByText('ប្រើដោយស្វ័យប្រវត្តិលើក្បាលក្រដាស ហត្ថលេខា និងកាតសិស្ស')).toBeNull();
  });

  it('closes with the X button, Esc and a click outside', async () => {
    for (const how of ['x', 'esc', 'outside'] as const) {
      const onClose = vi.fn();
      render(<SettingsView profile={profile} onClose={onClose} />);
      if (how === 'x') fireEvent.click(screen.getByRole('button', { name: 'បិទ' }));
      if (how === 'esc') fireEvent.keyDown(window, { key: 'Escape' });
      if (how === 'outside') fireEvent.click(screen.getByTestId('settings-backdrop'));
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      cleanup();
    }
  });
});

describe('Settings pop-up on a phone', () => {
  it('shows the menu as a list, opens a section on tap and goes back', () => {
    window.matchMedia = ((q: string) => ({
      matches: true,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    })) as any;
    render(<SettingsView profile={profile} onClose={() => {}} />);
    expect(screen.queryByTestId('settings-content')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /បង្ហាញ/ }));
    expect(screen.getByTestId('settings-content')).toBeTruthy();
    expect(screen.getByText('កំណត់រូបរាងអេក្រង់ និងទម្រង់លេខ')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'ត្រឡប់ក្រោយ' }));
    expect(screen.queryByTestId('settings-content')).toBeNull();
    cleanup();
  });
});

describe('store: Settings opens over the current view', () => {
  it('remembers the view it was opened from', () => {
    useAppStore.setState({ activeView: 'scores', settingsReturnView: null, hasUnsavedAttendance: false });
    useAppStore.getState().setActiveView('settings');
    expect(useAppStore.getState().activeView).toBe('settings');
    expect(useAppStore.getState().settingsReturnView).toBe('scores');
    useAppStore.getState().setActiveView('settings');
    expect(useAppStore.getState().settingsReturnView).toBe('scores');
  });

  it('opens even with unsaved attendance (that view stays mounted underneath)', () => {
    useAppStore.setState({ activeView: 'attendance', hasUnsavedAttendance: true, pendingViewAfterLeaveConfirm: null });
    useAppStore.getState().setActiveView('settings');
    expect(useAppStore.getState().activeView).toBe('settings');
    expect(useAppStore.getState().pendingViewAfterLeaveConfirm).toBeNull();
  });
});

describe('store: user panel is a pop-up too', () => {
  it('opens over the current view and remembers where it came from', () => {
    useAppStore.setState({ activeView: 'students', settingsReturnView: null, hasUnsavedAttendance: false });
    useAppStore.getState().setActiveView('adminUsers');
    expect(useAppStore.getState().activeView).toBe('adminUsers');
    expect(useAppStore.getState().settingsReturnView).toBe('students');
  });
});
