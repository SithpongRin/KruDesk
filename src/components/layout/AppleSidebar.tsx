import React from 'react';
import { KruDeskWordmark } from '../common/KruDeskWordmark';
import clsx from 'clsx';
import {
  LayoutDashboard,
  Users,
  UsersRound,
  ListOrdered,
  CalendarCheck,
  ClipboardList,
  BarChart3,
  FileText,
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
  PanelLeft,
} from 'lucide-react';
import { ADMIN_TELEGRAM_URL, TELEGRAM_BLUE } from '../../lib/contact';
import { useAppStore, type ActiveView } from '../../store/useAppStore';
import { useAuthStore } from '../../features/auth/useAuthStore';
import type { Profile } from '../../types/domain';
import { toKhmerNumerals } from '../../utils/khmerNumerals';
import { useHoverPill } from '../common/HoverPill';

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
  { id: 'subjectScoreEntry', label: 'បញ្ជីបំពេញពិន្ទុ', icon: <ClipboardList size={18} /> },
  { id: 'monthlyResults', label: 'លទ្ធផលប្រចាំខែ', icon: <BarChart3 size={18} /> },
  { id: 'reportCards', label: 'សិក្សាបត្រ', icon: <FileText size={18} /> },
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
  {
    id: 'dutyRoster',
    label: 'បំណែងចែកភារកិច្ច',
    icon: <ClipboardList size={18} />,
  },
  {
    id: 'classCommittee',
    label: 'គណៈកម្មការថ្នាក់',
    icon: <UsersRound size={18} />,
  },
  {
    id: 'studentFillSheet',
    label: 'ផែនការរៀនសូត្រសិស្ស',
    icon: <FileText size={18} />,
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
    items: ['attendance', 'scores', 'subjectScoreEntry', 'monthlyResults', 'reportCards'],
  },
  { id: 'honors', label: 'កិត្តិយស និងរង្វាន់', items: ['honorRoll', 'certificates'] },
  { id: 'classWork', label: 'ការងារថ្នាក់', items: ['branchCommittee', 'cleaningDuty', 'dutyRoster', 'classCommittee', 'studentFillSheet'] },
];

export const NAV_BOTTOM_ITEMS: readonly ActiveView[] = ['adminUsers', 'settings'];

export const SIDEBAR_SECTIONS_STORAGE_KEY = 'krudesk.sidebarSections';

const VALID_SECTION_IDS = new Set<string>(NAV_SECTIONS.map((s) => s.id));

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getStorage(): StorageLike | null {
  try {
    if (
      typeof window !== 'undefined' &&
      window.localStorage &&
      typeof window.localStorage.getItem === 'function' &&
      typeof window.localStorage.setItem === 'function'
    ) {
      return window.localStorage;
    }
    return null;
  } catch {
    return null;
  }
}

export function findSectionForView(view: ActiveView): NavSectionId | null {
  const match = NAV_SECTIONS.find((s) => s.items.includes(view));
  return match ? match.id : null;
}

export function toggleAccordionSection(
  current: NavSectionId | null,
  clicked: NavSectionId
): NavSectionId | null {
  return current === clicked ? null : clicked;
}

/**
 * Loads the single open section ID from localStorage.
 * Gracefully migrates old object format `{studentsClass:true,...}` or corrupt values
 * by falling back to the section containing `activeView` (or `null` if none).
 */
