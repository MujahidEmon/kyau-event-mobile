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
];

const ROLE_OPTIONS: { value: string; label: string; hint: string }[] = [
  {
    value: 'EVENT_ORGANIZER',
    label: 'Event organizer',
    hint: 'Manages event operations and details',
  },
  {
    value: 'REGISTRATION_MANAGER',
    label: 'Registration manager',
    hint: 'Reviews and approves registrations',
  },
  {
    value: 'PAYMENT_VERIFIER',
    label: 'Payment verifier',
    hint: 'Verifies manual payment proofs',
  },
  {
    value: 'FINANCE_MANAGER',
    label: 'Finance manager',
    hint: 'Manages payment configuration and notes',
  },
  {
    value: 'ATTENDANCE_SCANNER',
    label: 'Attendance scanner',
    hint: 'Scans tickets and checks in attendees',
  },
  {
    value: 'COMMITTEE_LEAD',
    label: 'Committee lead',
    hint: 'Leads committee members and tasks',
  },
  {
    value: 'COMMITTEE_MEMBER',
    label: 'Committee member',
    hint: 'Works on committee tasks',
  },
  {
    value: 'VOLUNTEER_COORDINATOR',
    label: 'Volunteer coordinator',
    hint: 'Coordinates event volunteers',
  },
  { value: 'VOLUNTEER', label: 'Volunteer', hint: 'Helps run event duties' },
  {
    value: 'CERTIFICATE_MANAGER',
    label: 'Certificate manager',
    hint: 'Issues and manages certificates',
  },
  {
    value: 'FOOD_MANAGER',
    label: 'Food manager',
    hint: 'Manages food operations',
  },
];

interface AssignableUser {
  id: string;
  fullName: string;
  email?: string;
  studentId?: string | null;
  employeeId?: string | null;
  department?: { id?: string; name?: string; code?: string } | null;
  roles?: string[];
}

function roleLabelForValue(value?: string | null, customRole?: { name?: string } | null): string {
  if (customRole?.name) return customRole.name;
  return ROLE_OPTIONS.find((option) => option.value === value)?.label ?? titleCase(value ?? 'Event role');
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
  const canAssign = Boolean(
    event && canForEvent('event:assign_staff', event.id, event.departmentId),
  );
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
  const users = (usersQuery.data?.data ?? []) as AssignableUser[];
  const selectedRoleOption = ROLE_OPTIONS.find((option) => option.value === selectedRole);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['event-assignments', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['event', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['my-assignments'] });
  };

  const assign = async () => {
    if (!eventId || !selectedRole || !selectedUser || assigning) return;
    setAssigning(true);
    try {
      await assignmentsApi.create(String(eventId), {
        userId: selectedUser.id,
        assignmentType: selectedRole,
      });
      toast.ok(
        `${selectedUser.fullName} assigned as ${roleLabelForValue(selectedRole)}.`,
      );
      setSelectedUser(null);
      setSearch('');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not assign the role.'));
    } finally {
      setAssigning(false);
    }
  };

  const removeAssignment = async (assignment: any) => {
    if (!eventId || removingId) return;
    const name = assignment.user?.fullName ?? 'this person';
    const label = roleLabelForValue(assignment.assignmentType, assignment.customRole);
    const confirmed = await confirm({
      title: 'Remove role',
      message: `Remove ${name} as ${label} from this event?`,
      confirmLabel: 'Remove role',
      cancelLabel: 'Keep role',
      danger: true,
      icon: 'person-remove-outline',
    });
    if (!confirmed) return;
    setRemovingId(assignment.id);
    try {
      await assignmentsApi.remove(String(eventId), assignment.id);
      toast.ok('Role removed.');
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
            message="Managing event roles requires the event:assign_staff permission for this event."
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
          <Text style={styles.topTitle}>Assign roles</Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {event.title}
          </Text>
        </View>
        <Badge label={titleCase(event.status)} tone={statusTone(event.status)} />
      </View>

      {!editable ? (
        <Card tone="surface2" style={styles.lockNote}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.ink3} />
          <Text style={styles.lockText}>
            Roles can only be changed while the event is in draft, review, or approved state.
          </Text>
        </Card>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>CURRENT TEAM</Text>
            <Text style={styles.sectionTitle}>Assigned roles</Text>
          </View>
          <Badge label={`${assignments.length}`} tone="quiet" dot={false} />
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
        ) : assignments.length === 0 ? (
          <Card>
            <EmptyState
              icon="people-outline"
              title="No roles assigned yet"
              message="Assign organizers, registration managers, payment verifiers and scanners below."
            />
          </Card>
        ) : (
          <Card padded={false} style={styles.listCard}>
            {assignments.map((assignment: any, index: number) => {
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
                        <Text style={styles.permissionCount}>
                          {permissionCount} permission{permissionCount === 1 ? '' : 's'}
                        </Text>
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
              <Text style={styles.sectionTitle}>Assign a new role</Text>
            </View>
          </View>

          <Card style={styles.formCard}>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>1. Choose a role *</Text>
              <View style={styles.chipWrap}>
                {ROLE_OPTIONS.map((option) => {
                  const active = selectedRole === option.value;
                  return (
                    <PressableScale
                      key={option.value}
                      pressedScale={0.95}
                      onPress={() => setSelectedRole(option.value)}
                      style={[styles.roleChip, active && styles.roleChipActive]}
                    >
                      <Text
                        style={[styles.roleChipText, active && styles.roleChipTextActive]}
                      >
                        {option.label}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
              <Text style={styles.roleHint}>
                {selectedRoleOption
                  ? selectedRoleOption.hint
                  : 'Pick the responsibility you want to delegate for this event.'}
              </Text>
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>2. Choose a person *</Text>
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
                        <View style={[styles.userAvatar, selected && styles.userAvatarSelected]}>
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

            {selectedUser && selectedRole ? (
              <View style={styles.selectionSummary}>
                <Text style={styles.selectionText} numberOfLines={2}>
                  Assign <Text style={styles.selectionStrong}>{selectedUser.fullName}</Text>{' '}
                  as{' '}
                  <Text style={styles.selectionStrong}>
                    {roleLabelForValue(selectedRole)}
                  </Text>
                </Text>
              </View>
            ) : null}

            <Button
              label="Assign role"
              icon="person-add-outline"
              fullWidth
              loading={assigning}
              disabled={!selectedUser || !selectedRole || assigning}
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
  },
  selectionText: { fontSize: 12, lineHeight: 17, color: colors.ink2 },
  selectionStrong: { fontWeight: '800', color: colors.ink },
});
