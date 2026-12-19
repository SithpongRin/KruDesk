import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronRight, X } from 'lucide-react';
import clsx from 'clsx';
import { useIsPhone } from '../../utils/useIsPhone';
import { useHoverPill } from '../../components/common/HoverPill';

export interface SettingsMenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  /** Small count shown at the end of the item (e.g. pending users). */
  badge?: string;
}

interface SettingsShellProps {
  items: SettingsMenuItem[];
  section: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  /** Window title and menu label (default: ការកំណត់). */
  title?: string;
  children: React.ReactNode;
}

const CLOSE_MS = 160;

/**
 * Settings pop-up: large centred window with a section menu on the left and the selected
 * section on the right. On phones it is full screen: the menu is a list, tapping a section opens it.
 */
export const SettingsShell: React.FC<SettingsShellProps> = ({
  items,
  section,
  onSelect,
  onClose,
  title = 'ការកំណត់',
  children,
}) => {
  const isPhone = useIsPhone();
  const [closing, setClosing] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const requestClose = useCallback(() => {
    if (timer.current) return;
    setClosing(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      onClose();
    }, CLOSE_MS);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // A confirmation dialog on top handles Esc itself.
      if (document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length > 1) return;
      requestClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [requestClose]);

  const current = items.find((i) => i.id === section) ?? items[0];
  const showMenu = !isPhone || !detailOpen;
  const showDetail = !isPhone || detailOpen;

  const hoverPill = useHoverPill<HTMLElement>();
  const menu = (
    <nav
      aria-label={`ផ្នែក${title}`}
      className={clsx(
        'ui-settings-menu relative isolate overflow-y-auto p-3 space-y-1',
        isPhone
          ? 'flex-1'
          : 'w-64 shrink-0 border-r border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03]',
      )}
      {...hoverPill.containerProps}
    >
      {items.map((item) => {
        const active = !isPhone && item.id === current.id;
        return (
          <button
            key={item.id}
            type="button"
            data-hover-item
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              onSelect(item.id);
              setDetailOpen(true);
            }}
            className={clsx(
              'hover-nav-item w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left transition-colors',
              active
                ? 'bg-[#0071e3] text-white font-semibold shadow-sm'
                : 'text-[#1d1d1f] dark:text-[#f5f5f7]',
            )}
          >
            <span className={clsx('shrink-0', active ? 'text-white' : 'text-[#0071e3]')}>{item.icon}</span>
            <span className="flex-1 min-w-0 truncate">{item.label}</span>
            {item.badge && (
              <span
                className={clsx(
                  'shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold',
                  active ? 'bg-white/25 text-white' : 'bg-black/[0.06] dark:bg-white/[0.1] text-[#6e6e73] dark:text-[#98989d]',
                )}
              >
                {item.badge}
              </span>
            )}
            {isPhone && <ChevronRight size={16} className="shrink-0 text-[#86868b]" />}
          </button>
        );
      })}
      {!isPhone && hoverPill.pill}
    </nav>
  );

  const shell = (
    <div className="fixed inset-0 z-40 flex items-center justify-center sm:p-6">
      <div
        data-testid="settings-backdrop"
        className={clsx(
          'ui-backdrop fixed inset-0 bg-black/30 dark:bg-black/60 backdrop-blur-md',
          closing ? 'motion-fade-out' : 'motion-fade-in',
        )}
        onClick={requestClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={clsx(
          'ui-modal ui-settings relative z-10 flex flex-col overflow-hidden bg-white dark:bg-[#1c1c1e] border border-black/[0.08] dark:border-white/[0.1] shadow-[0_20px_60px_rgba(0,0,0,0.18)]',
          'w-full h-full sm:h-[min(88vh,760px)] sm:max-w-5xl sm:rounded-3xl',
          closing ? 'motion-pop-out' : 'motion-pop-in',
        )}
      >
        <div className="flex items-center gap-2 px-4 sm:px-6 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] shrink-0">
          {isPhone && detailOpen && (
            <button
              type="button"
              aria-label="ត្រឡប់ក្រោយ"
              onClick={() => setDetailOpen(false)}
              className="p-1.5 -ml-1 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7]"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <h2 className="flex-1 min-w-0 truncate text-lg font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]">
            {isPhone && detailOpen ? current.label : title}
          </h2>
          <button
            type="button"
            aria-label="បិទ"
            onClick={requestClose}
            className="p-1.5 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-[#6e6e73] dark:text-[#98989d]"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex flex-1 min-h-0">
          {showMenu && menu}
          {showDetail && (
            <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6" data-testid="settings-content">
              {children}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(shell, document.body);
};
