import React, { useEffect, useRef, useState } from 'react';
import { Info, MoreHorizontal } from 'lucide-react';
import { AppleButton } from '../common/AppleButton';

export interface OverflowMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  title?: string;
}

/** Small (i) button that reveals helper text on click without cluttering the header. */
export const InfoHint: React.FC<{ text: string; label?: string }> = ({
  text,
  label = 'ព័ត៌មានជំនួយ',
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        title={text}
        onClick={() => setOpen((v) => !v)}
        className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[#86868b] hover:text-[#1d1d1f] dark:text-[#98989d] dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition-colors"
      >
        <Info size={14} />
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute left-0 top-full mt-1.5 z-40 w-72 sm:w-80 rounded-2xl bg-white dark:bg-[#2c2c2e] border border-black/[0.08] dark:border-white/[0.12] shadow-xl p-3 text-xs font-kantumruy text-[#1d1d1f] dark:text-[#f5f5f7] leading-relaxed"
        >
          {text}
        </div>
      )}
    </div>
  );
};

/** Compact «⋯ ច្រើនទៀត» dropdown for secondary/rarely used toolbar actions. */
export const HeaderOverflowMenu: React.FC<{
  items: OverflowMenuItem[];
  label?: string;
  testId?: string;
}> = ({ items, label = 'ច្រើនទៀត', testId }) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  if (items.length === 0) return null;

  return (
    <div ref={wrapRef} className="relative">
      <AppleButton
        type="button"
        variant="secondary"
        size="sm"
        icon={<MoreHorizontal size={14} />}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={testId}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </AppleButton>
      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-1.5 min-w-52 rounded-2xl bg-white dark:bg-[#2c2c2e] border border-black/[0.08] dark:border-white/[0.12] shadow-xl py-1.5 z-40"
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              title={item.title}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className="w-full px-3.5 py-2 text-left text-xs font-kantumruy text-[#1d1d1f] dark:text-[#f5f5f7] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-45 disabled:pointer-events-none flex items-center gap-2 whitespace-nowrap"
            >
              {item.icon && <span className="shrink-0 text-[#6e6e73] dark:text-[#98989d]">{item.icon}</span>}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface PageHeaderProps {
  title: React.ReactNode;
  badges?: React.ReactNode;
  subtitle?: React.ReactNode;
  hint?: string;
  actions?: React.ReactNode;
}

/** Consistent desktop page header: title (+ badges + optional info hint) left; ordered controls right. */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  badges,
  subtitle,
  hint,
  actions,
}) => (
  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
    <div className="min-w-0">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-xl font-bold text-[#1d1d1f] dark:text-[#f5f5f7] font-kantumruy tracking-wide">
          {title}
        </h1>
        {badges}
        {hint && <InfoHint text={hint} />}
      </div>
      {subtitle && (
        <div className="text-xs text-[#86868b] dark:text-[#98989d] mt-1 flex flex-wrap items-center gap-2">
          {subtitle}
        </div>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);
