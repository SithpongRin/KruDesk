import React from 'react';
import { KruDeskWordmark } from '../common/KruDeskWordmark';
import clsx from 'clsx';
import {
  LayoutDashboard,
  Users,
  ListOrdered,
  CalendarCheck,
  ClipboardList,
  BarChart3,
  Trophy,
  Award,
  CreditCard,
  GitFork,
  Sparkles,
  ShieldCheck,
  Settings,
  Wifi,
  WifiOff,
  Send,
  ChevronDown,
} from 'lucide-react';
import { ADMIN_TELEGRAM_URL, TELEGRAM_BLUE } from '../../lib/contact';
import { useAppStore, type ActiveView } from '../../store/useAppStore';
import { useAuthStore } from '../../features/auth/useAuthStore';
import type { Profile } from '../../types/domain';
import { toKhmerNumerals } from '../../utils/khmerNumerals';

interface AppleSidebarProps {
  profile: Profile;
}

interface NavItem {
  id: ActiveView;
  label: string;
  icon: React.ReactNode;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'ផ្ទាំងដើម', icon: <LayoutDashboard size={18} /> },
  { id: 'students', label: 'សិស្ស', icon: <Users size={18} /> },
  { id: 'roster', label: 'បញ្ជីហៅឈ្មោះ', icon: <ListOrdered size={18} /> },
  { id: 'attendance', label: 'បញ្ជីវត្តមាន', icon: <CalendarCheck size={18} /> },
  { id: 'scores', label: 'បញ្ជីពិន្ទុ', icon: <ClipboardList size={18} /> },
  { id: 'monthlyResults', label: 'លទ្ធផលប្រចាំខែ', icon: <BarChart3 size={18} /> },
  { id: 'honorRoll', label: 'តារាងកិត្តិយស', icon: <Trophy size={18} /> },
  { id: 'certificates', label: 'ប័ណ្ណសរសើរ', icon: <Award size={18} /> },
  { id: 'cards', label: 'កាតសិស្ស', icon: <CreditCard size={18} /> },
  {
    id: 'branchCommittee',
    label: 'គណៈកម្មាធិការសាខា',
    icon: <GitFork size={18} />,
  },
  {
    id: 'cleaningDuty',
    label: 'វេនសម្អាតថ្នាក់',
    icon: <Sparkles size={18} />,
  },
  { id: 'settings', label: 'ការកំណត់', icon: <Settings size={18} /> },
];

export const ADMIN_NAV_ITEM: NavItem = {
  id: 'adminUsers',
  label: 'គ្រប់គ្រងអ្នកប្រើ',
  icon: <ShieldCheck size={18} />,
};

export function getNavItems(isAdmin: boolean): NavItem[] {
  if (!isAdmin) return NAV_ITEMS;
  const settingsIdx = NAV_ITEMS.findIndex((item) => item.id === 'settings');
  if (settingsIdx === -1) return [...NAV_ITEMS, ADMIN_NAV_ITEM];
  return [
    ...NAV_ITEMS.slice(0, settingsIdx),
    ADMIN_NAV_ITEM,
    ...NAV_ITEMS.slice(settingsIdx),
  ];
}

export type NavSectionId = 'studentsClass' | 'attendanceScores' | 'honors' | 'classWork';

export interface NavSection {
  id: NavSectionId;
  label: string;
  items: ActiveView[];
}

/** Desktop sidebar grouping. Dashboard sits on top (no header); adminUsers + settings are pinned at the bottom. */
export const NAV_TOP_ITEMS: readonly ActiveView[] = ['dashboard'];

export const NAV_SECTIONS: readonly NavSection[] = [
  { id: 'studentsClass', label: 'សិស្ស និងថ្នាក់', items: ['students', 'roster', 'cards'] },
  {
    id: 'attendanceScores',
    label: 'វត្តមាន និងពិន្ទុ',
    items: ['attendance', 'scores', 'monthlyResults'],
  },
  { id: 'honors', label: 'កិត្តិយស និងរង្វាន់', items: ['honorRoll', 'certificates'] },
  { id: 'classWork', label: 'ការងារថ្នាក់', items: ['branchCommittee', 'cleaningDuty'] },
];

