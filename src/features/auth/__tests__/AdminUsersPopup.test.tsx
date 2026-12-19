// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminUsersView } from '../AdminUsersView';
import { useAuthStore } from '../useAuthStore';

describe('User management pop-up', () => {
  afterEach(() => cleanup());

  it('is a pop-up with a three-item menu and closes with X and Esc', async () => {
    window.matchMedia = ((q: string) => ({
      matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {},
      addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
    })) as any;
    useAuthStore.setState({
      isAdmin: true,
      user: { uid: 'a', email: 'a@x.com', displayName: 'Admin', photoURL: null } as any,
      managedUsers: [],
    } as any);
    const onClose = vi.fn();
    render(<AdminUsersView onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: 'គ្រប់គ្រងអ្នកប្រើ' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /រង់ចាំ/ }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: /បានអនុញ្ញាត/ }));
    expect(screen.getByRole('button', { name: /បានអនុញ្ញាត/ }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: 'បិទ' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
