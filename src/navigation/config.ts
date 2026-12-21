import type { Ionicons } from '@expo/vector-icons';
import type { Me } from '@/types/api';
import { colors } from '@/theme';
import { isStaffUser } from '@/permissions';

type IconName = keyof typeof Ionicons.glyphMap;

export const TAB_BAR_HEIGHT = 66;

export interface PrimaryTab {
  key: 'home' | 'events' | 'manage' | 'tickets' | 'profile';
  label: string;
  icon: IconName;
  activeIcon: IconName;
  route: '/' | '/events' | '/manage' | '/tickets' | '/profile';
}

export function getPrimaryTabs(me: Me | null): PrimaryTab[] {
  const staff = isStaffUser(me);
  const home: PrimaryTab = {
    key: 'home',
    label: 'Home',
    icon: 'home-outline',
    activeIcon: 'home',
    route: '/',
  };
  const events: PrimaryTab = {
    key: 'events',
    label: 'Events',
    icon: 'calendar-outline',
    activeIcon: 'calendar',
    route: '/events',
  };
  const tickets: PrimaryTab = {
    key: 'tickets',
    label: 'Tickets',
    icon: 'qr-code-outline',
    activeIcon: 'qr-code',
    route: '/tickets',
  };
  const manage: PrimaryTab = {
    key: 'manage',
    label: 'Manage',
    icon: 'briefcase-outline',
    activeIcon: 'briefcase',
    route: '/manage',
  };
  const profile: PrimaryTab = {
    key: 'profile',
    label: 'Profile',
    icon: 'person-outline',
    activeIcon: 'person',
    route: '/profile',
  };
  // Alerts live in the top-bar bell; the slots are Home + left tab | center | right tab + Profile.
  return staff ? [home, manage, events, profile] : [home, events, tickets, profile];
}

export interface QuickAction {
  key: string;
  label: string;
  icon: IconName;
  color: string;
  route: string;
  anyPermissions?: string[];
}

export const QUICK_ACTIONS: QuickAction[] = [
  {
    key: 'home',
    label: 'Home',
    icon: 'home-outline',
    color: colors.brand,
    route: '/',
  },
  {
    key: 'events',
    label: 'Browse events',
    icon: 'calendar-outline',
    color: colors.infoInk,
    route: '/events',
  },
  {
    key: 'tickets',
    label: 'My tickets',
    icon: 'qr-code-outline',
    color: colors.brand,
    route: '/tickets',
    anyPermissions: ['registration:create_self', 'payment:submit_self', 'registration:read_self'],
  },
  {
    key: 'manage-events',
    label: 'Events',
    icon: 'calendar-outline',
    color: colors.brand,
    route: '/manage/events',
    anyPermissions: [
      'event:create',
      'event:update',
      'event:read_dept',
      'event:read_any',
      'event:read_assigned',
    ],
  },
  {
    key: 'approvals',
    label: 'Approvals',
    icon: 'checkmark-done-outline',
    color: colors.accent,
    route: '/manage/approvals',
    anyPermissions: ['event:approve', 'event:hod_approve'],
  },
  {
    key: 'registrations',
    label: 'Registrations',
    icon: 'people-outline',
    color: colors.brand,
    route: '/manage/registrations',
    anyPermissions: ['registration:read_dept', 'registration:read_assigned', 'registration:approve'],
  },
  {
    key: 'payments',
    label: 'Payments',
    icon: 'card-outline',
    color: colors.infoInk,
    route: '/manage/payments',
    anyPermissions: ['payment:read_assigned', 'payment:configure', 'payment:verify'],
  },
  {
    key: 'scanner',
    label: 'Scanner',
    icon: 'scan-outline',
    color: colors.accent,
    route: '/manage/checkin',
    anyPermissions: ['attendance:checkin', 'attendance:manual_checkin'],
  },
  {
    key: 'reports',
    label: 'Reports',
    icon: 'bar-chart-outline',
    color: colors.brand,
    route: '/manage/reports',
    anyPermissions: ['report:read_assigned', 'report:read_dept', 'report:read_any'],
  },
  {
    key: 'certificates',
    label: 'Certificates',
    icon: 'ribbon-outline',
    color: colors.accent,
    route: '/manage/certificates',
    anyPermissions: ['certificate:issue', 'certificate:revoke', 'event:update'],
  },
  {
    key: 'committees',
    label: 'Committees',
    icon: 'people-circle-outline',
    color: colors.infoInk,
    route: '/committees',
    anyPermissions: ['committee:read_assigned', 'committee:manage', 'committee:update_own_task'],
  },
  {
    key: 'venues',
    label: 'Venues',
    icon: 'business-outline',
    color: colors.brand,
    route: '/manage/venues',
    anyPermissions: [
      'venue:manage',
      'venue:approve',
      'venue:request',
      'venue:read_allocations',
    ],
  },
  {
    key: 'people',
    label: 'Admin',
    icon: 'person-add-outline',
    color: colors.accent,
    route: '/manage/admin',
    anyPermissions: [
      'user:read_dept',
      'user:read_any',
      'user:create',
      'user:update',
      'user:deactivate',
      'department:read',
      'department:create',
      'department:update',
      'department:deactivate',
      'category:update',
      'category:create',
      'category:deactivate',
    ],
  },
  {
    key: 'profile',
    label: 'Profile',
    icon: 'person-outline',
    color: colors.infoInk,
    route: '/profile',
  },
];

export function visibleQuickActions(canAny: (permissions: string[]) => boolean): QuickAction[] {
  return QUICK_ACTIONS.filter(
    (action) => !action.anyPermissions?.length || canAny(action.anyPermissions),
  );
}

export function chunkPages<T>(items: T[], size = 5): T[][] {
  if (items.length === 0) return [[]];
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size));
  return pages;
}
