import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface AppleSelectOption<T extends string | number> {
  value: T;
  label: string;
}

interface Props<T extends string | number> {
  value: T | null;
  options: AppleSelectOption<T>[];
  onChange: (value: T) => void;
  'aria-label': string;
  placeholder?: string;
  disabled?: boolean;
  /** Extra classes for the trigger button (size/colour). */
  className?: string;
  /** Extra classes for the open list (width limits). */
  menuClassName?: string;
  align?: 'left' | 'right';
}

/** One shared dropdown (replaces native <select>): rounded, glass-aware, keyboard + click-outside. */
export function AppleSelect<T extends string | number>({
  value,
  options,
  onChange,
  placeholder,
  disabled,
  className = '',
  menuClassName = '',
  align = 'left',
  ...rest
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; right: number; minWidth: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos({
      top: r.bottom + 6,
      left: r.left,
      right: Math.max(8, window.innerWidth - r.right),
      minWidth: Math.max(r.width, 120),
    });
  }, []);

  const openMenu = () => {
    if (disabled || options.length === 0) return;
    place();
    setActive(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };
  const choose = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    close();
  };

  useLayoutEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onMove = () => place();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, place]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive((a) => Math.min(options.length - 1, a + 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActive((a) => Math.max(0, a - 1));
        break;
      case 'Home':
        e.preventDefault();
        setActive(0);
        break;
      case 'End':
        e.preventDefault();
        setActive(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        choose(active);
        break;
      case 'Escape':
        e.preventDefault();
        close();
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={rest['aria-label']}
        disabled={disabled}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={`kd-select-trigger inline-flex items-center gap-1 min-w-0 bg-transparent font-medium text-[#1d1d1f] dark:text-[#f5f5f7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3]/50 rounded-full cursor-pointer disabled:opacity-50 ${className}`}
      >
        <span className="truncate">{selected ? selected.label : placeholder ?? ''}</span>
        <ChevronDown
          size={12}
          className={`text-[#86868b] shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            aria-label={rest['aria-label']}
            style={{
              position: 'fixed',
              top: pos.top,
              minWidth: pos.minWidth,
              maxWidth: 'calc(100vw - 16px)',
              ...(align === 'right' ? { right: pos.right } : { left: Math.min(pos.left, window.innerWidth - pos.minWidth - 8) }),
            }}
            className={`kd-select-menu motion-pop-in z-[1000] max-h-64 overflow-y-auto p-1.5 rounded-2xl border border-black/[0.06] dark:border-white/[0.12] bg-white/95 dark:bg-[#2c2c2e]/95 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.16)] ${menuClassName}`}
          >
            {options.map((o, i) => {
              const isSel = i === selectedIndex;
              return (
                <div
                  key={String(o.value)}
                  role="option"
                  aria-selected={isSel}
                  data-active={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                  className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs cursor-pointer whitespace-nowrap transition-colors ${
                    i === active ? 'bg-black/[0.05] dark:bg-white/[0.1]' : ''
                  } ${isSel ? 'font-semibold text-[#0071e3] dark:text-[#4da3ff]' : 'text-[#1d1d1f] dark:text-[#f5f5f7]'}`}
                >
                  <span>{o.label}</span>
                  {isSel && <Check size={14} className="shrink-0" />}
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
