import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { categoriesApi, departmentsApi, usersApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChipSelect } from '@/components/ui/ChipSelect';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { GlassModal } from '@/components/ui/GlassModal';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { initials, statusTone, titleCase } from '@/lib/format';

type AdminTab = 'users' | 'departments' | 'categories';

export default function AdminConfigScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();

  const canReadUsers = can('user:read_dept') || can('user:create');
  const canCreateUser = can('user:create');
  const canDeactivateUser = can('user:deactivate');
  const canReadDepartments =
    can('department:read') || can('department:update') || can('department:create');
  const canCreateDepartment = can('department:create');
  const canUpdateDepartment = can('department:update');
  const canDeactivateDepartment = can('department:deactivate');
  const canUpdateCategories = can('category:update') || can('category:create');
  const canCreateCategory = can('category:create');

  const tabs: { key: AdminTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    ...(canReadUsers ? [{ key: 'users' as const, label: 'Users', icon: 'people-outline' as const }] : []),
    ...(canReadDepartments
      ? [{ key: 'departments' as const, label: 'Departments', icon: 'business-outline' as const }]
      : []),
    ...(canUpdateCategories
      ? [{ key: 'categories' as const, label: 'Categories', icon: 'grid-outline' as const }]
      : []),
  ];

  const [tab, setTab] = useState<AdminTab>(tabs[0]?.key ?? 'users');
  const [userSearch, setUserSearch] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [departmentModal, setDepartmentModal] = useState<{ open: boolean; department: any | null }>({
    open: false,
    department: null,
  });
  const [categoryModal, setCategoryModal] = useState(false);

  const usersQuery = useQuery({
    queryKey: ['admin-users', userSearch],
    queryFn: () =>
      usersApi.list({
        limit: 100,
        ...(userSearch.trim() ? { q: userSearch.trim() } : {}),
      }),
    enabled: tab === 'users' && canReadUsers,
  });
  const departmentsQuery = useQuery({
    queryKey: ['admin-departments'],
    queryFn: () => departmentsApi.list({ limit: 100 }),
    enabled: tab === 'departments' && canReadDepartments,
  });
  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => categoriesApi.list({ limit: 100 }),
    enabled: tab === 'categories' && canUpdateCategories,
  });

  const users = usersQuery.data?.data ?? [];
  const departments = departmentsQuery.data?.data ?? [];
  const categories = categoriesQuery.data?.data ?? [];

  const toggleUserStatus = async (user: any) => {
    const nextStatus = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const activating = nextStatus === 'ACTIVE';
    const confirmed = await confirm({
      title: activating ? 'Activate user' : 'Deactivate user',
      message: `${activating ? 'Activate' : 'Deactivate'} ${user.fullName}?`,
      confirmLabel: activating ? 'Activate' : 'Deactivate',
      danger: !activating,
      icon: activating ? 'checkmark-circle-outline' : 'person-remove-outline',
    });
    if (!confirmed) return;
    setProcessingId(user.id);
    try {
      await usersApi.updateStatus(user.id, nextStatus);
      toast.ok(`User ${activating ? 'activated' : 'deactivated'}.`);
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (error) {
      toast.error(describeError(error, 'Could not update user status.'));
    } finally {
      setProcessingId(null);
    }
  };

  const toggleDepartmentStatus = async (department: any) => {
    if (processingId) return;
    const nextStatus = department.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setProcessingId(department.id);
    try {
      await departmentsApi.updateStatus(department.id, nextStatus);
      toast.ok(`Department ${nextStatus === 'ACTIVE' ? 'activated' : 'deactivated'}.`);
      void queryClient.invalidateQueries({ queryKey: ['admin-departments'] });
      void queryClient.invalidateQueries({ queryKey: ['departments'] });
    } catch (error) {
      toast.error(describeError(error, 'Could not update department status.'));
    } finally {
      setProcessingId(null);
    }
  };

  const toggleCategory = async (category: any) => {
    if (processingId) return;
    setProcessingId(category.id);
    try {
      await categoriesApi.update(category.id, { isActive: !category.isActive });
      toast.ok(`Category ${category.isActive ? 'disabled' : 'enabled'}.`);
      void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
    } catch (error) {
      toast.error(describeError(error, 'Could not update category.'));
    } finally {
      setProcessingId(null);
    }
  };

  const refreshing =
    (tab === 'users' && usersQuery.isRefetching) ||
    (tab === 'departments' && departmentsQuery.isRefetching) ||
    (tab === 'categories' && categoriesQuery.isRefetching);

  const refresh = () => {
    if (tab === 'users') void usersQuery.refetch();
    else if (tab === 'departments') void departmentsQuery.refetch();
    else void categoriesQuery.refetch();
  };

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Administration</Text>
        </View>
        {tab === 'users' && canCreateUser ? (
          <Button
            label="Add"
            size="sm"
            icon="add-outline"
            onPress={() => router.push('/manage/admin/user/new' as never)}
          />
        ) : null}
        {tab === 'departments' && canCreateDepartment ? (
          <Button
            label="Add"
            size="sm"
            icon="add-outline"
            onPress={() => setDepartmentModal({ open: true, department: null })}
          />
        ) : null}
        {tab === 'categories' && canCreateCategory ? (
          <Button
            label="Add"
            size="sm"
            icon="add-outline"
            onPress={() => setCategoryModal(true)}
          />
        ) : null}
      </View>

      {tabs.length === 0 ? (
        <Card>
          <EmptyState
            icon="shield-outline"
            title="No admin access"
            message="Your account does not have administration permissions."
          />
        </Card>
      ) : (
        <>
          <View style={styles.seg}>
            {tabs.map((item) => {
              const active = tab === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setTab(item.key)}
                  style={[styles.segButton, active && styles.segButtonActive]}
                >
                  <Text style={[styles.segText, active && styles.segTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {tab === 'users' && canReadUsers ? (
            <>
              <TextField
                placeholder="Search users by name, email or student ID"
                icon="search-outline"
                value={userSearch}
                onChangeText={setUserSearch}
                autoCorrect={false}
                returnKeyType="search"
              />
              {usersQuery.isLoading ? (
                <SkeletonList rows={4} />
              ) : usersQuery.isError ? (
                <Card>
                  <ErrorState
                    message="Could not load users."
                    onRetry={() => void usersQuery.refetch()}
                  />
                </Card>
              ) : users.length === 0 ? (
                <Card>
                  <EmptyState
                    icon="people-outline"
                    title="No users found"
                    message={userSearch ? 'Try a different search.' : 'No users in your scope.'}
                  />
                </Card>
              ) : (
                <View style={styles.list}>
                  {users.map((user: any) => {
                    const activeUser = user.status === 'ACTIVE';
                    const busy = processingId === user.id;
                    return (
                      <Card key={user.id} style={styles.card}>
                        <View style={styles.cardTop}>
                          <View style={styles.avatar}>
                            <Text style={styles.avatarText}>{initials(user.fullName)}</Text>
                          </View>
                          <View style={styles.identity}>
                            <Text style={styles.name} numberOfLines={1}>
                              {user.fullName}
                            </Text>
                            <Text style={styles.sub} numberOfLines={1}>
                              {user.studentId ? `${user.studentId} · ` : ''}
                              {user.email}
                            </Text>
                            <Text style={styles.sub} numberOfLines={1}>
                              {user.department
                                ? `${user.department.code} · ${user.department.name}`
                                : 'No department'}
                            </Text>
                          </View>
                          <Badge
                            label={titleCase(user.status)}
                            tone={statusTone(user.status)}
                          />
                        </View>
                        {user.roles?.length ? (
                          <View style={styles.badges}>
                            {user.roles.map((role: any) => (
                              <Badge
                                key={`${role.id}-${role.departmentId ?? 'global'}`}
                                label={titleCase(role.name)}
                                tone="quiet"
                                dot={false}
                              />
                            ))}
                          </View>
                        ) : null}
                        <View style={styles.cardActions}>
                          <Button
                            label="Edit & roles"
                            variant="secondary"
                            size="sm"
                            icon="create-outline"
                            onPress={() => router.push(`/manage/admin/user/${user.id}` as never)}
                            style={styles.actionButton}
                          />
                          {canDeactivateUser ? (
                            <Button
                              label={activeUser ? 'Deactivate' : 'Activate'}
                              variant={activeUser ? 'danger' : 'secondary'}
                              size="sm"
                              icon={activeUser ? 'close-circle-outline' : 'checkmark-circle-outline'}
                              loading={busy}
                              disabled={busy}
                              onPress={() => void toggleUserStatus(user)}
                              style={styles.actionButton}
                            />
                          ) : null}
                        </View>
                      </Card>
                    );
                  })}
                </View>
              )}
            </>
          ) : null}

          {tab === 'departments' && canReadDepartments ? (
            departmentsQuery.isLoading ? (
              <SkeletonList rows={4} />
            ) : departmentsQuery.isError ? (
              <Card>
                <ErrorState
                  message="Could not load departments."
                  onRetry={() => void departmentsQuery.refetch()}
                />
              </Card>
            ) : (
              <View style={styles.list}>
                {departments.map((department: any) => {
                  const activeDept = department.status === 'ACTIVE';
                  const busy = processingId === department.id;
                  return (
                    <Card key={department.id} style={styles.card}>
                      <View style={styles.cardTop}>
                        <View style={styles.avatar}>
                          <Text style={styles.avatarText}>{department.code}</Text>
                        </View>
                        <View style={styles.identity}>
                          <Text style={styles.name} numberOfLines={2}>
                            {department.name}
                          </Text>
                          <Text style={styles.sub}>
                            {department.eventCount ?? 0} events · {department.userCount ?? 0} users
                          </Text>
                        </View>
                        <Badge
                          label={titleCase(department.status)}
                          tone={statusTone(department.status)}
                        />
                      </View>
                      {canUpdateDepartment || canDeactivateDepartment ? (
                        <View style={styles.cardActions}>
                          {canUpdateDepartment ? (
                            <Button
                              label="Edit"
                              variant="secondary"
                              size="sm"
                              icon="create-outline"
                              onPress={() => setDepartmentModal({ open: true, department })}
                              style={styles.actionButton}
                            />
                          ) : null}
                          {canDeactivateDepartment ? (
                            <Button
                              label={activeDept ? 'Deactivate' : 'Activate'}
                              variant={activeDept ? 'danger' : 'secondary'}
                              size="sm"
                              icon={activeDept ? 'close-circle-outline' : 'checkmark-circle-outline'}
                              loading={busy}
                              disabled={busy}
                              onPress={() => void toggleDepartmentStatus(department)}
                              style={styles.actionButton}
                            />
                          ) : null}
                        </View>
                      ) : null}
                    </Card>
                  );
                })}
              </View>
            )
          ) : null}

          {tab === 'categories' && canUpdateCategories ? (
            categoriesQuery.isLoading ? (
              <SkeletonList rows={4} />
            ) : categoriesQuery.isError ? (
              <Card>
                <ErrorState
                  message="Could not load categories."
                  onRetry={() => void categoriesQuery.refetch()}
                />
              </Card>
            ) : (
              <View style={styles.list}>
                {categories.map((category: any) => {
                  const activeCategory = Boolean(category.isActive);
                  const busy = processingId === category.id;
                  return (
                    <Card key={category.id} style={styles.categoryCard}>
                      <View style={styles.identity}>
                        <Text style={styles.name}>{category.name}</Text>
                        <Text style={styles.sub}>
                          {category.slug} · order {category.displayOrder ?? 0}
                        </Text>
                      </View>
                      <Badge
                        label={activeCategory ? 'Active' : 'Disabled'}
                        tone={activeCategory ? 'ok' : 'quiet'}
                      />
                      <Button
                        label={activeCategory ? 'Disable' : 'Enable'}
                        variant={activeCategory ? 'danger' : 'secondary'}
                        size="sm"
                        loading={busy}
                        disabled={busy}
                        onPress={() => void toggleCategory(category)}
                      />
                    </Card>
                  );
                })}
              </View>
            )
          ) : null}
        </>
      )}

      {departmentModal.open ? (
        <DepartmentModal
          department={departmentModal.department}
          onClose={() => setDepartmentModal({ open: false, department: null })}
          onSaved={() => {
            setDepartmentModal({ open: false, department: null });
            void queryClient.invalidateQueries({ queryKey: ['admin-departments'] });
            void queryClient.invalidateQueries({ queryKey: ['departments'] });
          }}
        />
      ) : null}

      {categoryModal ? (
        <CategoryModal
          onClose={() => setCategoryModal(false)}
          onSaved={() => {
            setCategoryModal(false);
            void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
            void queryClient.invalidateQueries({ queryKey: ['categories'] });
          }}
        />
      ) : null}
    </Screen>
  );
}

const APPROVED_CATEGORIES = [
  'Seminar',
  'Workshop',
  'Conference',
  'Training Session',
  'Department Tour',
  'Cultural Program',
];

function DepartmentModal({
  department,
  onClose,
  onSaved,
}: {
  department: any | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const editing = Boolean(department?.id);
  const [name, setName] = useState(department?.name ?? '');
  const [code, setCode] = useState(department?.code ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (name.trim().length < 2) {
      setError('Department name must be at least 2 characters.');
      return;
    }
    if (!/^[A-Za-z0-9-]{2,16}$/.test(code.trim())) {
      setError('Code must be 2–16 letters, digits or hyphens.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (editing) {
        await departmentsApi.update(department.id, { name: name.trim(), code: code.trim() });
      } else {
        await departmentsApi.create({ name: name.trim(), code: code.trim() });
      }
      toast.ok(editing ? 'Department updated.' : 'Department created.');
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not save the department.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="business-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderCopy}>
          <Text style={styles.modalTitle}>{editing ? 'Edit department' : 'New department'}</Text>
          <Text style={styles.modalSub}>Status is managed separately.</Text>
        </View>
        <Pressable onPress={onClose} style={styles.modalClose}>
          <Ionicons name="close" size={18} color={colors.ink2} />
        </Pressable>
      </View>
      <ScrollView
        style={styles.modalScroll}
        contentContainerStyle={styles.modalForm}
        keyboardShouldPersistTaps="handled"
      >
        <TextField
          label="Department name *"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Computer Science and Engineering"
        />
        <TextField
          label="Short code *"
          value={code}
          onChangeText={setCode}
          placeholder="e.g. CSE"
          autoCapitalize="characters"
          hint="2–16 letters, digits or hyphens."
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label={editing ? 'Save department' : 'Create department'}
          icon="checkmark-outline"
          loading={saving}
          disabled={saving}
          fullWidth
          onPress={() => void save()}
        />
      </ScrollView>
    </GlassModal>
  );
}

function CategoryModal({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(APPROVED_CATEGORIES[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      await categoriesApi.create({ name });
      toast.ok('Category created.');
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not create the category.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="grid-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderCopy}>
          <Text style={styles.modalTitle}>New category</Text>
          <Text style={styles.modalSub}>Only university-approved categories may be created.</Text>
        </View>
        <Pressable onPress={onClose} style={styles.modalClose}>
          <Ionicons name="close" size={18} color={colors.ink2} />
        </Pressable>
      </View>
      <View style={styles.modalForm}>
        <ChipSelect
          label="Approved category"
          value={name}
          onChange={setName}
          options={APPROVED_CATEGORIES.map((category) => ({
            value: category,
            label: category,
          }))}
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label="Create category"
          icon="checkmark-outline"
          loading={saving}
          disabled={saving}
          fullWidth
          onPress={() => void save()}
        />
      </View>
    </GlassModal>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  seg: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radii.md,
    backgroundColor: colors.surface3,
    gap: 4,
  },
  segButton: {
    flex: 1,
    height: 36,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segButtonActive: { backgroundColor: colors.surface },
  segText: { fontSize: 12, fontWeight: '600', color: colors.ink3 },
  segTextActive: { color: colors.ink, fontWeight: '700' },
  list: { gap: spacing.sm },
  card: { gap: spacing.sm },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.bold, fontSize: 11.5, fontWeight: '800', color: colors.brandStrong },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  sub: { fontSize: 11.5, color: colors.ink3 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  cardActions: { flexDirection: 'row', gap: spacing.sm },
  actionButton: { flex: 1 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  modalIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  modalTitle: { fontFamily: fonts.bold, fontSize: 17, fontWeight: '800', color: colors.ink },
  modalSub: { fontSize: 11.5, color: colors.ink3 },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  modalScroll: { maxHeight: '76%' },
  modalForm: { gap: spacing.md, paddingBottom: spacing.lg },
  errorText: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
});
