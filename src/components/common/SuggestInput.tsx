import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

interface Props {
  value: string;
  suggestions: readonly string[];
  onChange: (value: string) => void;
  'aria-label': string;
  placeholder?: string;
  /** Classes for the text field (size/colour). */
  className?: string;
}

/** Text field with the app's styled suggestion list (free typing stays allowed). */
export function SuggestInput({ value, suggestions, onChange, placeholder, className = '', ...rest }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const skipFocusOpen = useRef(false);

  const selectedIndex = suggestions.indexOf(value);

  const place = useCallback(() => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos({ top: r.bottom + 4, left: r.left, width: r.width });
  }, []);

  const openMenu = () => {
    if (suggestions.length === 0) return;
    place();
    setOpen(true);
  };

  const choose = (i: number) => {
    const s = suggestions[i];
    if (s !== undefined) onChange(s);
    setOpen(false);
    setActive(-1);
    skipFocusOpen.current = true;
    inputRef.current?.focus();
    skipFocusOpen.current = false;
  };

  useLayoutEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => {
      const t = e.target as Node;
      if (wrapRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive(selectedIndex);
        openMenu();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive((a) => Math.min(suggestions.length - 1, a + 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActive((a) => Math.max(0, a - 1));
        break;
      case 'Enter':
        if (active >= 0) {
          e.preventDefault();
          choose(active);
        } else {
          setOpen(false);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setOpen(false);
        setActive(-1);
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  return (
    <div ref={wrapRef} className="relative min-w-0">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={rest['aria-label']}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          if (skipFocusOpen.current) return;
          setActive(selectedIndex);
          openMenu();
        }}
        onClick={() => !open && openMenu()}
        onKeyDown={onKeyDown}
        className={`${className} pr-7`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={`បើកបញ្ជី ${rest['aria-label']}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (open) setOpen(false);
          else {
            setActive(selectedIndex);
            openMenu();
            inputRef.current?.focus();
          }
        }}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-[#86868b]"
      >
        <ChevronDown size={12} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            aria-label={rest['aria-label']}
            style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, maxWidth: 'calc(100vw - 16px)' }}
            className="kd-select-menu motion-pop-in z-[1000] max-h-64 overflow-y-auto p-1.5 rounded-2xl border border-black/[0.06] dark:border-white/[0.12] bg-white/95 dark:bg-[#2c2c2e]/95 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.16)]"
          >
            {suggestions.map((s, i) => {
              const isSel = i === selectedIndex;
              return (
                <div
                  key={s}
                  role="option"
                  aria-selected={isSel}
                  data-active={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                  className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                    i === active ? 'bg-black/[0.05] dark:bg-white/[0.1]' : ''
                  } ${isSel ? 'font-semibold text-[#0071e3] dark:text-[#4da3ff]' : 'text-[#1d1d1f] dark:text-[#f5f5f7]'}`}
                >
                  <span>{s}</span>
                  {isSel && <Check size={14} className="shrink-0" />}
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
