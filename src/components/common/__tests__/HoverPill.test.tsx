// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { useHoverPill } from '../HoverPill';

const Demo = () => {
  const { containerProps, pill } = useHoverPill<HTMLElement>();
  return (
    <nav {...containerProps}>
      <button data-hover-item>A</button>
      <button data-hover-item aria-current="page">B</button>
      {pill}
    </nav>
  );
};

describe('useHoverPill', () => {
  afterEach(cleanup);
  it('shows the pill on hover and hides on leave', () => {
    const { container, getByText } = render(<Demo />);
    const pill = container.querySelector('.hover-pill') as HTMLElement;
    fireEvent.mouseOver(getByText('A'));
    expect(pill.style.opacity).toBe('1');
    fireEvent.mouseLeave(container.querySelector('nav')!);
    expect(pill.style.opacity).toBe('0');
  });
  it('does not show the pill over the active item', () => {
    const { container, getByText } = render(<Demo />);
    const pill = container.querySelector('.hover-pill') as HTMLElement;
    fireEvent.mouseOver(getByText('B'));
    expect(pill.style.opacity).toBe('0');
  });
});
