// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppleSidebar } from '../AppleSidebar';
import { useAuthStore } from '../../../features/auth/useAuthStore';
import { useAppStore } from '../../../store/useAppStore';

afterEach(() => {
  cleanup();
  useAuthStore.setState({ isAdmin: false });
});

const profile = {
  teacherName: 'គ្រូ',
  schoolName: 'សាលា',
  directorName: 'នាយក',
  academicYear: '2026-2027',
};

describe('Sidebar bottom icon row', () => {
  it('shows settings + Telegram as icon-only buttons with Khmer labels (non-admin)', () => {
    render(<AppleSidebar profile={profile} />);
    const row = screen.getByTestId('sidebar-actions');
    expect(row.children.length).toBe(2);
    const settings = screen.getByTestId('sidebar-action-settings');
    expect(settings.getAttribute('aria-label')).toBe('ការកំណត់');
    expect(settings.getAttribute('title')).toBe('ការកំណត់');
    expect(settings.textContent).toBe('');
    expect(screen.queryByTestId('sidebar-action-adminUsers')).toBeNull();
    expect(screen.getByTestId('sidebar-contact-telegram').getAttribute('aria-label')).toBe(
      'ទាក់ទង Admin (Telegram)'
    );
  });

  it('adds the users button for admins and keeps navigation working', () => {
    useAuthStore.setState({ isAdmin: true });
    render(<AppleSidebar profile={profile} />);
    const row = screen.getByTestId('sidebar-actions');
    expect(row.children.length).toBe(3);
    const users = screen.getByTestId('sidebar-action-adminUsers');
    expect(users.getAttribute('aria-label')).toBe('គ្រប់គ្រងអ្នកប្រើ');
    fireEvent.click(users);
    expect(useAppStore.getState().activeView).toBe('adminUsers');
  });
});