export function loadOpenSection(
  activeView: ActiveView,
  storage: StorageLike | null = getStorage()
): NavSectionId | null {
  const fallback = findSectionForView(activeView);
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(SIDEBAR_SECTIONS_STORAGE_KEY);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null) return null;
    if (typeof parsed === 'string' && VALID_SECTION_IDS.has(parsed)) {
      return parsed as NavSectionId;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveOpenSection(
  openSection: NavSectionId | null,
  storage: StorageLike | null = getStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(SIDEBAR_SECTIONS_STORAGE_KEY, JSON.stringify(openSection));
  } catch {
    /* storage full / blocked */
  }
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
  const hoverPill = useHoverPill<HTMLElement>();
  const {
    activeView,
    setActiveView,
    isOnline,
    useKhmerNumerals,
  } = useAppStore();
  const { isAdmin, pendingUsersCount } = useAuthStore();
  const sidebarPinned = useAppStore((st) => st.sidebarPinned);
  const setSidebarPinned = useAppStore((st) => st.setSidebarPinned);
  const [peek, setPeek] = React.useState(false);
  React.useEffect(() => {
    if (sidebarPinned) setPeek(false);
  }, [sidebarPinned]);
  const navItems = getNavItems(isAdmin);
  const [openSection, setOpenSection] = React.useState<NavSectionId | null>(() =>
    loadOpenSection(activeView)
  );
  const prevActiveViewRef = React.useRef<ActiveView>(activeView);

  React.useEffect(() => {
    if (prevActiveViewRef.current === activeView) return;
    prevActiveViewRef.current = activeView;
    const targetSection = findSectionForView(activeView);
    if (targetSection !== null) {
      setOpenSection(targetSection);
      saveOpenSection(targetSection);
    }
  }, [activeView]);

  const toggleSection = (id: NavSectionId) => {
    setOpenSection((prev) => {
      const next = toggleAccordionSection(prev, id);
      saveOpenSection(next);
      return next;
    });
  };

  const findItem = (id: ActiveView) => navItems.find((item) => item.id === id);

  const renderItem = (item: NavItem, tabIndex?: number) => {
    const isActive = activeView === item.id;
    return (
      <button
        key={item.id}
        type="button"
        tabIndex={tabIndex}
        data-hover-item
        aria-current={isActive ? 'page' : undefined}
        onClick={() => setActiveView(item.id)}
        className={clsx(
          'hover-nav-item w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-xs transition-all duration-150 motion-reduce:transition-none group text-left active:scale-[0.98]',
          isActive
            ? 'bg-[#0071e3] text-white shadow-[0_2px_8px_rgba(0,113,227,0.25)]'
            : 'text-[#1d1d1f] dark:text-[#e5e5ea]'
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

  const renderItems = (ids: readonly ActiveView[], tabIndex?: number) =>
    ids
      .map(findItem)
      .filter((item): item is NavItem => Boolean(item))
      .map((item) => renderItem(item, tabIndex));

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
            <button
              type="button"
              onClick={() => setSidebarPinned(!sidebarPinned)}
              aria-label={sidebarPinned ? 'បិទរបារចំហៀង' : 'ខ្ទាស់របារចំហៀងឲ្យបើក'}
              title={sidebarPinned ? 'បិទរបារចំហៀង' : 'ខ្ទាស់របារចំហៀងឲ្យបើក'}
              data-testid="sidebar-toggle"
              className="shrink-0 p-1.5 rounded-lg text-[#6e6e73] dark:text-[#98989d] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors motion-reduce:transition-none"
            >
              <PanelLeft size={18} />
            </button>
          </div>
        </div>

        <nav className="relative isolate flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1" data-testid="sidebar-nav" {...hoverPill.containerProps}>
          {renderItems(NAV_TOP_ITEMS)}
          {NAV_SECTIONS.map((section) => {
            const expanded = openSection === section.id;
            const containsActive = section.items.includes(activeView);
            const panelId = `sidebar-section-panel-${section.id}`;
            return (
              <div key={section.id} className="pt-2" data-testid={`sidebar-section-${section.id}`}>
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  className="w-full flex items-center justify-between px-3.5 py-1.5 font-kantumruy text-[11px] font-medium text-[#86868b] dark:text-[#98989d] rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-[#1d1d1f] dark:hover:text-white transition-colors duration-150 motion-reduce:transition-none"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{section.label}</span>
                    {!expanded && containsActive && (
                      <span
                        data-testid={`sidebar-section-dot-${section.id}`}
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#0071e3] shrink-0"
                      />
                    )}
                  </span>
                  <ChevronDown
                    size={13}
                    className={clsx(
                      'shrink-0 transition-transform duration-[220ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
                      !expanded && '-rotate-90'
                    )}
                  />
                </button>
                <div
                  id={panelId}
                  aria-hidden={!expanded}
                  inert={!expanded}
                  className={clsx(
                    'grid transition-[grid-template-rows] duration-[220ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
                    expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  )}
                >
                  <div className="overflow-hidden min-h-0">
                    <div
                      className={clsx(
                        'pt-1 space-y-1 transition-[opacity,transform] duration-[220ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
                        expanded ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1'
                      )}
                    >
                      {renderItems(section.items, expanded ? undefined : -1)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        {hoverPill.pill}
        </nav>
        <div
          className="ui-sidebar-actions px-3 py-2 flex items-center justify-center gap-2 border-t border-black/[0.06] dark:border-white/[0.08]"
          data-testid="sidebar-actions"
        >
          {NAV_BOTTOM_ITEMS.map(findItem).filter((i): i is NavItem => Boolean(i)).map((item) => {
            const isActive = activeView === item.id;
            const showBadge = item.id === 'adminUsers' && isAdmin && pendingUsersCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                data-testid={`sidebar-action-${item.id}`}
                onClick={() => setActiveView(item.id)}
                className={clsx(
                  'ui-btn relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors duration-150 motion-reduce:transition-none',
                  isActive
                    ? 'bg-[#0071e3] text-white shadow-[0_2px_8px_rgba(0,113,227,0.25)]'
                    : 'text-[#6e6e73] dark:text-[#98989d] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-white'
                )}
              >
                {item.icon}
                {showBadge && (
                  <span
                    aria-label="ចំនួនអ្នករង់ចាំអនុញ្ញាត"
                    className="absolute -top-1 -right-1 min-w-[16px] px-1 py-0.5 rounded-full text-[10px] font-bold leading-none bg-[#ff9500] text-white"
                  >
                    {useKhmerNumerals ? toKhmerNumerals(pendingUsersCount) : pendingUsersCount}
                  </span>
                )}
              </button>
            );
          })}
          <a
            href={ADMIN_TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="ទាក់ទង Admin (Telegram)"
            aria-label="ទាក់ទង Admin (Telegram)"
            data-testid="sidebar-contact-telegram"
            className="ui-btn w-11 h-11 rounded-xl flex items-center justify-center hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
          >
            <span
              className="w-6 h-6 rounded-full flex items-center justify-center text-white"
              style={{ backgroundColor: TELEGRAM_BLUE }}
            >
              <Send size={13} />
            </span>
          </a>
        </div>
      </div>

      {/* Sidebar Footer: Teacher name + School name + Offline ✓ badge */}
      <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2.5">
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

  const visible = sidebarPinned || peek;
  return (
    <>
      {!sidebarPinned && (
        <div
          data-testid="sidebar-hover-zone"
          aria-hidden="true"
          onMouseEnter={() => setPeek(true)}
          className="hidden md:block fixed left-0 top-0 h-screen w-2 z-30 print:hidden"
        />
      )}
      <aside
        data-testid="sidebar"
        data-pinned={sidebarPinned ? 'true' : 'false'}
        data-peek={peek ? 'true' : 'false'}
        onMouseLeave={() => {
          if (!sidebarPinned) setPeek(false);
        }}
        inert={!visible}
        className={clsx(
          'ui-sidebar hidden md:flex w-64 h-screen bg-[#f5f5f7]/90 dark:bg-[#161618]/95 backdrop-blur-2xl border-r border-black/[0.06] dark:border-white/[0.08] flex-col justify-between shrink-0 select-none print:hidden',
          'transition-transform duration-[260ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
          sidebarPinned
            ? 'z-20'
            : 'fixed left-0 top-0 z-40 shadow-[0_8px_40px_rgba(0,0,0,0.18)]',
          visible ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {renderNavContent()}
      </aside>
    </>
  );
};