export const NAV_BOTTOM_ITEMS: readonly ActiveView[] = ['adminUsers', 'settings'];

export const SIDEBAR_SECTIONS_STORAGE_KEY = 'krudesk.sidebarSections';

export type SectionOpenState = Record<NavSectionId, boolean>;

export function defaultSectionState(): SectionOpenState {
  return { studentsClass: true, attendanceScores: true, honors: true, classWork: true };
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadSectionState(storage: StorageLike | null = getStorage()): SectionOpenState {
  const state = defaultSectionState();
  if (!storage) return state;
  try {
    const raw = storage.getItem(SIDEBAR_SECTIONS_STORAGE_KEY);
    if (!raw) return state;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const section of NAV_SECTIONS) {
      if (typeof parsed?.[section.id] === 'boolean') state[section.id] = parsed[section.id] as boolean;
    }
  } catch {
    /* ignore corrupt value */
  }
  return state;
}

export function saveSectionState(
  state: SectionOpenState,
  storage: StorageLike | null = getStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(SIDEBAR_SECTIONS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full / blocked */
  }
}

/** The section containing the active view is always shown expanded. */
export function isSectionExpanded(
  section: NavSection,
  state: SectionOpenState,
  activeView: ActiveView
): boolean {
  return section.items.includes(activeView) || state[section.id] !== false;
}

export const PHONE_ALLOWED_VIEWS: readonly ActiveView[] = [
  'attendance',
  'students',
  'settings',
  'adminUsers',
];

export function isPhoneAllowedView(view: ActiveView, isAdmin: boolean): boolean {
  if (view === 'adminUsers') return isAdmin;
  return view === 'attendance' || view === 'students' || view === 'settings';
}

export function getPhoneNavItems(isAdmin: boolean): NavItem[] {
  const allItems = getNavItems(isAdmin);
  const order: ActiveView[] = isAdmin
    ? ['attendance', 'students', 'settings', 'adminUsers']
    : ['attendance', 'students', 'settings'];
  return order
    .map((id) => allItems.find((item) => item.id === id))
    .filter((item): item is NavItem => Boolean(item))
    .map((item) => (item.id === 'adminUsers' ? { ...item, label: 'អ្នកប្រើ' } : item));
}

