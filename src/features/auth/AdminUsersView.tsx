import React, { useState } from 'react';
import { Clock, UserCheck, UserX } from 'lucide-react';
import { AdminUsersCard, type AdminTab } from './AdminUsersCard';
import { useAuthStore } from './useAuthStore';
import { useAppStore } from '../../store/useAppStore';
import { toKhmerNumerals } from '../../utils/khmerNumerals';
import { SettingsShell, type SettingsMenuItem } from '../settings/SettingsShell';

interface AdminUsersViewProps {
  /** Close the pop-up. */
  onClose: () => void;
}

/** User management as a pop-up (same shell as Settings): the menu lists the three account groups. */
export const AdminUsersView: React.FC<AdminUsersViewProps> = ({ onClose }) => {
  const { isAdmin, managedUsers } = useAuthStore();
  const useKhmerNumerals = useAppStore((s) => s.useKhmerNumerals);
  const [tab, setTab] = useState<AdminTab>('pending');

  if (!isAdmin) {
    return null;
  }

  const fmt = (n: number) => (useKhmerNumerals ? toKhmerNumerals(n) : String(n));
  const count = (f: (status: string) => boolean) => managedUsers.filter((u) => f(u.status)).length;

  const items: SettingsMenuItem[] = [
    { id: 'pending', label: 'រង់ចាំ', icon: <Clock size={17} />, badge: fmt(count((s) => s === 'pending')) },
    { id: 'approved', label: 'បានអនុញ្ញាត', icon: <UserCheck size={17} />, badge: fmt(count((s) => s === 'approved')) },
    {
      id: 'blocked',
      label: 'បានបដិសេធ/ផ្អាក',
      icon: <UserX size={17} />,
      badge: fmt(count((s) => s === 'rejected' || s === 'disabled')),
    },
  ];

  return (
    <SettingsShell
      title="គ្រប់គ្រងអ្នកប្រើ"
      items={items}
      section={tab}
      onSelect={(id) => setTab(id as AdminTab)}
      onClose={onClose}
    >
      <AdminUsersCard tab={tab} />
    </SettingsShell>
  );
};

export default AdminUsersView;
