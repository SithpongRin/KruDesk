import { fireEvent, screen } from '@testing-library/react';

/** Test helper: open an AppleDatePicker trigger and click the day for `iso` (navigating months as needed). */
export function pickDate(trigger: HTMLElement, iso: string): void {
  fireEvent.click(trigger);
  for (let i = 0; i < 240; i++) {
    const cell = document.body.querySelector<HTMLElement>(`[role="gridcell"][data-date="${iso}"]`);
    if (cell) {
      fireEvent.click(cell);
      return;
    }
    const current = document.body.querySelector<HTMLElement>('[role="gridcell"]')?.dataset.date ?? iso;
    const label = current.slice(0, 7) < iso.slice(0, 7) ? 'ខែបន្ទាប់' : 'ខែមុន';
    fireEvent.click(screen.getByLabelText(label));
  }
  throw new Error(`pickDate: ${iso} not reachable`);
}
