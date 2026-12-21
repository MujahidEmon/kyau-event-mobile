import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { categoriesApi, departmentsApi, usersApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { initials, statusTone, titleCase } from '@/lib/format';

type AdminTab = 'users' | 'departments' | 'categories';

export default function AdminConfigScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { can } = useAuth();

  const canReadUsers = can('user:read_dept') || can('user:create');
  const canDeactivateUser = can('user:deactivate');
  const canReadDepartments = can('department:read') || can('department:update');
  const canDeactivateDepartment = can('department:deactivate');
  const canUpdateCategories = can('category:update') || can('category:create');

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

  const toggleUserStatus = (user: any) => {
    const nextStatus = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    Alert.alert(
      nextStatus === 'ACTIVE' ? 'Activate user' : 'Deactivate user',
      `${nextStatus === 'ACTIVE' ? 'Activate' : 'Deactivate'} ${user.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: nextStatus === 'ACTIVE' ? 'Activate' : 'Deactivate',
          style: nextStatus === 'ACTIVE' ? 'default' : 'destructive',
          onPress: async () => {
            setProcessingId(user.id);
            try {
              await usersApi.updateStatus(user.id, nextStatus);
              toast.ok(`User ${nextStatus === 'ACTIVE' ? 'activated' : 'deactivated'}.`);
              void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
            } catch (error) {
              toast.error(describeError(error, 'Could not update user status.'));
            } finally {
              setProcessingId(null);
            }
          },
        },
      ],
    );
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
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Administration</Text>
          <Text style={styles.topSub}>Users, departments and categories</Text>
        </View>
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
                <Card>
                  <LoadingState label="Loading users…" />
                </Card>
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
                        {canDeactivateUser ? (
                          <Button
                            label={activeUser ? 'Deactivate' : 'Activate'}
                            variant={activeUser ? 'danger' : 'secondary'}
                            size="sm"
                            icon={activeUser ? 'close-circle-outline' : 'checkmark-circle-outline'}
                            loading={busy}
                            disabled={busy}
                            onPress={() => toggleUserStatus(user)}
                            style={styles.actionButton}
                          />
                        ) : null}
                      </Card>
                    );
                  })}
                </View>
              )}
            </>
          ) : null}

          {tab === 'departments' && canReadDepartments ? (
            departmentsQuery.isLoading ? (
              <Card>
                <LoadingState label="Loading departments…" />
              </Card>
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
                    </Card>
                  );
                })}
              </View>
            )
          ) : null}

          {tab === 'categories' && canUpdateCategories ? (
            categoriesQuery.isLoading ? (
              <Card>
                <LoadingState label="Loading categories…" />
              </Card>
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
    </Screen>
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
  actionButton: { alignSelf: 'flex-start' },
});
