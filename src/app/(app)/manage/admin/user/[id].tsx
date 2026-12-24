import { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { departmentsApi, usersApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, ErrorState } from '@/components/ui/States';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { initials, statusTone, titleCase } from '@/lib/format';
import { isAssignableAccountRole } from '@/permissions';

export default function AdminUserDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { me, can } = useAuth();

  const canRead = can('user:read_dept') || can('user:read_any') || can('user:create');
  const canUpdate = can('user:update');
  const canAssignRoles = can('user:assign_role');
  const canDeactivate = can('user:deactivate');

  const userQuery = useQuery({
    queryKey: ['admin-user', userId],
    queryFn: () => usersApi.detail(String(userId)),
    enabled: Boolean(userId) && canRead,
  });
  const rolesQuery = useQuery({
    queryKey: ['admin-role-catalog'],
    queryFn: () => usersApi.rolesCatalog(),
    enabled: canRead && canAssignRoles,
  });
  const departmentsQuery = useQuery({
    queryKey: ['admin-departments'],
    queryFn: () => departmentsApi.list({ limit: 100 }),
    enabled: canRead && canAssignRoles,
  });

  const [processing, setProcessing] = useState<string | null>(null);
  const [grantDepartmentId, setGrantDepartmentId] = useState('');
  const [resetResult, setResetResult] = useState<{ token: string; expiresAt: string } | null>(null);

  if (!canRead) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Account details are not available to you"
            message="Viewing account details requires user administration access."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (userQuery.isLoading) {
    return (
      <Screen>
        <SkeletonDetail />
      </Screen>
    );
  }

  if (userQuery.isError || !userQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Account unavailable"
          message="Could not load this account or it is outside your scope."
          onRetry={() => void userQuery.refetch()}
        />
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const user = userQuery.data;
  const rolesCatalog = ((rolesQuery.data ?? []) as any[]).filter(isAssignableAccountRole);
  const assignedRoles = (user.roles ?? []) as any[];
  const activeUser = user.status === 'ACTIVE';
  const departmentId = grantDepartmentId || user.department?.id || me?.department?.id || null;
  const departmentOptions = (departmentsQuery.data?.data ?? []).map((department: any) => ({
    value: department.id,
    label: `${department.code} · ${department.name}`,
  }));
  const unassignedRoles = rolesCatalog.filter((role) => {
    const targetDepartment = role.scopeType === 'DEPARTMENT' ? departmentId : null;
    if (role.scopeType === 'DEPARTMENT' && !targetDepartment) return false;
    return !assignedRoles.some(
      (assigned) =>
        assigned.name === role.name &&
        (assigned.departmentId ?? null) === (targetDepartment ?? null),
    );
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-user', userId] });
    void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
  };

  const toggleStatus = async () => {
    const nextStatus = activeUser ? 'INACTIVE' : 'ACTIVE';
    const confirmed = await confirm({
      title: activeUser ? 'Deactivate account' : 'Activate account',
      message: `${activeUser ? 'Deactivate' : 'Activate'} ${user.fullName}?`,
      confirmLabel: activeUser ? 'Deactivate' : 'Activate',
      danger: activeUser,
      icon: activeUser ? 'person-remove-outline' : 'checkmark-circle-outline',
    });
    if (!confirmed) return;
    setProcessing('status');
    try {
      await usersApi.updateStatus(user.id, nextStatus);
      toast.ok(`Account ${activeUser ? 'deactivated' : 'activated'}.`);
      await userQuery.refetch();
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not update account status.'));
    } finally {
      setProcessing(null);
    }
  };

  const assignRole = async (role: any) => {
    if (processing) return;
    if (role.scopeType === 'DEPARTMENT' && !departmentId) {
      toast.error('Choose a department for a department-scoped role first.');
      return;
    }
    setProcessing(`assign-${role.id}`);
    try {
      await usersApi.assignRole(user.id, {
        roleId: role.id,
        ...(role.scopeType === 'DEPARTMENT' && departmentId ? { departmentId } : {}),
      });
      toast.ok(`${titleCase(role.name)} role assigned.`);
      await userQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (error) {
      toast.error(describeError(error, 'Could not assign the role.'));
    } finally {
      setProcessing(null);
    }
  };

  const revokeRole = async (role: any) => {
    if (processing) return;
    const confirmed = await confirm({
      title: 'Revoke role',
      message: `Remove the ${titleCase(role.name)} role from ${user.fullName}?`,
      confirmLabel: 'Revoke',
      danger: true,
      icon: 'shield-outline',
    });
    if (!confirmed) return;
    setProcessing(`revoke-${role.id}`);
    try {
      await usersApi.revokeRole(user.id, role.id);
      toast.ok('Role revoked.');
      await userQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (error) {
      toast.error(describeError(error, 'Could not revoke the role.'));
    } finally {
      setProcessing(null);
    }
  };

  const issuePasswordReset = async () => {
    if (processing) return;
    setProcessing('reset');
    try {
      const result = await usersApi.requestPasswordReset(user.id);
      setResetResult(result);
      toast.ok('Password reset token issued.');
    } catch (error) {
      toast.error(describeError(error, 'Could not issue a password reset token.'));
    } finally {
      setProcessing(null);
    }
  };

  return (
    <Screen
      refreshing={userQuery.isRefetching}
      onRefresh={() => {
        void userQuery.refetch();
        void rolesQuery.refetch();
        void departmentsQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Account</Text>
        </View>
        <Badge label={titleCase(user.status)} tone={statusTone(user.status)} />
      </View>

      <Card style={styles.profileCard}>
        <View style={styles.profileTop}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(user.fullName)}</Text>
          </View>
          <View style={styles.profileCopy}>
            <Text style={styles.name}>{user.fullName}</Text>
            <Text style={styles.sub}>{user.email ?? user.studentId ?? '—'}</Text>
            <Text style={styles.sub}>
              {user.department
                ? `${user.department.code} · ${user.department.name}`
                : 'No department'}
            </Text>
          </View>
        </View>
        <View style={styles.metaGrid}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Student ID</Text>
            <Text style={styles.metaValue}>{user.studentId ?? '—'}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Phone</Text>
            <Text style={styles.metaValue}>{user.phone ?? '—'}</Text>
          </View>
        </View>
      </Card>

      {canUpdate ? (
        <EditProfileCard
          key={user.id}
          userId={user.id}
          initialName={user.fullName ?? ''}
          initialPhone={user.phone ?? ''}
          onSaved={() => {
            void userQuery.refetch();
            void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
          }}
        />
      ) : null}

      <Card style={styles.card}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.brandStrong} />
            <Text style={styles.sectionTitle}>Roles</Text>
          </View>
          <Badge label={`${assignedRoles.length}`} tone="quiet" dot={false} />
        </View>
        {assignedRoles.length === 0 ? (
          <Text style={styles.muted}>No roles assigned.</Text>
        ) : (
          <View style={styles.roleList}>
            {assignedRoles.map((role: any) => (
              <View key={`${role.id}-${role.departmentId ?? 'global'}`} style={styles.roleRow}>
                <Badge
                  label={titleCase(role.name)}
                  tone={role.name === 'SUPER_ADMIN' ? 'brand' : 'quiet'}
                  dot={false}
                />
                <View style={{ flex: 1 }} />
                {canAssignRoles ? (
                  <Button
                    label="Revoke"
                    size="sm"
                    variant="danger"
                    loading={processing === `revoke-${role.id}`}
                    disabled={Boolean(processing)}
                    onPress={() => void revokeRole(role)}
                  />
                ) : null}
              </View>
            ))}
          </View>
        )}

        {canAssignRoles ? (
          <View style={styles.assignBlock}>
            <SelectField
              label="Department for department roles"
              value={departmentId ?? ''}
              options={departmentOptions}
              onChange={(value) => setGrantDepartmentId(value)}
              placeholder="Select a department…"
              hint="HOD and Faculty bind to this department; pick another department to grant the same role there."
              searchable
              icon="business-outline"
            />
            {unassignedRoles.length === 0 ? (
              <Text style={styles.muted}>
                No additional roles available for this account.
              </Text>
            ) : (
              <>
                <Text style={styles.assignLabel}>Assign a role</Text>
                <View style={styles.assignList}>
                  {unassignedRoles.map((role: any) => (
                    <View key={role.id} style={styles.assignRow}>
                      <View style={styles.assignCopy}>
                        <Text style={styles.assignName}>{titleCase(role.name)}</Text>
                        <Text style={styles.assignSub}>
                          {titleCase(role.scopeType ?? 'SELF')}
                          {role.description ? ` · ${role.description}` : ''}
                        </Text>
                      </View>
                      <Button
                        label="Assign"
                        size="sm"
                        loading={processing === `assign-${role.id}`}
                        disabled={Boolean(processing)}
                        onPress={() => void assignRole(role)}
                      />
                    </View>
                  ))}
                </View>
              </>
            )}
          </View>
        ) : null}
      </Card>

      {canUpdate || canDeactivate ? (
        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Account controls</Text>
          {canUpdate ? (
            <Button
              label="Issue password reset token"
              variant="secondary"
              icon="key-outline"
              loading={processing === 'reset'}
              disabled={Boolean(processing)}
              fullWidth
              onPress={() => void issuePasswordReset()}
            />
          ) : null}
          {resetResult ? (
            <View style={styles.resetBox}>
              <Text style={styles.resetTitle}>One-time reset token</Text>
              <Text style={styles.resetHelp}>
                Share this token with {user.fullName}. It expires at{' '}
                {new Date(resetResult.expiresAt).toLocaleString()}.
              </Text>
              <Text style={styles.tokenText} selectable>
                {resetResult.token}
              </Text>
              <Button
                label="Share token"
                variant="secondary"
                size="sm"
                icon="share-social-outline"
                onPress={() =>
                  void Share.share({
                    message: `KYAU Events password reset\nAccount: ${user.email ?? user.studentId ?? ''}\nReset token: ${resetResult.token}\nExpires: ${new Date(resetResult.expiresAt).toLocaleString()}`,
                  })
                }
              />
            </View>
          ) : null}
          {canDeactivate ? (
            <Button
              label={activeUser ? 'Deactivate account' : 'Activate account'}
              variant={activeUser ? 'danger' : 'secondary'}
              icon={activeUser ? 'person-remove-outline' : 'checkmark-circle-outline'}
              loading={processing === 'status'}
              disabled={Boolean(processing)}
              fullWidth
              onPress={() => void toggleStatus()}
            />
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}

function EditProfileCard({
  userId,
  initialName,
  initialPhone,
  onSaved,
}: {
  userId: string;
  initialName: string;
  initialPhone: string;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [fullName, setFullName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (phone.trim() && (phone.trim().length < 6 || phone.trim().length > 20)) {
      setError('Phone number must be between 6 and 20 characters.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await usersApi.update(userId, {
        fullName: fullName.trim(),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });
      toast.ok('Profile updated.');
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not update the profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Text style={styles.sectionTitle}>Edit profile</Text>
      <TextField label="Full name *" value={fullName} onChangeText={setFullName} />
      <TextField
        label="Phone"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="01XXXXXXXXX"
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <Button
        label="Save profile"
        icon="checkmark-outline"
        loading={saving}
        disabled={saving}
        fullWidth
        onPress={() => void save()}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  profileCard: { gap: spacing.md },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.brandStrong },
  profileCopy: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.bold, fontSize: 16, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 11.5, color: colors.ink3 },
  metaGrid: { flexDirection: 'row', gap: spacing.md },
  metaItem: { flex: 1, gap: 2 },
  metaLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.ink3,
  },
  metaValue: { fontSize: 12.5, fontWeight: '600', color: colors.ink },
  card: { gap: spacing.md },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  muted: { fontSize: 12, lineHeight: 18, color: colors.ink3 },
  roleList: { gap: spacing.sm },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  assignBlock: { gap: spacing.sm, marginTop: spacing.xs },
  assignLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  assignList: { gap: spacing.sm },
  assignRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.sm,
  },
  assignCopy: { flex: 1, minWidth: 0, gap: 1 },
  assignName: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  assignSub: { fontSize: 10.5, color: colors.ink3 },
  resetBox: {
    backgroundColor: colors.brandWash,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  resetTitle: { fontFamily: fonts.bold, fontSize: 13, fontWeight: '700', color: colors.brandInk },
  resetHelp: { fontSize: 11.5, lineHeight: 17, color: colors.ink2 },
  tokenText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  errorText: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
});
