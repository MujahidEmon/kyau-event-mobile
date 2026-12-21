import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { committeesApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';

const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'];

export default function CommitteeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const committeeId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { me, canForEvent } = useAuth();
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  const committeeQuery = useQuery({
    queryKey: ['committee', committeeId],
    queryFn: () => committeesApi.detail(String(committeeId)),
    enabled: Boolean(committeeId),
  });
  const tasksQuery = useQuery({
    queryKey: ['committee-tasks', committeeId],
    queryFn: () => committeesApi.tasks(String(committeeId), { limit: 100 }),
    enabled: Boolean(committeeId),
  });

  const committee = committeeQuery.data;
  const tasks = tasksQuery.data?.data ?? [];
  const eventId = committee?.eventId ?? null;
  const departmentId = committee?.event?.departmentId ?? null;
  const canManageTasks = canForEvent('committee:manage_tasks', eventId, departmentId);

  const updateStatus = async (task: any, status: string) => {
    if (updatingTaskId || task.status === status) return;
    setUpdatingTaskId(task.id);
    try {
      await committeesApi.updateTask(task.id, { status });
      toast.ok(`Task moved to ${titleCase(status)}.`);
      void queryClient.invalidateQueries({ queryKey: ['committee-tasks', committeeId] });
      void queryClient.invalidateQueries({ queryKey: ['committees'] });
    } catch (error) {
      toast.error(describeError(error, 'Could not update the task.'));
    } finally {
      setUpdatingTaskId(null);
    }
  };

  if (committeeQuery.isLoading) {
    return (
      <Screen>
        <LoadingState label="Loading committee…" />
      </Screen>
    );
  }

  if (committeeQuery.isError || !committee) {
    return (
      <Screen>
        <ErrorState
          title="Committee unavailable"
          message="Could not load this committee or you do not have access."
          onRetry={() => void committeeQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen
      refreshing={tasksQuery.isRefetching}
      onRefresh={() => {
        void committeeQuery.refetch();
        void tasksQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {committee.name || titleCase(committee.type)}
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {committee.event?.title ?? 'Committee'}
          </Text>
        </View>
        <Badge label={titleCase(committee.type)} tone="brand" dot={false} />
      </View>

      {committee.description ? (
        <Card tone="surface2">
          <Text style={styles.description}>{committee.description}</Text>
        </Card>
      ) : null}

      <Card style={styles.infoCard}>
        <View style={styles.infoRow}>
          <Ionicons name="people-outline" size={16} color={colors.brandStrong} />
          <Text style={styles.infoText}>
            {committee.members?.length ?? 0} member
            {(committee.members?.length ?? 0) === 1 ? '' : 's'}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="list-outline" size={16} color={colors.brandStrong} />
          <Text style={styles.infoText}>
            {committee.taskCount ?? tasks.length} task{((committee.taskCount ?? tasks.length) === 1) ? '' : 's'}
          </Text>
        </View>
      </Card>

      {committee.members && committee.members.length > 0 ? (
        <Card style={styles.infoCard}>
          <Text style={styles.sectionHeading}>Members</Text>
          {committee.members.map((member: any) => (
            <View key={member.id} style={styles.memberRow}>
              <View style={styles.memberDot} />
              <Text style={styles.memberName}>{member.user?.fullName ?? 'Member'}</Text>
              <Badge
                label={titleCase(member.roleInCommittee)}
                tone={member.roleInCommittee === 'LEAD' ? 'brand' : 'quiet'}
              />
            </View>
          ))}
        </Card>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Tasks</Text>
        <Badge label={`${tasks.length} tasks`} tone="quiet" dot={false} />
      </View>

      {tasksQuery.isLoading ? (
        <Card>
          <LoadingState label="Loading tasks…" />
        </Card>
      ) : tasksQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load committee tasks."
            onRetry={() => void tasksQuery.refetch()}
          />
        </Card>
      ) : tasks.length === 0 ? (
        <Card>
          <EmptyState
            icon="list-outline"
            title="No tasks yet"
            message="Tasks assigned to this committee will appear here."
          />
        </Card>
      ) : (
        <View style={styles.taskList}>
          {tasks.map((task: any) => {
            const canUpdate = canManageTasks || task.assigneeId === me?.id;
            const busy = updatingTaskId === task.id;
            return (
              <Card key={task.id} style={styles.taskCard}>
                <View style={styles.taskHeader}>
                  <Text style={styles.taskTitle} numberOfLines={2}>
                    {task.title}
                  </Text>
                  <Badge label={titleCase(task.status)} tone={statusTone(task.status)} />
                </View>
                {task.description ? (
                  <Text style={styles.taskDescription}>{task.description}</Text>
                ) : null}
                <View style={styles.taskMetaRow}>
                  <Ionicons name="person-outline" size={13} color={colors.ink3} />
                  <Text style={styles.taskMeta}>
                    {task.assignee?.fullName ?? 'Unassigned'}
                    {task.dueAt ? ` · Due ${formatDateTime(task.dueAt)}` : ''}
                  </Text>
                </View>
                {canUpdate ? (
                  <View style={styles.statusRow}>
                    {TASK_STATUSES.map((status) => {
                      const selected = task.status === status;
                      return (
                        <Pressable
                          key={status}
                          onPress={() => void updateStatus(task, status)}
                          disabled={busy}
                          style={[
                            styles.statusChip,
                            selected && styles.statusChipActive,
                            busy && { opacity: 0.6 },
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusChipText,
                              selected && styles.statusChipTextActive,
                            ]}
                          >
                            {titleCase(status)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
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
  topTitle: { fontFamily: fonts.bold, fontSize: 18, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  description: { fontSize: 12.5, lineHeight: 19, color: colors.ink2 },
  infoCard: { gap: spacing.sm },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  infoText: { fontSize: 12.5, color: colors.ink2, fontWeight: '600' },
  sectionHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  memberDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.brand },
  memberName: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.ink },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 17, fontWeight: '800', color: colors.ink },
  taskList: { gap: spacing.md },
  taskCard: { gap: spacing.sm },
  taskHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  taskTitle: { flex: 1, fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  taskDescription: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink2 },
  taskMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  taskMeta: { flex: 1, fontSize: 11.5, color: colors.ink3 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  statusChip: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusChipActive: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  statusChipText: { fontSize: 10.5, fontWeight: '700', color: colors.ink2 },
  statusChipTextActive: { color: '#FFFFFF' },
});
