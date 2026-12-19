import React, { useState } from 'react';
import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';

interface AppleCardProps {
  children: React.ReactNode;
  className?: string;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerAction?: React.ReactNode;
  variant?: 'elevated' | 'glass' | 'flat';
  noPadding?: boolean;
  /** When set, the card folds/unfolds from its header and remembers its state in localStorage under this key. */
  collapseKey?: string;
  /** Initial state when nothing is stored yet (default: closed). */
  defaultOpen?: boolean;
}

const COLLAPSE_PREFIX = 'krudesk.card.';

function readOpen(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(COLLAPSE_PREFIX + key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

export const AppleCard: React.FC<AppleCardProps> = ({
  children,
  className,
  title,
  subtitle,
  headerAction,
  variant = 'elevated',
  noPadding = false,
  collapseKey,
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(() => (collapseKey ? readOpen(collapseKey, defaultOpen) : true));
  const collapsible = !!collapseKey;
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(COLLAPSE_PREFIX + collapseKey!, next ? '1' : '0');
    } catch {
      /* storage unavailable: state just isn't remembered */
    }
  };
  const variantClasses = {
    elevated:
      'bg-white border border-black/[0.06] shadow-[0_2px_12px_rgba(0,0,0,0.04)] hover:shadow-[0_6px_24px_rgba(0,0,0,0.07)] hover:-translate-y-0.5 transition-[transform,box-shadow] duration-200 dark:bg-[#1c1c1e] dark:border-white/[0.08]',
    glass:
      'bg-white/70 backdrop-blur-xl border border-white/60 shadow-[0_4px_24px_rgba(0,0,0,0.03)] dark:bg-[#1c1c1e]/80 dark:border-white/[0.08]',
    flat:
      'bg-[#f5f5f7] border border-black/[0.04] dark:bg-white/[0.04] dark:border-white/[0.06]',
  };

  return (
    <div className={clsx('ui-card rounded-2xl overflow-hidden', variantClasses[variant], className)}>
      {(title || subtitle || headerAction) && (
        <div
          className={clsx(
            'flex items-center justify-between gap-4 px-6 py-4 dark:border-white/[0.06]',
            (!collapsible || open) && 'border-b border-black/[0.04]',
            collapsible && 'cursor-pointer select-none',
          )}
          {...(collapsible
            ? {
                role: 'button',
                tabIndex: 0,
                'aria-expanded': open,
                onClick: toggle,
                onKeyDown: (e: React.KeyboardEvent) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    toggle();
                  }
                },
              }
            : {})}
        >
          <div className="min-w-0">
            {title && (
              <h3 className="text-base font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] tracking-tight">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-xs text-[#86868b] dark:text-[#98989d] mt-0.5">{subtitle}</p>
            )}
          </div>
          <div className="shrink-0 flex items-center gap-2">
            {headerAction && (
              <div onClick={collapsible ? (e) => e.stopPropagation() : undefined}>{headerAction}</div>
            )}
            {collapsible && (
              <ChevronDown
                size={18}
                aria-hidden="true"
                className={clsx('text-[#86868b] transition-transform duration-200', open && 'rotate-180')}
              />
            )}
          </div>
        </div>
      )}
      <div className={noPadding ? '' : 'p-6'} hidden={!open}>
        {children}
      </div>
    </div>
  );
};
