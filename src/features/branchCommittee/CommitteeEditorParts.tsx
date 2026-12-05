import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, User, X } from 'lucide-react';
import type { Student } from '../../types/domain';

/** Data type used for drag-and-drop of a student between sub-branches. */
export const STUDENT_DRAG_TYPE = 'application/x-krudesk-student';

export function readDraggedStudentId(e: React.DragEvent): number | null {
  const raw = e.dataTransfer.getData(STUDENT_DRAG_TYPE) || e.dataTransfer.getData('text/plain');
  const id = Number(raw);
  return Number.isFinite(id) && id > 0 ? id : null;
}

function useDismiss(
  open: boolean,
  ref: React.RefObject<HTMLElement | null>,
  onClose: () => void
) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, ref, onClose]);
}

export const StudentPhoto: React.FC<{ photoBlob?: Blob; name: string; className?: string }> = ({
  photoBlob,
  name,
  className = 'w-10 h-[52px]',
}) => {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!photoBlob) {
      setUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(photoBlob);
    setUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [photoBlob]);

  return (
    <div
      className={`${className} rounded-lg border border-black/[0.08] dark:border-white/[0.12] bg-[#f5f5f7] dark:bg-white/[0.06] overflow-hidden flex items-center justify-center shrink-0`}
    >
      {url ? (
        <img src={url} alt={name} className="w-full h-full object-cover" />
      ) : (
        <User size={18} className="text-[#86868b]" />
      )}
    </div>
  );
};

interface LeaderSlotProps {
  title: string;
  accent: 'red' | 'blue';
  selected?: Student;
  students: Student[];
  /** Where each student currently sits (e.g. "អនុសាខាទី ២"), shown as a hint in the list. */
  placementOf: (id: number) => string | null;
  onPick: (studentId: number | null) => void;
  showPhoto?: boolean;
}

