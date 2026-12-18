// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppleSidebar } from '../AppleSidebar';
import { AppleHeader } from '../AppleHeader';
import { SIDEBAR_PINNED_STORAGE_KEY, useAppStore } from '../../../store/useAppStore';
import type { Profile } from '../../../types/domain';

const profile = { id: 1, teacherName: 'គ្រូ', schoolName: 'សាលា' } as unknown as Profile;

describe('Collapsible sidebar', () => {
  beforeEach(() => {
    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
    useAppStore.setState({ sidebarPinned: true });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('toggle closes and reopens, and the choice is saved', () => {
    render(<AppleSidebar profile={profile} />);
    const aside = screen.getByTestId('sidebar');
    expect(aside.getAttribute('data-pinned')).toBe('true');
    fireEvent.click(screen.getByTestId('sidebar-toggle'));
    expect(useAppStore.getState().sidebarPinned).toBe(false);
    expect(window.localStorage.getItem(SIDEBAR_PINNED_STORAGE_KEY)).toBe('0');
    expect(screen.getByTestId('sidebar').className).toContain('-translate-x-full');
    useAppStore.getState().toggleSidebarPinned();
    expect(window.localStorage.getItem(SIDEBAR_PINNED_STORAGE_KEY)).toBe('1');
  });

  it('hover on the left edge peeks, leaving hides', () => {
    useAppStore.setState({ sidebarPinned: false });
    render(<AppleSidebar profile={profile} />);
    const aside = screen.getByTestId('sidebar');
    expect(aside.className).toContain('-translate-x-full');
    fireEvent.mouseEnter(screen.getByTestId('sidebar-hover-zone'));
    expect(screen.getByTestId('sidebar').className).toContain('translate-x-0');
    expect(screen.getByTestId('sidebar').className).toContain('fixed');
    fireEvent.mouseLeave(screen.getByTestId('sidebar'));
    expect(screen.getByTestId('sidebar').className).toContain('-translate-x-full');
  });

  it('header button pins the sidebar open again', () => {
    useAppStore.setState({ sidebarPinned: false });
    render(<AppleHeader />);
    fireEvent.click(screen.getByTestId('header-sidebar-toggle'));
    expect(useAppStore.getState().sidebarPinned).toBe(true);
  });
});
