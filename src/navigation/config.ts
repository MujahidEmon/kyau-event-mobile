import type { Ionicons } from '@expo/vector-icons';
import type { Me } from '@/types/api';
import { colors } from '@/theme';
import { isFacultyAccount, isHodAccount, isStaffUser, isSuperAdminUser } from '@/permissions';

type IconName = keyof typeof Ionicons.glyphMap;

export const TAB_BAR_HEIGHT = 66;

export interface PrimaryTab {
  key: 'home' | 'events' | 'dashboard' | 'manage' | 'approvals' | 'my-events' | 'profile';
  label: string;
  icon: IconName;
  activeIcon: IconName;
  route:
    | '/'
    | '/events'
    | '/dashboard'
    | '/manage'
    | '/manage/approvals'
    | '/manage/events'
    | '/profile';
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
  const dashboard: PrimaryTab = {
    key: 'dashboard',
    label: 'Dashboard',
    icon: 'grid-outline',
    activeIcon: 'grid',
    route: '/dashboard',
  };
  const manage: PrimaryTab = {
    key: 'manage',
    label: 'Manage',
    icon: 'briefcase-outline',
    activeIcon: 'briefcase',
    route: '/manage',
  };
  const approvals: PrimaryTab = {
    key: 'approvals',
    label: 'Approvals',
    icon: 'checkmark-done-outline',
    activeIcon: 'checkmark-done',
    route: '/manage/approvals',
  };
  const myEvents: PrimaryTab = {
    key: 'my-events',
    label: 'My Events',
    icon: 'calendar-outline',
    activeIcon: 'calendar',
    route: '/manage/events',
  };
  const profile: PrimaryTab = {
    key: 'profile',
    label: 'Profile',
    icon: 'person-outline',
    activeIcon: 'person',
    route: '/profile',
  };
  // Alerts live in the top-bar bell; the slots are Home + left tab | center | right tab + Profile.
  if (!staff) return [home, events, dashboard, profile];
  const roleNames = me?.roles?.map((role) => role.name) ?? [];
  const superAdmin = isSuperAdminUser(me) || roleNames.includes('SUPER_ADMIN');
  if (superAdmin) return [home, manage, approvals, profile];
  if (roleNames.includes('ADMIN')) return [home, manage, myEvents, profile];
  if (isHodAccount(me)) return [home, manage, approvals, profile];
  if (isFacultyAccount(me)) return [home, manage, myEvents, profile];
  return [home, manage, events, profile];
}

export interface QuickAction {
  key: string;
  label: string;
  icon: IconName;
  color: string;
  route: string;
  anyPermissions?: string[];
  allPermissions?: string[];
}

// Center flyout: a rich, permission-aware quick-action hub.
export const QUICK_ACTIONS: QuickAction[] = [
  {
    key: 'tickets',
    label: 'My tickets',
    icon: 'qr-code-outline',
    color: colors.brand,
    route: '/tickets',
    anyPermissions: ['registration:create_self', 'payment:submit_self', 'registration:read_self'],
  },
  {
    key: 'dashboard',
    label: 'Dashboard',
    icon: 'grid-outline',
    color: colors.infoInk,
    route: '/dashboard',
    anyPermissions: ['registration:read_self', 'registration:create_self', 'payment:submit_self'],
  },
  {
    key: 'browse-events',
    label: 'Browse events',
    icon: 'calendar-outline',
    color: colors.brand,
    route: '/events',
    anyPermissions: ['registration:read_self', 'registration:create_self'],
  },
  {
    key: 'alerts',
    label: 'Alerts',
    icon: 'notifications-outline',
    color: colors.accent,
    route: '/alerts',
    anyPermissions: ['registration:read_self', 'registration:create_self'],
  },
  {
    key: 'attendance',
    label: 'Attendance',
    icon: 'checkmark-done-outline',
    color: colors.brand,
    route: '/attendance',
    anyPermissions: ['registration:read_self', 'registration:create_self'],
  },
  {
    key: 'my-certificates',
    label: 'My certificates',
    icon: 'ribbon-outline',
    color: colors.accent,
    route: '/certificates',
    anyPermissions: ['certificate:read_self'],
  },
  {
    key: 'campus-venues',
    label: 'Campus venues',
    icon: 'business-outline',
    color: colors.infoInk,
    route: '/venues',
    allPermissions: ['venue:read', 'registration:read_self'],
  },
  {
    key: 'my-roles',
    label: 'My roles',
    icon: 'id-card-outline',
    color: colors.infoInk,
    route: '/my-roles',
    anyPermissions: ['volunteer:manage', 'event:assign_staff'],
  },
  {
    key: 'manage-events',
    label: 'Manage events',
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
    key: 'create-event',
    label: 'Create event',
    icon: 'add-circle-outline',
    color: colors.brand,
    route: '/manage/events/new',
    anyPermissions: ['event:create'],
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
    route: '/manage/venues?tab=venues',
    anyPermissions: [
      'venue:manage',
      'venue:approve',
      'venue:request',
      'venue:read_allocations',
    ],
  },
  {
    key: 'add-venue',
    label: 'Add venue',
    icon: 'add-circle-outline',
    color: colors.accent,
    route: '/manage/venues?tab=venues&add=1',
    anyPermissions: ['venue:manage'],
  },
  {
    key: 'request-venue',
    label: 'Request venue',
    icon: 'location-outline',
    color: colors.accent,
    route: '/manage/venues/request',
    anyPermissions: ['venue:request'],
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
];

export function visibleQuickActions(
  canAny: (permissions: string[]) => boolean,
  canAll?: (permissions: string[]) => boolean,
): QuickAction[] {
  return QUICK_ACTIONS.filter((action) => {
    if (action.anyPermissions?.length && !canAny(action.anyPermissions)) return false;
    if (action.allPermissions?.length) {
      const matches = canAll
        ? canAll(action.allPermissions)
        : action.allPermissions.every((permission) => canAny([permission]));
      if (!matches) return false;
    }
    return true;
  });
}

export function chunkPages<T>(items: T[], size = 5): T[][] {
  if (items.length === 0) return [[]];
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size));
  return pages;
}
