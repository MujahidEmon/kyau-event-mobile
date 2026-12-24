import { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { departmentsApi, usersApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChipSelect } from '@/components/ui/ChipSelect';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { titleCase } from '@/lib/format';
import { isAssignableAccountRole } from '@/permissions';

export default function CreateUserScreen() {
  const router = useRouter();
  const { can, me } = useAuth();
  const canCreate = can('user:create');
  const canAssignRoles = can('user:assign_role');
  const canReadDepartments = can('department:read');

  const departmentsQuery = useQuery({
    queryKey: ['admin-departments', 'create-user'],
    queryFn: () => departmentsApi.list({ limit: 100 }),
    enabled: canCreate && canReadDepartments,
  });
  const rolesQuery = useQuery({
    queryKey: ['admin-role-catalog'],
    queryFn: () => usersApi.rolesCatalog(),
    enabled: canCreate && canAssignRoles,
  });

  if (!canCreate) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Account creation is not available to you"
            message="Creating accounts requires the user:create permission."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <CreateUserForm
      canAssignRoles={canAssignRoles}
      departments={(departmentsQuery.data?.data ?? []) as any[]}
      fallbackDepartment={me?.department ?? null}
      roles={((rolesQuery.data ?? []) as any[]).filter(isAssignableAccountRole)}
      onBack={() => router.back()}
      onCreated={(userId) =>
        router.replace(`/manage/admin/user/${userId}` as never)
      }
    />
  );
}

function CreateUserForm({
  canAssignRoles,
  departments,
  fallbackDepartment,
  roles,
  onBack,
  onCreated,
}: {
  canAssignRoles: boolean;
  departments: any[];
  fallbackDepartment: { id: string; name: string; code: string } | null;
  roles: any[];
  onBack: () => void;
  onCreated: (userId: string) => void;
}) {
  const toast = useToast();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [phone, setPhone] = useState('');
  const [departmentId, setDepartmentId] = useState(fallbackDepartment?.id ?? '');
  const [roleId, setRoleId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{
    userId: string;
    fullName: string;
    login: string;
    initialPassword: string;
  } | null>(null);

  const departmentOptions = departments.length
    ? departments.map((department) => ({
        value: department.id,
        label: `${department.code} · ${department.name}`,
      }))
    : fallbackDepartment
      ? [
          {
            value: fallbackDepartment.id,
            label: `${fallbackDepartment.code} · ${fallbackDepartment.name}`,
          },
        ]
      : [];
  const roleOptions = [
    { value: '', label: 'No role yet' },
    ...roles.map((role) => ({
      value: role.id,
      label: `${titleCase(role.name)} · ${titleCase(role.scopeType ?? 'SELF')}`,
    })),
  ];
  const selectedRole = roles.find((role) => role.id === roleId) ?? null;

  const submit = async () => {
    if (saving) return;
    const name = fullName.trim();
    const mail = email.trim().toLowerCase();
    const sid = studentId.trim();
    const tel = phone.trim();
    if (name.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!mail && !sid) {
      setError('Provide an email address or a student ID.');
      return;
    }
    if (mail && !/^\S+@\S+\.\S+$/.test(mail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (tel && (tel.length < 6 || tel.length > 20)) {
      setError('Phone number must be between 6 and 20 characters.');
      return;
    }
    if (selectedRole?.scopeType === 'DEPARTMENT' && !departmentId) {
      setError('Choose a department for a department-scoped role.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const result = await usersApi.create({
        fullName: name,
        ...(mail ? { email: mail } : {}),
        ...(sid ? { studentId: sid } : {}),
        ...(tel ? { phone: tel } : {}),
        ...(departmentId ? { departmentId } : {}),
        ...(roleId ? { roleIds: [roleId] } : {}),
      });
      toast.ok('Account created.');
      setCreated({
        userId: result.user.id,
        fullName: result.user.fullName,
        login: result.user.email ?? result.user.studentId ?? '—',
        initialPassword: result.initialPassword,
      });
    } catch (err) {
      setError(describeError(err, 'Could not create the account.'));
    } finally {
      setSaving(false);
    }
  };

  if (created) {
    return (
      <Screen>
        <View style={styles.topRow}>
          <View style={{ width: 40, height: 40 }} />
          <View style={styles.topText}>
            <Text style={styles.topTitle}>Account created</Text>
          </View>
        </View>
        <Card tone="brand" style={styles.successCard}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark-circle-outline" size={26} color={colors.brandStrong} />
          </View>
          <Text style={styles.successTitle}>Share these one-time credentials</Text>
          <Text style={styles.successText}>
            The initial password is shown once. The user should sign in and change it.
          </Text>
          <View style={styles.credentialBox}>
            <Text style={styles.credentialLabel}>Login</Text>
            <Text style={styles.credentialValue} selectable>
              {created.login}
            </Text>
            <Text style={styles.credentialLabel}>Initial password</Text>
            <Text style={styles.credentialValue} selectable>
              {created.initialPassword}
            </Text>
          </View>
          <Button
            label="Share credentials"
            icon="share-social-outline"
            variant="secondary"
            fullWidth
            onPress={() =>
              void Share.share({
                message: `KYAU Events account\nLogin: ${created.login}\nTemporary password: ${created.initialPassword}`,
              })
            }
          />
          <Button
            label="Open account"
            icon="person-outline"
            fullWidth
            onPress={() => onCreated(created.userId)}
          />
          <Button label="Back to administration" variant="ghost" fullWidth onPress={onBack} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>New account</Text>
        </View>
      </View>

      <Card style={styles.card}>
        <TextField
          label="Full name *"
          value={fullName}
          onChangeText={setFullName}
          placeholder="e.g. Ayesha Rahman"
        />
        <TextField
          label="University email"
          value={email}
          onChangeText={setEmail}
          placeholder="name@kyau.edu.bd"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <TextField
          label="Student ID"
          value={studentId}
          onChangeText={setStudentId}
          placeholder="e.g. CSE-2021-001"
          autoCapitalize="characters"
          hint="Provide an email or student ID as the login identifier."
        />
        <TextField
          label="Phone"
          value={phone}
          onChangeText={setPhone}
          placeholder="01XXXXXXXXX"
          keyboardType="phone-pad"
        />
        {departmentOptions.length > 0 ? (
          <ChipSelect
            label="Department"
            value={departmentId}
            onChange={setDepartmentId}
            options={departmentOptions}
          />
        ) : null}
        {canAssignRoles && roleOptions.length > 1 ? (
          <ChipSelect
            label="Initial role"
            value={roleId}
            onChange={setRoleId}
            options={roleOptions}
            hint={
              selectedRole?.scopeType === 'DEPARTMENT'
                ? 'Department-scoped roles bind to the selected department.'
                : 'Roles can also be changed later from the account page.'
            }
          />
        ) : null}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <View style={styles.actions}>
          <Button
            label="Cancel"
            variant="secondary"
            onPress={onBack}
            disabled={saving}
            style={styles.actionButton}
          />
          <Button
            label="Create account"
            icon="person-add-outline"
            loading={saving}
            disabled={saving}
            onPress={() => void submit()}
            style={styles.actionButton}
          />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  card: { gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  actionButton: { flex: 1 },
  errorText: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  successCard: { gap: spacing.md, alignItems: 'stretch' },
  successIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  successTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
  },
  successText: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink2, textAlign: 'center' },
  credentialBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: 4,
  },
  credentialLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.ink3,
  },
  credentialValue: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: spacing.xs,
  },
});
