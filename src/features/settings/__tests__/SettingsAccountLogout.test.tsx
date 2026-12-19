// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { clearAllAppData, db } from '../../../db/database';
import { useAuthStore } from '../../auth/useAuthStore';
import { SettingsView } from '../SettingsView';

describe('Settings → គណនី Google card (logout moved here from the top bar)', () => {
  beforeEach(async () => {
    await db.open();
    await clearAllAppData(db);
  });
  afterEach(() => cleanup());

  it('shows the account and asks for confirmation before signing out', () => {
    const signOutSpy = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({
      user: { uid: 'u1', email: 'teacher@example.com', displayName: 'Teacher', photoURL: null } as any,
      signOut: signOutSpy,
    });
    render(
      <SettingsView
        profile={{ teacherName: 'គ្រូ', schoolName: 'សាលា', directorName: 'នាយក', academicYear: '2026-2027' }}
      />,
    );
    fireEvent.click(screen.getByText('គណនី Google ដែលកំពុងប្រើប្រាស់'));
    expect(screen.getByText('teacher@example.com')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'ចាកចេញ' }));
    expect(screen.getByText('ចាកចេញពីគណនី?')).toBeTruthy();
    expect(signOutSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'បោះបង់' }));
    expect(screen.queryByText('ចាកចេញពីគណនី?')).toBeNull();
    expect(signOutSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'ចាកចេញ' }));
    const buttons = screen.getAllByRole('button', { name: 'ចាកចេញ' });
    fireEvent.click(buttons[buttons.length - 1]);
    expect(signOutSpy).toHaveBeenCalledTimes(1);
  });
});
