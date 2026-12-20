import type { Me } from '@/types/api';

export function permissionMatches(granted: string, required: string): boolean {
  if (!granted || !required) return false;
  if (granted === '*' || granted === required) return true;
  if (granted.endsWith(':*')) {
    const prefix = granted.slice(0, -1);
    return required.startsWith(prefix);
  }
  return false;
}

export function hasPermission(permissions: string[] | undefined, required: string): boolean {
  if (!permissions || permissions.length === 0) return false;
  return permissions.some((granted) => permissionMatches(granted, required));
}

export function hasAnyPermission(permissions: string[] | undefined, required: string[]): boolean {
  return required.some((key) => hasPermission(permissions, key));
}

export function hasAllPermissions(permissions: string[] | undefined, required: string[]): boolean {
  return required.every((key) => hasPermission(permissions, key));
}

export function canForEvent(
  me: Me | null | undefined,
  required: string,
  eventId?: string | null,
  departmentId?: string | null,
): boolean {
  if (!me) return false;
  if (hasPermission(me.permissions, required)) return true;
  const scopes = me.scopes;
  if (!scopes) return false;
  if (eventId) {
    const grants = scopes.events?.[eventId];
    if (grants?.some((granted) => permissionMatches(granted, required))) return true;
  }
  if (departmentId) {
    const grants = scopes.departments?.[departmentId];
    if (grants?.some((granted) => permissionMatches(granted, required))) return true;
  }
  return false;
}

export function canAnyForEvent(
  me: Me | null | undefined,
  required: string[],
  eventId?: string | null,
  departmentId?: string | null,
): boolean {
  return required.some((key) => canForEvent(me, key, eventId, departmentId));
}

export type PermissionCheck = (required: string) => boolean;

export const STAFF_PERMISSION_KEYS = [
  'registration:read_dept',
  'registration:read_assigned',
  'registration:approve',
  'registration:reject',
  'payment:read_assigned',
  'payment:verify',
  'payment:reject',
  'payment:configure',
  'attendance:checkin',
  'attendance:manual_checkin',
  'event:create',
  'event:update',
  'event:approve',
  'event:hod_approve',
  'event:assign_staff',
  'committee:manage',
  'report:read_assigned',
  'report:read_dept',
  'report:read_any',
  'venue:approve',
  'venue:request',
  'certificate:issue',
  'feedback:read_summary',
  'user:read_dept',
  'user:create',
  'department:read',
] as const;

export function isStaffUser(me: Me | null | undefined): boolean {
  if (!me) return false;
  return hasAnyPermission(me.permissions, [...STAFF_PERMISSION_KEYS]);
}

export function isSuperAdminUser(me: Me | null | undefined): boolean {
  if (!me) return false;
  return (
    hasPermission(me.permissions, '*') ||
    (hasPermission(me.permissions, 'event:approve') &&
      (hasPermission(me.permissions, 'venue:manage') ||
        hasPermission(me.permissions, 'department:create')))
  );
}

export function isParticipantUser(me: Me | null | undefined): boolean {
  if (!me) return false;
  return hasAnyPermission(me.permissions, [
    'registration:create_self',
    'payment:submit_self',
    'certificate:read_self',
    'feedback:submit_self',
  ]);
}
