// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { AppleSelect } from '../AppleSelect';

afterEach(cleanup);

const options = [
  { value: 1, label: 'មករា' },
  { value: 2, label: 'កុម្ភៈ' },
  { value: 3, label: 'មីនា' },
];

describe('AppleSelect', () => {
  it('opens, marks the selected item, picks by click and closes', () => {
    const onChange = vi.fn();
    render(<AppleSelect aria-label="ជ្រើសខែ" value={2} options={options} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('ជ្រើសខែ', { selector: 'button' }));
    expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByText('មីនា'));
    expect(onChange).toHaveBeenCalledWith(3);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('supports keyboard (arrows + Enter, Escape) and click outside', () => {
    const onChange = vi.fn();
    render(<AppleSelect aria-label="ជ្រើសខែ" value={1} options={options} onChange={onChange} />);
    const btn = screen.getByRole('combobox');
    fireEvent.keyDown(btn, { key: 'ArrowDown' });
    fireEvent.keyDown(btn, { key: 'ArrowDown' });
    fireEvent.keyDown(btn, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(2);
    fireEvent.keyDown(btn, { key: 'Enter' });
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.keyDown(btn, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(btn);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
