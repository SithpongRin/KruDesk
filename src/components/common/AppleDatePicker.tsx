import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDateKey, getKhmerMonthName, toLocalDateKey } from '../../lib/khmerDate';

export const DATE_PICKER_TEXT = {
  placeholder: 'ជ្រើសរើសកាលបរិច្ឆេទ',
  today: 'ថ្ងៃនេះ',
  prevMonth: 'ខែមុន',
  nextMonth: 'ខែបន្ទាប់',
  weekdays: ['អា', 'ច', 'អ', 'ពុ', 'ព្រ', 'សុ', 'ស'],
} as const;

interface Props {
  /** ISO yyyy-mm-dd, or '' for no date. */
  value: string;
  onChange: (iso: string) => void;
  'aria-label': string;
  /** Latest / earliest selectable ISO date. */
  max?: string;
  min?: string;
  disabled?: boolean;
  placeholder?: string;
  /** Classes for the trigger button (replaces the default field look when given). */
  className?: string;
  /** Custom text for the trigger (default: Khmer date like «2 វិច្ឆិកា 2026»). */
  formatLabel?: (iso: string) => string;
  labelTestId?: string;
  /** Hide the calendar icon in the trigger. */
  hideIcon?: boolean;
  iconSize?: number;
  align?: 'left' | 'right';
  id?: string;
}

