// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { useState } from 'react';
import { AppleDatePicker } from '../AppleDatePicker';
import { pickDate } from '../../../test-utils/pickDate';

const Harness = ({ initial = '', max, onSpy }: { initial?: string; max?: string; onSpy?: (v: string) => void }) => {
  const [v, setV] = useState(initial);
  return (
    <AppleDatePicker
      aria-label="កាលបរិច្ឆេទ"
      value={v}
      max={max}
      onChange={(x) => {
        setV(x);
        onSpy?.(x);
      }}
    />
  );
};

describe('AppleDatePicker', () => {
  afterEach(cleanup);

  it('shows the date in Khmer and keeps ISO as the value', () => {
    render(<Harness initial="2026-11-02" />);
    const t = screen.getByLabelText('កាលបរិច្ឆេទ');
    expect(t.textContent).toBe('2 វិច្ឆិកា 2026');
    expect(t.dataset.value).toBe('2026-11-02');
  });

  it('shows a Khmer placeholder when empty', () => {
    render(<Harness />);
    expect(screen.getByLabelText('កាលបរិច្ឆេទ').textContent).toBe('ជ្រើសរើសកាលបរិច្ឆេទ');
  });

  it('opens a Khmer calendar and picks a day', () => {
    const spy = vi.fn();
    render(<Harness initial="2026-11-02" onSpy={spy} />);
    fireEvent.click(screen.getByLabelText('កាលបរិច្ឆេទ'));
    expect(screen.getByTestId('date-picker-title').textContent).toBe('វិច្ឆិកា 2026');
    expect(screen.getByText('អា')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-date="2026-11-15"]')!);
    expect(spy).toHaveBeenCalledWith('2026-11-15');
    expect(document.querySelector('[role="gridcell"]')).toBeNull();
  });

  it('navigates months with the chevrons and pickDate helper', () => {
    const spy = vi.fn();
    render(<Harness initial="2026-11-02" onSpy={spy} />);
    pickDate(screen.getByLabelText('កាលបរិច្ឆេទ'), '2027-01-09');
    expect(spy).toHaveBeenCalledWith('2027-01-09');
  });

  it('Today button selects today', () => {
    const spy = vi.fn();
    render(<Harness onSpy={spy} />);
    fireEvent.click(screen.getByLabelText('កាលបរិច្ឆេទ'));
    fireEvent.click(screen.getByText('ថ្ងៃនេះ'));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('keyboard: arrows move, Enter picks, Escape closes', () => {
    const spy = vi.fn();
    render(<Harness initial="2026-11-02" onSpy={spy} />);
    const t = screen.getByLabelText('កាលបរិច្ឆេទ');
    fireEvent.keyDown(t, { key: 'ArrowDown' });
    const grid = document.querySelector('[role="grid"]')!;
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    fireEvent.keyDown(grid, { key: 'Enter' });
    expect(spy).toHaveBeenCalledWith('2026-11-10');
    fireEvent.click(t);
    fireEvent.keyDown(document.querySelector('[role="dialog"]')!, { key: 'Escape' });
    expect(document.querySelector('[role="grid"]')).toBeNull();
  });

  it('disables days after max', () => {
    render(<Harness initial="2026-11-02" max="2026-11-10" />);
    fireEvent.click(screen.getByLabelText('កាលបរិច្ឆេទ'));
    expect((document.querySelector('[data-date="2026-11-11"]') as HTMLButtonElement).disabled).toBe(true);
    expect((document.querySelector('[data-date="2026-11-10"]') as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByLabelText('ខែបន្ទាប់') as HTMLButtonElement).disabled).toBe(true);
  });
});