export const AppleSidebar: React.FC<AppleSidebarProps> = ({ profile }) => {
  const {
    activeView,
    setActiveView,
    isOnline,
    useKhmerNumerals,
  } = useAppStore();
  const { isAdmin, pendingUsersCount } = useAuthStore();
  const navItems = getNavItems(isAdmin);
  const [sectionState, setSectionState] = React.useState<SectionOpenState>(() =>
    loadSectionState()
  );

  const toggleSection = (id: NavSectionId) => {
    setSectionState((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveSectionState(next);
      return next;
    });
  };

  const findItem = (id: ActiveView) => navItems.find((item) => item.id === id);

  const renderItem = (item: NavItem) => {
    const isActive = activeView === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActiveView(item.id)}
        className={clsx(
          'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-xs transition-all duration-150 group text-left active:scale-[0.98]',
          isActive
            ? 'bg-[#0071e3] text-white shadow-[0_2px_8px_rgba(0,113,227,0.25)]'
            : 'text-[#1d1d1f] dark:text-[#e5e5ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
        )}
      >
        <span
          className={clsx(
            'transition-colors shrink-0',
            isActive
              ? 'text-white'
              : 'text-[#6e6e73] dark:text-[#98989d] group-hover:text-[#1d1d1f] dark:group-hover:text-white'
          )}
        >
          {item.icon}
        </span>
        <span className="font-kantumruy leading-snug text-[13px] flex-1">{item.label}</span>
        {item.id === 'adminUsers' && isAdmin && pendingUsersCount > 0 && (
          <span
            aria-label="ចំនួនអ្នករង់ចាំអនុញ្ញាត"
            className={clsx(
              'px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none shrink-0',
              isActive ? 'bg-white text-[#0071e3]' : 'bg-[#ff9500] text-white'
            )}
          >
            {useKhmerNumerals ? toKhmerNumerals(pendingUsersCount) : pendingUsersCount}
          </span>
        )}
      </button>
    );
  };

  const renderItems = (ids: readonly ActiveView[]) =>
    ids
      .map(findItem)
      .filter((item): item is NavItem => Boolean(item))
      .map(renderItem);

  const renderNavContent = () => (
    <>
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="p-5 pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="min-w-0">
                <h1 className="truncate">
                  <KruDeskWordmark className="text-2xl" />
                </h1>
                <p className="text-[11px] font-medium text-[#86868b] truncate">
                  ជំនួយការគ្រូបន្ទុកថ្នាក់
                </p>
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1" data-testid="sidebar-nav">
          {renderItems(NAV_TOP_ITEMS)}
          {NAV_SECTIONS.map((section) => {
            const expanded = isSectionExpanded(section, sectionState, activeView);
            const locked = section.items.includes(activeView);
            return (
              <div key={section.id} className="pt-2" data-testid={`sidebar-section-${section.id}`}>
                <button
                  type="button"
                  onClick={() => !locked && toggleSection(section.id)}
                  aria-expanded={expanded}
                  className={clsx(
                    'w-full flex items-center justify-between px-3.5 py-1 font-kantumruy text-[11px] font-medium text-[#86868b] dark:text-[#98989d] rounded-lg',
                    locked ? 'cursor-default' : 'hover:text-[#1d1d1f] dark:hover:text-white'
                  )}
                >
                  <span>{section.label}</span>
                  <ChevronDown
                    size={13}
                    className={clsx('transition-transform', !expanded && '-rotate-90')}
                  />
                </button>
                {expanded && <div className="mt-1 space-y-1">{renderItems(section.items)}</div>}
              </div>
            );
          })}
        </nav>
        <div className="px-3 py-2 space-y-1 border-t border-black/[0.06] dark:border-white/[0.08]">
          {renderItems(NAV_BOTTOM_ITEMS)}
        </div>
      </div>

      {/* Sidebar Footer: Teacher name + School name + Offline ✓ badge */}
      <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2.5">
        <a
          href={ADMIN_TELEGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="sidebar-contact-telegram"
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#1d1d1f] dark:text-[#e5e5ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-[0.98] transition-all"
        >
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: TELEGRAM_BLUE }}
          >
            <Send size={13} />
          </span>
          <span className="font-kantumruy text-[13px] truncate">ទាក់ទង Admin (Telegram)</span>
        </a>
        <div className="bg-white/80 dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.08] rounded-2xl p-3 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] truncate">
                {profile.teacherName}
              </div>
              <div className="text-[11px] text-[#86868b] dark:text-[#98989d] truncate mt-0.5">
                {profile.schoolName}
              </div>
            </div>
            {isOnline ? (
              <Wifi size={13} className="text-[#86868b] shrink-0 mt-0.5" />
            ) : (
              <WifiOff size={13} className="text-[#34c759] shrink-0 mt-0.5" />
            )}
          </div>

          <div className="mt-2 pt-2 border-t border-black/[0.04] dark:border-white/[0.06] flex items-center justify-between gap-2">
            {isOnline ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6e6e73] dark:text-[#98989d] truncate">
                <span className="w-2 h-2 rounded-full bg-[#86868b] shrink-0" />
                <span className="truncate">អនឡាញ</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#34c759] truncate">
                <span className="w-2 h-2 rounded-full bg-[#34c759] shrink-0" />
                <span className="truncate">ក្រៅបណ្ដាញ — ប្រើបានធម្មតា</span>
              </span>
            )}
            <span className="text-[10px] text-[#86868b] shrink-0">
              {profile.academicYear}
            </span>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <aside className="hidden md:flex w-64 h-screen bg-[#f5f5f7]/90 dark:bg-[#161618]/95 backdrop-blur-2xl border-r border-black/[0.06] dark:border-white/[0.08] flex-col justify-between shrink-0 select-none z-20 print:hidden">
      {renderNavContent()}
    </aside>
  );
};
