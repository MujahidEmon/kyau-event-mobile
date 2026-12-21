import { useDeferredValue, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { assignmentsApi, eventsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { PressableScale } from '@/components/ui/PressableScale';
import { Screen } from '@/components/ui/Screen';
import {
  AccessDeniedState,
  EmptyState,
  ErrorState,
} from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { initials, statusTone, titleCase } from '@/lib/format';

const EDITABLE_STATUSES = [
  'DRAFT',
  'REJECTED',
  'PENDING_HOD_APPROVAL',
  'PENDING_SUPER_ADMIN_APPROVAL',
  'APPROVED',
  'PUBLISHED',
];

interface RoleOption {
  value: string;
  label: string;
  hint: string;
}

const ROLE_GROUPS: {
  key: string;
  label: string;
  hint: string;
  roles: RoleOption[];
}[] = [
  {
    key: 'leadership',
    label: 'Event leadership',
    hint: 'Runs the event and coordinates the team',
    roles: [
      {
        value: 'EVENT_ORGANIZER',
        label: 'Event organizer',
        hint: 'Full event operations: edits, staff, registrations, check-in and reports',
      },
    ],
  },
  {
    key: 'operations',
    label: 'Operations',
    hint: 'Registrations, payments, finance and entry scanning',
    roles: [
      {
        value: 'REGISTRATION_MANAGER',
        label: 'Registration manager',
        hint: 'Reviews, approves and manages registrations',
      },
      {
        value: 'PAYMENT_VERIFIER',
        label: 'Payment verifier',
        hint: 'Verifies or rejects manual payment proofs',
      },
      {
        value: 'FINANCE_MANAGER',
        label: 'Finance manager',
        hint: 'Configures payment settings and adds notes',
      },
      {
        value: 'ATTENDANCE_SCANNER',
        label: 'Attendance scanner',
        hint: 'Scans tickets and checks in attendees',
      },
    ],
  },
  {
    key: 'committees',
    label: 'Committees',
    hint: 'Committee leads coordinate members and tasks',
    roles: [
      {
        value: 'COMMITTEE_LEAD',
        label: 'Committee lead',
        hint: 'Leads committee members and manages tasks',
      },
      {
        value: 'COMMITTEE_MEMBER',
        label: 'Committee member',
        hint: 'Completes assigned committee tasks',
      },
    ],
  },
  {
    key: 'volunteers',
    label: 'Volunteers',
    hint: 'The Volunteer Coordinator builds and manages the volunteer team',
    roles: [
      {
        value: 'VOLUNTEER_COORDINATOR',
        label: 'Volunteer coordinator',
        hint: 'Adds and removes volunteers for this event',
      },
      {
        value: 'VOLUNTEER',
        label: 'Volunteer',
        hint: 'Helps run event duties and tasks',
      },
    ],
  },
  {
    key: 'special',
    label: 'Special duties',
    hint: 'Certificates and food operations',
    roles: [
      {
        value: 'CERTIFICATE_MANAGER',
        label: 'Certificate manager',
        hint: 'Issues and manages event certificates',
      },
      {
        value: 'FOOD_MANAGER',
        label: 'Food manager',
        hint: 'Manages food operations for the event',
      },
    ],
  },
];

const ROLE_OPTIONS = ROLE_GROUPS.flatMap((group) => group.roles);
const VOLUNTEER_ROLE = ROLE_OPTIONS.find((option) => option.value === 'VOLUNTEER')!;

interface AssignableUser {
  id: string;
  fullName: string;
  email?: string;
  studentId?: string | null;
  employeeId?: string | null;
  department?: { id?: string; name?: string; code?: string } | null;
  roles?: string[];
}

function roleLabelForValue(
  value?: string | null,
  customRole?: { name?: string } | null,
): string {
  if (customRole?.name) return customRole.name;
  return (
    ROLE_OPTIONS.find((option) => option.value === value)?.label ??
    titleCase(value ?? 'Event role')
  );
}

export default function EventAssignmentsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { canForEvent } = useAuth();

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [selectedRole, setSelectedRole] = useState('');
  const [selectedUser, setSelectedUser] = useState<AssignableUser | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });
  const event = eventQuery.data;
  const canManageTeam = Boolean(
    event && canForEvent('event:assign_staff', event.id, event.departmentId),
  );
  const canCoordinateVolunteers = Boolean(
    event && canForEvent('volunteer:manage', event.id, event.departmentId),
  );
  const canAssign = canManageTeam || canCoordinateVolunteers;
  const volunteerOnly = canAssign && !canManageTeam;
  const editable = Boolean(event && EDITABLE_STATUSES.includes(event.status));

  const assignmentsQuery = useQuery({
    queryKey: ['event-assignments', eventId],
    queryFn: () => assignmentsApi.list(String(eventId)),
    enabled: Boolean(eventId) && eventQuery.isSuccess && canAssign,
  });

  const usersQuery = useQuery({
    queryKey: ['assignable-users', eventId, deferredSearch],
    queryFn: () =>
      assignmentsApi.assignableUsers(String(eventId), {
        limit: 30,
        ...(deferredSearch.trim() ? { q: deferredSearch.trim() } : {}),
      }),
    enabled: Boolean(eventId) && eventQuery.isSuccess && canAssign && editable,
    staleTime: 30_000,
  });

  const assignments = assignmentsQuery.data ?? [];
  const visibleAssignments = volunteerOnly
    ? assignments.filter(
        (assignment: any) =>
          assignment.assignmentType === 'VOLUNTEER' && !assignment.customRoleId,
      )
    : assignments;
  const users = (usersQuery.data?.data ?? []) as AssignableUser[];
  const effectiveRole = volunteerOnly ? 'VOLUNTEER' : selectedRole;
  const selectedRoleOption = volunteerOnly
    ? VOLUNTEER_ROLE
    : ROLE_OPTIONS.find((option) => option.value === selectedRole);
  const duplicateAssignment = Boolean(
    selectedUser &&
      effectiveRole &&
      assignments.some(
        (assignment: any) =>
          assignment.userId === selectedUser.id &&
          assignment.assignmentType === effectiveRole &&
          !assignment.customRoleId,
      ),
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['event-assignments', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['event', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['my-assignments'] });
  };

  const assign = async () => {
    if (!eventId || !effectiveRole || !selectedUser || assigning || duplicateAssignment) {
      return;
    }
    setAssigning(true);
    try {
      await assignmentsApi.create(String(eventId), {
        userId: selectedUser.id,
        assignmentType: effectiveRole,
      });
      toast.ok(
        volunteerOnly
          ? `${selectedUser.fullName} added as a volunteer.`
          : `${selectedUser.fullName} assigned as ${roleLabelForValue(effectiveRole)}.`,
      );
      setSelectedUser(null);
      setSearch('');
      invalidate();
    } catch (error) {
      toast.error(
        describeError(error, 'Could not assign the role.'),
      );
    } finally {
      setAssigning(false);
    }
  };

  const removeAssignment = async (assignment: any) => {
    if (!eventId || removingId) return;
    const name = assignment.user?.fullName ?? 'this person';
    const label = roleLabelForValue(assignment.assignmentType, assignment.customRole);
    const confirmed = await confirm({
      title: volunteerOnly ? 'Remove volunteer' : 'Remove role',
      message: volunteerOnly
        ? `Remove ${name} from the volunteer team?`
        : `Remove ${name} as ${label} from this event?`,
      confirmLabel: volunteerOnly ? 'Remove volunteer' : 'Remove role',
      cancelLabel: 'Keep',
      danger: true,
      icon: 'person-remove-outline',
    });
    if (!confirmed) return;
    setRemovingId(assignment.id);
    try {
      await assignmentsApi.remove(String(eventId), assignment.id);
      toast.ok(volunteerOnly ? 'Volunteer removed.' : 'Role removed.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not remove the role.'));
    } finally {
      setRemovingId(null);
    }
  };

  if (eventQuery.isLoading) {
    return (
      <Screen>
        <SkeletonList rows={4} />
      </Screen>
    );
  }

  if (eventQuery.isError || !event) {
    return (
      <Screen>
        <Card>
          <ErrorState
            title="Event unavailable"
            message="Could not load this event."
            onRetry={() => void eventQuery.refetch()}
          />
        </Card>
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  if (!canAssign) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Role assignment is not available"
            message="Managing event roles requires the event:assign_staff permission (or volunteer:manage for volunteers)."
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      refreshing={
        eventQuery.isRefetching ||
        assignmentsQuery.isRefetching ||
        usersQuery.isRefetching
      }
      onRefresh={() => {
        void eventQuery.refetch();
        void assignmentsQuery.refetch();
        if (usersQuery.isEnabled) void usersQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>
            {volunteerOnly ? 'Volunteer team' : 'Assign roles'}
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {event.title}
          </Text>
        </View>
        <Badge label={titleCase(event.status)} tone={statusTone(event.status)} />
      </View>

      <Card tone="surface2" style={styles.chainCard}>
        <View style={styles.chainIcon}>
          <Ionicons
            name={volunteerOnly ? 'people-outline' : 'git-network-outline'}
            size={18}
            color={colors.brandStrong}
          />
        </View>
        <View style={styles.chainCopy}>
          <Text style={styles.chainTitle}>
            {volunteerOnly ? 'Volunteer Coordinator access' : 'Chain of command'}
          </Text>
          <Text style={styles.chainText}>
            {volunteerOnly
              ? 'You can add and remove volunteers for this event. Event organizers and department staff handle all other roles.'
              : 'Event managers assign every role. The Event Organizer runs the team, the Volunteer Coordinator builds the volunteer team, and approvals stay with HOD and Super Admin.'}
          </Text>
        </View>
      </Card>

      {!editable ? (
        <Card tone="surface2" style={styles.lockNote}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.ink3} />
          <Text style={styles.lockText}>
            Roles are locked for cancelled, completed, or archived events.
          </Text>
        </Card>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>
              {volunteerOnly ? 'VOLUNTEER TEAM' : 'CURRENT TEAM'}
            </Text>
            <Text style={styles.sectionTitle}>
              {volunteerOnly ? 'Volunteers' : 'Assigned roles'}
            </Text>
          </View>
          <Badge label={`${visibleAssignments.length}`} tone="quiet" dot={false} />
        </View>

        {assignmentsQuery.isLoading ? (
          <SkeletonList rows={2} avatar lines={2} />
        ) : assignmentsQuery.isError ? (
          <Card>
            <ErrorState
              message="Could not load assigned roles."
              onRetry={() => void assignmentsQuery.refetch()}
            />
          </Card>
        ) : visibleAssignments.length === 0 ? (
          <Card>
            <EmptyState
              icon={volunteerOnly ? 'people-outline' : 'people-outline'}
              title={volunteerOnly ? 'No volunteers yet' : 'No roles assigned yet'}
              message={
                volunteerOnly
                  ? 'Add volunteers for this event using the form below.'
                  : 'Assign organizers, operations staff, committee members and volunteers below.'
              }
            />
          </Card>
        ) : (
          <Card padded={false} style={styles.listCard}>
            {visibleAssignments.map((assignment: any, index: number) => {
              const label = roleLabelForValue(
                assignment.assignmentType,
                assignment.customRole,
              );
              const permissionCount = assignment.effectivePermissions?.length ?? 0;
              const meta = [
                assignment.user?.department
                  ? `${assignment.user.department.code} · ${assignment.user.department.name}`
                  : null,
                assignment.user?.studentId,
                assignment.user?.employeeId,
                assignment.user?.email,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <View key={assignment.id}>
                  {index > 0 ? <View style={styles.divider} /> : null}
                  <View style={styles.assignmentRow}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {initials(assignment.user?.fullName ?? '?')}
                      </Text>
                    </View>
                    <View style={styles.assignmentBody}>
                      <Text style={styles.assignmentName} numberOfLines={1}>
                        {assignment.user?.fullName ?? 'Unknown user'}
                      </Text>
                      <View style={styles.roleBadgeRow}>
                        <Badge label={label} tone="brand" dot={false} />
                        {!volunteerOnly ? (
                          <Text style={styles.permissionCount}>
                            {permissionCount} permission
                            {permissionCount === 1 ? '' : 's'}
                          </Text>
                        ) : null}
                      </View>
                      {meta ? (
                        <Text style={styles.assignmentMeta} numberOfLines={2}>
                          {meta}
                        </Text>
                      ) : null}
                    </View>
                    {editable ? (
                      <PressableScale
                        pressedScale={0.9}
                        disabled={Boolean(removingId)}
                        onPress={() => void removeAssignment(assignment)}
                        style={styles.removeButton}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${label} from ${assignment.user?.fullName ?? 'user'}`}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={17}
                          color={colors.badInk}
                        />
                      </PressableScale>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </Card>
        )}
      </View>

      {editable ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionEyebrow}>ADD TO TEAM</Text>
              <Text style={styles.sectionTitle}>
                {volunteerOnly ? 'Add a volunteer' : 'Assign a new role'}
              </Text>
            </View>
          </View>

          <Card style={styles.formCard}>
            {volunteerOnly ? (
              <View style={styles.fixedRole}>
                <View style={styles.fixedRoleIcon}>
                  <Ionicons name="people-outline" size={17} color={colors.brandStrong} />
                </View>
                <View style={styles.fixedRoleCopy}>
                  <Text style={styles.fixedRoleTitle}>Role: Volunteer</Text>
                  <Text style={styles.fixedRoleSub}>
                    Volunteers help with event duties and assigned tasks.
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>1. Choose a role *</Text>
                {ROLE_GROUPS.map((group) => (
                  <View key={group.key} style={styles.roleGroup}>
                    <View style={styles.roleGroupHeader}>
                      <Text style={styles.roleGroupTitle}>{group.label}</Text>
                      <Text style={styles.roleGroupHint}>{group.hint}</Text>
                    </View>
                    <View style={styles.chipWrap}>
                      {group.roles.map((option) => {
                        const active = selectedRole === option.value;
                        return (
                          <PressableScale
                            key={option.value}
                            pressedScale={0.95}
                            onPress={() => setSelectedRole(option.value)}
                            style={[styles.roleChip, active && styles.roleChipActive]}
                          >
                            <Text
                              style={[
                                styles.roleChipText,
                                active && styles.roleChipTextActive,
                              ]}
                            >
                              {option.label}
                            </Text>
                          </PressableScale>
                        );
                      })}
                    </View>
                  </View>
                ))}
                <Text style={styles.roleHint}>
                  {selectedRoleOption
                    ? selectedRoleOption.hint
                    : 'Pick the responsibility you want to delegate for this event.'}
                </Text>
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>
                {volunteerOnly ? 'Choose a volunteer *' : '2. Choose a person *'}
              </Text>
              <TextField
                placeholder="Search name, email, student ID or employee ID"
                icon="search-outline"
                value={search}
                onChangeText={setSearch}
                autoCorrect={false}
                returnKeyType="search"
              />

              {usersQuery.isLoading ? (
                <SkeletonList rows={2} avatar lines={2} />
              ) : usersQuery.isError ? (
                <ErrorState
                  message="Could not load people."
                  onRetry={() => void usersQuery.refetch()}
                />
              ) : users.length === 0 ? (
                <View style={styles.noPeople}>
                  <Ionicons name="search-outline" size={17} color={colors.ink3} />
                  <Text style={styles.noPeopleText}>
                    No active accounts match this search.
                  </Text>
                </View>
              ) : (
                <View style={styles.userList}>
                  {users.slice(0, 15).map((user) => {
                    const selected = selectedUser?.id === user.id;
                    const detail = [
                      user.department
                        ? `${user.department.code} · ${user.department.name}`
                        : null,
                      user.roles?.slice(0, 2).join(', '),
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    const contact = [
                      user.studentId ? `ID ${user.studentId}` : null,
                      user.employeeId ? `Employee ${user.employeeId}` : null,
                      user.email,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <PressableScale
                        key={user.id}
                        pressedScale={0.985}
                        onPress={() => setSelectedUser(user)}
                        style={[styles.userRow, selected && styles.userRowSelected]}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <View
                          style={[
                            styles.userAvatar,
                            selected && styles.userAvatarSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.userAvatarText,
                              selected && styles.userAvatarTextSelected,
                            ]}
                          >
                            {initials(user.fullName)}
                          </Text>
                        </View>
                        <View style={styles.userCopy}>
                          <Text style={styles.userName} numberOfLines={1}>
                            {user.fullName}
                          </Text>
                          {detail ? (
                            <Text style={styles.userMeta} numberOfLines={1}>
                              {detail}
                            </Text>
                          ) : null}
                          {contact ? (
                            <Text style={styles.userMeta} numberOfLines={1}>
                              {contact}
                            </Text>
                          ) : null}
                        </View>
                        <Ionicons
                          name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                          size={20}
                          color={selected ? colors.brandStrong : colors.ink4}
                        />
                      </PressableScale>
                    );
                  })}
                  {users.length > 15 ? (
                    <Text style={styles.moreHint}>
                      Showing 15 of {users.length}. Refine your search to find more people.
                    </Text>
                  ) : null}
                </View>
              )}
            </View>

            {selectedUser && effectiveRole ? (
              <View
                style={[
                  styles.selectionSummary,
                  duplicateAssignment && styles.selectionSummaryWarn,
                ]}
              >
                <Text style={styles.selectionText} numberOfLines={2}>
                  {volunteerOnly ? (
                    <>
                      Add <Text style={styles.selectionStrong}>{selectedUser.fullName}</Text>{' '}
                      as a <Text style={styles.selectionStrong}>Volunteer</Text>
                    </>
                  ) : (
                    <>
                      Assign{' '}
                      <Text style={styles.selectionStrong}>{selectedUser.fullName}</Text>{' '}
                      as{' '}
                      <Text style={styles.selectionStrong}>
                        {roleLabelForValue(effectiveRole)}
                      </Text>
                    </>
                  )}
                </Text>
                {duplicateAssignment ? (
                  <Text style={styles.duplicateText}>
                    Already assigned to this role on this event.
                  </Text>
                ) : null}
              </View>
            ) : null}

            <Button
              label={
                duplicateAssignment
                  ? 'Already assigned'
                  : volunteerOnly
                    ? 'Add volunteer'
                    : 'Assign role'
              }
              icon={volunteerOnly ? 'person-add-outline' : 'person-add-outline'}
              fullWidth
              loading={assigning}
              disabled={
                !selectedUser || !effectiveRole || assigning || duplicateAssignment
              }
              onPress={() => void assign()}
            />
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },

  chainCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  chainIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  chainCopy: { flex: 1, minWidth: 0, gap: 3 },
  chainTitle: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
  chainText: { fontSize: 11, lineHeight: 16, color: colors.ink2 },

  lockNote: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  lockText: { flex: 1, fontSize: 11.5, lineHeight: 17, color: colors.ink2 },

  section: { gap: spacing.md },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleWrap: { flex: 1, minWidth: 0, gap: 1 },
  sectionEyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: colors.brandStrong,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.ink,
  },

  listCard: { gap: 0 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.line,
    marginHorizontal: spacing.lg,
  },
  assignmentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  avatarText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: '800',
    color: colors.brandStrong,
  },
  assignmentBody: { flex: 1, minWidth: 0, gap: 4 },
  assignmentName: { fontSize: 13, fontWeight: '800', color: colors.ink },
  roleBadgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  permissionCount: { fontSize: 10, color: colors.ink3 },
  assignmentMeta: { fontSize: 10.5, lineHeight: 15, color: colors.ink3 },
  removeButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(175,52,32,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(175,52,32,0.16)',
  },

  formCard: { gap: spacing.md },
  field: { gap: 8 },
  fieldLabel: { fontSize: 11.5, fontWeight: '800', color: colors.ink2 },
  fixedRole: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  fixedRoleIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  fixedRoleCopy: { flex: 1, minWidth: 0, gap: 2 },
  fixedRoleTitle: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
  fixedRoleSub: { fontSize: 11, lineHeight: 15.5, color: colors.ink2 },
  roleGroup: { gap: 6, marginTop: 2 },
  roleGroupHeader: { gap: 1 },
  roleGroupTitle: { fontSize: 11, fontWeight: '800', color: colors.ink },
  roleGroupHint: { fontSize: 10, color: colors.ink3 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  roleChip: {
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleChipActive: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  roleChipText: { fontSize: 11.5, fontWeight: '700', color: colors.ink2 },
  roleChipTextActive: { color: '#FFFFFF' },
  roleHint: { fontSize: 11, lineHeight: 16, color: colors.ink3 },
  noPeople: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: glass.surfaceSoft,
    borderWidth: 1,
    borderColor: glass.borderMuted,
  },
  noPeopleText: { flex: 1, fontSize: 11.5, color: colors.ink3 },
  userList: {
    borderRadius: radii.lg,
    backgroundColor: glass.surfaceSoft,
    borderWidth: 1,
    borderColor: glass.borderMuted,
    overflow: 'hidden',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: glass.borderMuted,
  },
  userRowSelected: { backgroundColor: glass.brandTint },
  userAvatar: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  userAvatarSelected: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  userAvatarText: { fontSize: 10.5, fontWeight: '800', color: colors.ink2 },
  userAvatarTextSelected: { color: '#FFFFFF' },
  userCopy: { flex: 1, minWidth: 0, gap: 1 },
  userName: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
  userMeta: { fontSize: 10, color: colors.ink3 },
  moreHint: { padding: spacing.sm, fontSize: 10.5, color: colors.ink3, textAlign: 'center' },
  selectionSummary: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
    gap: 3,
  },
  selectionSummaryWarn: {
    backgroundColor: 'rgba(175,52,32,0.08)',
    borderColor: 'rgba(175,52,32,0.18)',
  },
  selectionText: { fontSize: 12, lineHeight: 17, color: colors.ink2 },
  selectionStrong: { fontWeight: '800', color: colors.ink },
  duplicateText: { fontSize: 11, fontWeight: '700', color: colors.badInk },
});
