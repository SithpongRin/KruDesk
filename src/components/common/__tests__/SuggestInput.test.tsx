// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { SuggestInput } from '../SuggestInput';

afterEach(cleanup);

const roles = ['ប្រធាន', 'អនុប្រធាន', 'លេខា'];

function Harness({ onChange }: { onChange?: (v: string) => void }) {
  const [v, setV] = useState('');
  return (
    <SuggestInput
      aria-label="តួនាទី"
      value={v}
      suggestions={roles}
      onChange={(x) => {
        setV(x);
        onChange?.(x);
      }}
    />
  );
}

describe('SuggestInput', () => {
  it('opens on focus showing all suggestions, picks by click, marks current with a check', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    expect(screen.getAllByRole('option')).toHaveLength(3);
    fireEvent.click(screen.getByText('អនុប្រធាន'));
    expect(onChange).toHaveBeenLastCalledWith('អនុប្រធាន');
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(input);
    const opts = screen.getAllByRole('option');
    expect(opts[1].getAttribute('aria-selected')).toBe('true');
    expect(opts[1].querySelector('svg')).toBeTruthy();
  });

  it('keeps free typing, supports arrows + Enter, Escape and outside click', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'តួនាទីផ្ទាល់ខ្លួន' } });
    expect(onChange).toHaveBeenLastCalledWith('តួនាទីផ្ទាល់ខ្លួន');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith('អនុប្រធាន');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(input);
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