/** One leadership slot: click it, type to search, pick a name. */
export const LeaderSlot: React.FC<LeaderSlotProps> = ({
  title,
  accent,
  selected,
  students,
  placementOf,
  onPick,
  showPhoto = true,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useDismiss(open, boxRef, () => setOpen(false));

  useEffect(() => {
    if (open) {
      setQuery('');
      inputRef.current?.focus();
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.nameKm.toLowerCase().includes(q) ||
        (s.nameEn ?? '').toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q)
    );
  }, [students, query]);

  const choose = (id: number | null) => {
    onPick(id);
    setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative">
      <div
        className={`flex items-center gap-3 rounded-2xl ${showPhoto ? 'p-3' : 'px-3 py-2'} border transition-colors ${
          selected
            ? 'bg-[#f5f5f7] dark:bg-white/[0.05] border-black/[0.06] dark:border-white/[0.12]'
            : 'border-dashed border-black/[0.2] dark:border-white/[0.2] bg-transparent'
        }`}
      >
        {showPhoto && (
          <StudentPhoto photoBlob={selected?.photoBlob} name={selected?.nameKm ?? title} />
        )}
        <button
          type="button"
          aria-label={title}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex-1 min-w-0 text-left rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3]"
        >
          <div
            className={`text-[11px] font-bold font-kantumruy ${
              accent === 'red' ? 'text-[#dc2626]' : 'text-[#0071e3]'
            }`}
          >
            {title}
          </div>
          {selected ? (
            <div className="text-sm font-semibold font-battambang text-[#1d1d1f] dark:text-[#f5f5f7] truncate">
              {selected.nameKm}{' '}
              <span className="ml-0.5 text-[11px] font-normal text-[#86868b]">({selected.gender})</span>
            </div>
          ) : (
            <div className="text-sm text-[#86868b] inline-flex items-center gap-1.5">
              <Search size={13} /> ចុចដើម្បីជ្រើសឈ្មោះ
            </div>
          )}
        </button>
        {selected && (
          <button
            type="button"
            onClick={() => choose(null)}
            aria-label={`ដក${title}`}
            className="text-[#86868b] hover:text-[#ff3b30] p-1 rounded-lg transition-colors"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute z-30 left-0 right-0 mt-1.5 rounded-2xl bg-white dark:bg-[#2c2c2e] border border-black/[0.1] dark:border-white/[0.12] shadow-xl p-2">
          <div className="relative mb-1.5">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#86868b]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filtered[0]?.id !== undefined) choose(filtered[0].id);
              }}
              aria-label={`ស្វែងរក${title}`}
              placeholder="វាយឈ្មោះ ឬអត្តលេខ..."
              className="w-full pl-8 pr-3 py-2 rounded-xl text-sm bg-[#f5f5f7] dark:bg-white/[0.06] text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.06] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
            />
          </div>
          <ul role="listbox" aria-label={`បញ្ជីសិស្ស ${title}`} className="max-h-64 overflow-y-auto">
            {filtered.length === 0 && (
              <li className="px-3 py-2 text-xs text-[#86868b]">រកមិនឃើញឈ្មោះ</li>
            )}
            {filtered.map((s) => {
              const where = s.id !== undefined ? placementOf(s.id) : null;
              const isSelected = s.id === selected?.id;
              return (
                <li key={s.id} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => s.id !== undefined && choose(s.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-sm transition-colors ${
                      isSelected
                        ? 'bg-[#0071e3] text-white'
                        : 'text-[#1d1d1f] dark:text-[#f5f5f7] hover:bg-[#0071e3]/10'
                    }`}
                  >
                    <span className="truncate font-battambang">
                      {s.nameKm}{' '}
                      <span className={`ml-0.5 text-[11px] ${isSelected ? 'text-white/80' : 'text-[#86868b]'}`}>
                        ({s.gender})
                      </span>
                    </span>
                    {where && !isSelected && (
                      <span className="shrink-0 text-[10px] text-[#86868b]">{where}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

export interface ChipMenuAction {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

interface StudentChipProps {
  student: Student;
  role?: 'leader' | 'deputy' | 'member' | 'unassigned';
  /** Optional leading element (e.g. row number ល.រ). */
  prefix?: React.ReactNode;
  /** Optional custom tooltip text. */
  title?: string;
  /** Single actions shown as rows. */
  actions: ChipMenuAction[];
  /** Targets the student can move to, shown as a wrap of buttons. */
  moveTargets?: { label: string; onSelect: () => void }[];
  moveLabel?: string;
  /** Allow target buttons to size to text labels (e.g. weekday names) instead of fixed 32×32 squares. */
  moveTargetAutoWidth?: boolean;
}

/** A draggable name chip. Clicking it opens a small menu of actions. */
export const StudentChip: React.FC<StudentChipProps> = ({
  student,
  role = 'member',
  prefix,
  title = 'ចុចដើម្បីកែ ឬអូសទៅអនុសាខាផ្សេង',
  actions,
  moveTargets = [],
  moveLabel = 'ផ្លាស់ទៅអនុសាខា',
  moveTargetAutoWidth = false,
}) => {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  useDismiss(open, boxRef, () => setOpen(false));

  const roleTag =
    role === 'leader' ? (
      <span className="shrink-0 text-[10px] font-bold text-[#0071e3]">ប្រធាន</span>
    ) : role === 'deputy' ? (
      <span className="shrink-0 text-[10px] font-semibold text-[#6e6e73] dark:text-[#98989d]">
        អនុប្រធាន
      </span>
    ) : null;

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        draggable={student.id !== undefined}
        onDragStart={(e) => {
          if (student.id === undefined) return;
          e.dataTransfer.setData(STUDENT_DRAG_TYPE, String(student.id));
          e.dataTransfer.setData('text/plain', String(student.id));
          e.dataTransfer.effectAllowed = 'move';
          setOpen(false);
        }}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={title}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left text-[13px] cursor-grab active:cursor-grabbing transition-colors border ${
          role === 'leader'
            ? 'bg-[#0071e3]/[0.07] border-[#0071e3]/30'
            : 'bg-white dark:bg-[#1c1c1e] border-black/[0.06] dark:border-white/[0.08]'
        } ${open ? 'ring-2 ring-[#0071e3]' : 'hover:border-[#0071e3]/40'}`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {prefix}
          <span
            className={`truncate font-battambang text-[#1d1d1f] dark:text-[#f5f5f7] ${role === 'leader' ? 'font-bold' : ''}`}
          >
            {student.nameKm}
          </span>
        </span>
        {roleTag}
      </button>

      {open && (
        <div
          role="menu"
          aria-label={student.nameKm}
          className="absolute z-30 left-0 mt-1 min-w-[190px] rounded-xl bg-white dark:bg-[#2c2c2e] border border-black/[0.1] dark:border-white/[0.12] shadow-xl p-1.5 text-[13px]"
        >
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              role="menuitem"
              onClick={() => run(a.onSelect)}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg transition-colors ${
                a.danger
                  ? 'text-[#ff3b30] hover:bg-[#ff3b30]/10'
                  : 'text-[#1d1d1f] dark:text-[#f5f5f7] hover:bg-[#0071e3]/10'
              }`}
            >
              {a.label}
            </button>
          ))}
          {moveTargets.length > 0 && (
            <div className="px-2.5 py-1.5 border-t border-black/[0.06] dark:border-white/[0.08] mt-1">
              <div className="text-[11px] text-[#86868b] mb-1">{moveLabel}</div>
              <div className="flex flex-wrap gap-1">
                {moveTargets.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    role="menuitem"
                    aria-label={`${moveLabel} ${t.label}`}
                    onClick={() => run(t.onSelect)}
                    className={`${
                      moveTargetAutoWidth ? 'px-2.5 py-1.5' : 'w-8 h-8'
                    } rounded-lg text-xs font-bold bg-[#f5f5f7] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-[#f5f5f7] hover:bg-[#0071e3] hover:text-white transition-colors`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface DropZoneProps {
  onDropStudent: (studentId: number) => void;
  className?: string;
  activeClassName?: string;
  children: React.ReactNode;
  label?: string;
}

/** Wraps an area that accepts a dragged student chip. */
export const DropZone: React.FC<DropZoneProps> = ({
  onDropStudent,
  className = '',
  activeClassName = 'ring-2 ring-[#0071e3] ring-offset-1',
  children,
  label,
}) => {
  const [over, setOver] = useState(false);

  // A drop on a nested zone never reaches this one, so clear the highlight when any drag ends.
  useEffect(() => {
    if (!over) return;
    const reset = () => setOver(false);
    document.addEventListener('drop', reset, true);
    document.addEventListener('dragend', reset, true);
    return () => {
      document.removeEventListener('drop', reset, true);
      document.removeEventListener('dragend', reset, true);
    };
  }, [over]);

  return (
    <div
      aria-label={label}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        if (!over) setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        const id = readDraggedStudentId(e);
        if (id !== null) onDropStudent(id);
      }}
      className={`${className} ${over ? activeClassName : ''}`}
    >
      {children}
    </div>
  );
};
