// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, act } from '@testing-library/react';
import { UpdatePrompt } from '../UpdatePrompt';
import { useAppStore } from '../../../store/useAppStore';
import { resetAppUpdateState, setApplyUpdate } from '../../../lib/appUpdate';

const setVisibility = (v: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

afterEach(cleanup);

describe('UpdatePrompt', () => {
  beforeEach(() => {
    resetAppUpdateState();
    useAppStore.setState({ appUpdateReady: false, appUpdateDismissed: false });
  });

  it('is hidden when no update is waiting', () => {
    render(<UpdatePrompt />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a centered pop-up and Update applies the update', async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    setApplyUpdate(apply);
    useAppStore.setState({ appUpdateReady: true });
    render(<UpdatePrompt />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ធ្វើបច្ចុប្បន្នភាព/ }));
    });
    expect(apply).toHaveBeenCalledWith(true);
  });

  it('Later hides it without applying, and it returns when the tab is visible again', () => {
    const apply = vi.fn();
    setApplyUpdate(apply);
    useAppStore.setState({ appUpdateReady: true });
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'ពេលក្រោយ' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(apply).not.toHaveBeenCalled();
    act(() => setVisibility('hidden'));
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => setVisibility('visible'));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('the X button also only hides it, and it comes back on return', () => {
    useAppStore.setState({ appUpdateReady: true });
    render(<UpdatePrompt />);
    fireEvent.click(screen.getByRole('button', { name: 'បិទ' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => setVisibility('visible'));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
