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
  const scopes = me.scopes;
  if (!scopes) return hasPermission(me.permissions, required);
  if (hasPermission(scopes.global ?? [], required)) return true;
  if (eventId && hasPermission(scopes.events?.[eventId] ?? [], required)) return true;
  if (departmentId && hasPermission(scopes.departments?.[departmentId] ?? [], required)) return true;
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
  'event:read_dept',
  'event:read_any',
  'event:read_assigned',
  'event:create',
  'event:update',
  'event:submit',
  'event:approve',
  'event:hod_approve',
  'event:reject',
  'event:hod_reject',
  'event:publish',
  'event:cancel',
  'event:complete',
  'event:archive',
  'event:assign_staff',
  'registration:read_dept',
  'registration:read_assigned',
  'registration:read_participant_data',
  'registration:approve',
  'registration:reject',
  'registration:export',
  'payment:read_assigned',
  'payment:verify',
  'payment:reject',
  'payment:request_resubmission',
  'payment:add_note',
  'payment:read_proof',
  'payment:configure',
  'attendance:checkin',
  'attendance:manual_checkin',
  'attendance:correct',
  'attendance:read_assigned',
  'committee:read_assigned',
  'committee:manage',
  'committee:manage_tasks',
  'committee:update_own_task',
  'report:read_assigned',
  'report:read_dept',
  'report:read_any',
  'report:export',
  'venue:manage',
  'venue:approve',
  'venue:request',
  'venue:cancel',
  'venue:read_allocations',
  'certificate:issue',
  'certificate:revoke',
  'feedback:read_summary',
  'user:read_dept',
  'user:read_any',
  'user:create',
  'user:update',
  'user:deactivate',
  'user:assign_role',
  'department:read',
  'department:create',
  'department:update',
  'department:deactivate',
  'category:create',
  'category:update',
  'category:deactivate',
  'audit:read',
  'food:read',
  'food:manage',
  'volunteer:manage',
] as const;

export function isStaffUser(me: Me | null | undefined): boolean {
  if (!me) return false;
  const roleNames = (me.roles ?? []).map((role) => role.name);
  if (
    roleNames.some((name) =>
      ['SUPER_ADMIN', 'ADMIN', 'DEPT_ADMIN', 'FACULTY', 'ORGANIZER'].includes(name),
    )
  ) {
    return true;
  }
  // Classify by account/department scope only. Event-scoped duties assigned to
  // a student or faculty-staff member must not replace the participant home.
  const global = me.scopes?.global ?? [];
  if (hasAnyPermission(global, [...STAFF_PERMISSION_KEYS])) return true;
  for (const granted of Object.values(me.scopes?.departments ?? {})) {
    if (hasAnyPermission(granted, [...STAFF_PERMISSION_KEYS])) return true;
  }
  return false;
}

export const ASSIGNABLE_ACCOUNT_ROLE_NAMES = [
  'SUPER_ADMIN',
  'ADMIN',
  'DEPT_ADMIN',
  'FACULTY',
  'FACULTY_STAFF',
  'STUDENT',
  'GUEST',
] as const;

export function isAssignableAccountRole(role: { name?: string } | null | undefined): boolean {
  return Boolean(role?.name && (ASSIGNABLE_ACCOUNT_ROLE_NAMES as readonly string[]).includes(role.name));
}

export function isOrganizerAssignment(
  assignment: any,
  eventId?: string | null,
): boolean {
  if (!assignment) return false;
  if (eventId && assignment.eventId && assignment.eventId !== eventId) return false;
  if (['ORGANIZER', 'EVENT_ORGANIZER'].includes(assignment.assignmentType)) return true;
  const permissions: string[] = assignment.effectivePermissions ?? [];
  return hasPermission(permissions, 'event:update') || hasPermission(permissions, '*');
}

export const PARTICIPANT_PERMISSION_KEYS = [
  'registration:create_self',
  'registration:read_self',
  'payment:submit_self',
  'payment:read_self',
  'certificate:read_self',
  'feedback:submit_self',
] as const;

export function isManagementOnlyAccount(me: Me | null | undefined): boolean {
  const roles = me?.roles ?? [];
  return roles.some((role) => role.name === 'ADMIN' || role.name === 'SUPER_ADMIN');
}

export function isParticipantPermission(permission: string): boolean {
  return (PARTICIPANT_PERMISSION_KEYS as readonly string[]).includes(permission);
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

export function isHodAccount(me: Me | null | undefined): boolean {
  const roles = me?.roles ?? [];
  return roles.some((role) => role.name === 'DEPT_ADMIN' || role.name === 'HOD');
}

export function isFacultyAccount(me: Me | null | undefined): boolean {
  if (isHodAccount(me) || isManagementOnlyAccount(me)) return false;
  const roles = me?.roles ?? [];
  return roles.some((role) => role.name === 'FACULTY' || role.name === 'ORGANIZER');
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