/** Khmer month name with Western digits, e.g. «2 វិច្ឆិកា 2027». */
export function formatPickerDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${getKhmerMonthName(m)} ${y}`;
}

const POP_W = 304;
const POP_H = 392;
const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

function parse(iso: string): { y: number; m: number; d: number } | null {
  if (!isIso(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

function addDays(iso: string, delta: number): string {
  const p = parse(iso)!;
  const dt = new Date(p.y, p.m - 1, p.d + delta, 12);
  return formatDateKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

function addMonths(iso: string, delta: number): string {
  const p = parse(iso)!;
  const first = new Date(p.y, p.m - 1 + delta, 1, 12);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12).getDate();
  return formatDateKey(first.getFullYear(), first.getMonth() + 1, Math.min(p.d, last));
}

/** Shared Khmer date field + calendar pop-over (replaces native <input type="date">). Stores ISO yyyy-mm-dd. */
export const AppleDatePicker: React.FC<Props> = ({
  value,
  onChange,
  max,
  min,
  disabled,
  placeholder = DATE_PICKER_TEXT.placeholder,
  className,
  formatLabel,
  labelTestId,
  hideIcon,
  iconSize = 14,
  align = 'left',
  id,
  ...rest
}) => {
  const todayKey = toLocalDateKey();
  const [open, setOpen] = useState(false);
  const [focusDate, setFocusDate] = useState(todayKey);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const gridId = useId();

  const outOfRange = useCallback((iso: string) => (!!min && iso < min) || (!!max && iso > max), [min, max]);

  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const h = Math.min(popRef.current?.offsetHeight || POP_H, vh - 16);
    const w = Math.min(POP_W, vw - 16);
    const below = vh - r.bottom - 14;
    const above = r.top - 14;
    let top: number;
    if (h <= below) top = r.bottom + 6;
    else if (h <= above) top = r.top - 6 - h;
    else top = below >= above ? r.bottom + 6 : r.top - 6 - h;
    top = Math.max(8, Math.min(top, vh - h - 8));
    const preferred = align === 'right' ? r.right - w : r.left;
    setPos({ top, left: Math.max(8, Math.min(preferred, vw - w - 8)) });
  }, [align]);

  const openPicker = () => {
    if (disabled) return;
    const start = isIso(value) ? value : outOfRange(todayKey) ? (max && todayKey > max ? max : min ?? todayKey) : todayKey;
    setFocusDate(start);
    place();
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };
  const choose = (iso: string) => {
    if (outOfRange(iso)) return;
    onChange(iso);
    close();
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || popRef.current?.contains(t)) return;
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

  // re-measure once the pop-over is rendered so it always fits inside the window
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place, focusDate]);

  // keep real DOM focus on the highlighted day so keyboard users (and screen readers) follow along
  useLayoutEffect(() => {
    if (!open) return;
    popRef.current?.querySelector<HTMLElement>(`[data-date="${focusDate}"]`)?.focus({ preventScroll: true });
  }, [open, focusDate]);

  const view = parse(focusDate)!;
  const cells = useMemo(() => {
    const first = new Date(view.y, view.m - 1, 1, 12);
    const lead = first.getDay();
    const days = new Date(view.y, view.m, 0, 12).getDate();
    const out: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) out.push(formatDateKey(view.y, view.m, d));
    while (out.length % 7) out.push(null);
    return out;
  }, [view.y, view.m]);

  const move = (iso: string) => setFocusDate(iso);
  const onGridKey = (e: React.KeyboardEvent) => {
    const map: Record<string, () => string> = {
      ArrowLeft: () => addDays(focusDate, -1),
      ArrowRight: () => addDays(focusDate, 1),
      ArrowUp: () => addDays(focusDate, -7),
      ArrowDown: () => addDays(focusDate, 7),
      PageUp: () => addMonths(focusDate, -1),
      PageDown: () => addMonths(focusDate, 1),
    };
    if (e.key in map) {
      e.preventDefault();
      move(map[e.key]());
    } else if (e.key === 'Home') {
      e.preventDefault();
      move(addDays(focusDate, -new Date(view.y, view.m - 1, view.d, 12).getDay()));
    } else if (e.key === 'End') {
      e.preventDefault();
      move(addDays(focusDate, 6 - new Date(view.y, view.m - 1, view.d, 12).getDay()));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(focusDate);
    }
  };
  const onPopKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };
  const onTriggerKey = (e: React.KeyboardEvent) => {
    if (!open && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      openPicker();
    }
  };

  const label = value && isIso(value) ? (formatLabel ? formatLabel(value) : formatPickerDate(value)) : '';
  const prevDisabled = !!min && formatDateKey(view.y, view.m, 1) <= min;
  const nextDisabled = !!max && formatDateKey(view.m === 12 ? view.y + 1 : view.y, view.m === 12 ? 1 : view.m + 1, 1) > max;

  return (
    <>
      <button
        ref={btnRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={rest['aria-label']}
        data-value={value}
        disabled={disabled}
        onClick={() => (open ? close(false) : openPicker())}
        onKeyDown={onTriggerKey}
        className={
          className ??
          'kd-date-trigger inline-flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3] disabled:opacity-40 cursor-pointer min-w-[150px]'
        }
      >
        <span data-testid={labelTestId} className={label ? '' : 'text-[#86868b]'}>
          {label || placeholder}
        </span>
        {!hideIcon && <Calendar size={iconSize} className="text-[#86868b] shrink-0" />}
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            aria-label={rest['aria-label']}
            onKeyDown={onPopKey}
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              width: POP_W,
              maxWidth: 'calc(100vw - 16px)',
            }}
            className="kd-select-menu kd-date-popover motion-pop-in z-[1000] p-4 rounded-3xl border border-black/[0.06] dark:border-white/[0.12] bg-white/95 dark:bg-[#2c2c2e]/95 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.16)]"
          >
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                aria-label={DATE_PICKER_TEXT.prevMonth}
                disabled={prevDisabled}
                onClick={() => move(addMonths(focusDate, -1))}
                className="kd-date-nav w-9 h-9 rounded-full flex items-center justify-center text-[#1d1d1f] dark:text-[#f5f5f7] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] disabled:opacity-30 transition-colors"
              >
                <ChevronLeft size={18} />
              </button>
              <div className="text-base font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]" aria-live="polite" data-testid="date-picker-title">
                {getKhmerMonthName(view.m)} {view.y}
              </div>
              <button
                type="button"
                aria-label={DATE_PICKER_TEXT.nextMonth}
                disabled={nextDisabled}
                onClick={() => move(addMonths(focusDate, 1))}
                className="kd-date-nav w-9 h-9 rounded-full flex items-center justify-center text-[#1d1d1f] dark:text-[#f5f5f7] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] disabled:opacity-30 transition-colors"
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="grid grid-cols-7 mb-1.5">
              {DATE_PICKER_TEXT.weekdays.map((w) => (
                <div key={w} className="text-center text-xs font-semibold text-[#6e6e73] dark:text-[#a1a1a6] py-1.5">
                  {w}
                </div>
              ))}
            </div>
            <div id={gridId} role="grid" className="grid grid-cols-7 gap-y-1" onKeyDown={onGridKey}>
              {cells.map((iso, i) => {
                if (!iso) return <div key={`b${i}`} />;
                const selected = iso === value;
                const isToday = iso === todayKey;
                const dis = outOfRange(iso);
                const day = Number(iso.slice(8));
                return (
                  <button
                    key={iso}
                    type="button"
                    role="gridcell"
                    data-date={iso}
                    aria-selected={selected}
                    aria-current={isToday ? 'date' : undefined}
                    aria-disabled={dis || undefined}
                    disabled={dis}
                    tabIndex={iso === focusDate ? 0 : -1}
                    onClick={() => choose(iso)}
                    className={`kd-date-day mx-auto w-10 h-10 rounded-full text-sm flex items-center justify-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3]/60 disabled:opacity-30 disabled:cursor-not-allowed ${
                      selected
                        ? 'bg-[#0071e3] text-white font-semibold shadow-[0_2px_8px_rgba(0,113,227,0.35)]'
                        : isToday
                          ? 'ring-2 ring-inset ring-[#0071e3] text-[#0071e3] dark:text-[#4da3ff] dark:ring-[#4da3ff] font-semibold hover:bg-[#0071e3]/10'
                          : 'text-[#1d1d1f] dark:text-[#f5f5f7] hover:bg-black/[0.06] dark:hover:bg-white/[0.1]'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-center mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.1]">
              <button
                type="button"
                disabled={outOfRange(todayKey)}
                onClick={() => choose(todayKey)}
                className="px-5 py-2 rounded-full text-sm font-semibold text-[#0071e3] dark:text-[#4da3ff] hover:bg-[#0071e3]/10 disabled:opacity-30 transition-colors"
              >
                {DATE_PICKER_TEXT.today}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
