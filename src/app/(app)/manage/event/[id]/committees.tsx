import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { assignmentsApi, committeesApi, eventsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChipSelect } from '@/components/ui/ChipSelect';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { GlassModal } from '@/components/ui/GlassModal';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';

const COMMITTEE_TYPES = [
  'ORGANIZING',
  'REGISTRATION',
  'TRANSPORT',
  'FINANCE',
  'HOSPITALITY',
  'DISCIPLINE',
  'MEDIA',
  'DECORATION',
  'TECHNICAL',
  'RECEPTION',
  'CULTURAL',
  'VOLUNTEER',
];
const TYPE_OPTIONS = COMMITTEE_TYPES.map((type) => ({ value: type, label: titleCase(type) }));
const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'];
const STATUS_OPTIONS = TASK_STATUSES.map((status) => ({ value: status, label: titleCase(status) }));

export default function EventCommitteesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { me, canForEvent, canAnyForEvent } = useAuth();

  const [selectedId, setSelectedId] = useState('');
  const [committeeModal, setCommitteeModal] = useState<{ open: boolean; committee: any | null }>({
    open: false,
    committee: null,
  });
  const [memberModal, setMemberModal] = useState(false);
  const [taskModal, setTaskModal] = useState<{ open: boolean; task: any | null }>({
    open: false,
    task: null,
  });
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });
  const departmentId = eventQuery.data?.departmentId ?? null;
  const canManage = canForEvent('committee:manage', eventId, departmentId);
  const canManageTasksPermission = canForEvent('committee:manage_tasks', eventId, departmentId);
  const canRead = canAnyForEvent(
    ['committee:read_assigned', 'committee:manage', 'committee:manage_tasks', 'committee:update_own_task'],
    eventId,
    departmentId,
  );

  const committeesQuery = useQuery({
    queryKey: ['event-committees', eventId],
    queryFn: () => committeesApi.forEvent(String(eventId)),
    enabled: Boolean(eventId) && canRead,
    retry: false,
  });
  const committees = committeesQuery.data?.data ?? [];
  const activeId = selectedId || committees[0]?.id || '';

  const committeeQuery = useQuery({
    queryKey: ['committee', activeId],
    queryFn: () => committeesApi.detail(String(activeId)),
    enabled: Boolean(activeId),
  });
  const tasksQuery = useQuery({
    queryKey: ['committee-tasks', activeId],
    queryFn: () => committeesApi.tasks(String(activeId), { limit: 100 }),
    enabled: Boolean(activeId),
  });
  const assignableQuery = useQuery({
    queryKey: ['assignable-users', eventId],
    queryFn: () => assignmentsApi.assignableUsers(String(eventId), { limit: 100 }),
    enabled: Boolean(eventId) && (canManage || canManageTasksPermission),
    staleTime: 60_000,
  });

  const committee = committeeQuery.data;
  const members = committee?.members ?? [];
  const tasks = tasksQuery.data?.data ?? [];
  const assignableUsers = assignableQuery.data?.data ?? [];

  const isLead = members.some(
    (member: any) =>
      (member.user?.id ?? member.userId) === me?.id && member.roleInCommittee === 'LEAD',
  );
  const canManageTasks = canManageTasksPermission || canManage || isLead;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['event-committees', eventId] });
    if (activeId) {
      void queryClient.invalidateQueries({ queryKey: ['committee', activeId] });
      void queryClient.invalidateQueries({ queryKey: ['committee-tasks', activeId] });
    }
    void queryClient.invalidateQueries({ queryKey: ['my-committees'] });
    void queryClient.invalidateQueries({ queryKey: ['committees'] });
    void queryClient.invalidateQueries({ queryKey: ['event', eventId] });
  };

  if (!canRead) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Committees are not available to you"
            message="Event committees are visible to committee members and event managers."
          />
        </Card>
      </Screen>
    );
  }

  const deleteCommittee = async () => {
    if (!committee) return;
    const ok = await confirm({
      title: 'Delete committee',
      message: `Delete "${committee.name ?? titleCase(committee.type)}" and its tasks?`,
      confirmLabel: 'Delete',
      danger: true,
      icon: 'trash-outline',
    });
    if (!ok) return;
    try {
      await committeesApi.deleteCommittee(committee.id);
      toast.ok('Committee deleted.');
      setSelectedId('');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not delete the committee.'));
    }
  };

  const removeMember = async (member: any) => {
    const userId = member.user?.id ?? member.userId;
    if (!userId) return;
    const ok = await confirm({
      title: 'Remove member',
      message: `Remove ${member.user?.fullName ?? 'this member'} from the committee?`,
      confirmLabel: 'Remove',
      danger: true,
      icon: 'person-remove-outline',
    });
    if (!ok) return;
    try {
      await committeesApi.removeMember(committee.id, userId);
      toast.ok('Member removed.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not remove the member.'));
    }
  };

  const changeTaskStatus = async (task: any, status: string) => {
    if (updatingTaskId || task.status === status) return;
    setUpdatingTaskId(task.id);
    try {
      await committeesApi.updateTask(task.id, { status });
      toast.ok(`Task moved to ${titleCase(status)}.`);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not update the task.'));
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const deleteTask = async (task: any) => {
    const ok = await confirm({
      title: 'Delete task',
      message: `Delete "${task.title}"?`,
      confirmLabel: 'Delete',
      danger: true,
      icon: 'trash-outline',
    });
    if (!ok) return;
    try {
      await committeesApi.deleteTask(task.id);
      toast.ok('Task deleted.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not delete the task.'));
    }
  };

  const refreshing =
    committeesQuery.isRefetching || committeeQuery.isRefetching || tasksQuery.isRefetching;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        void committeesQuery.refetch();
        void committeeQuery.refetch();
        void tasksQuery.refetch();
        void eventQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Committees</Text>
        </View>
        {canManage ? (
          <Button
            label="New"
            size="sm"
            icon="add-outline"
            onPress={() => setCommitteeModal({ open: true, committee: null })}
          />
        ) : null}
      </View>

      {committeesQuery.isLoading ? (
        <SkeletonList rows={4} />
      ) : committeesQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load committees for this event."
            onRetry={() => void committeesQuery.refetch()}
          />
        </Card>
      ) : committees.length === 0 ? (
        <Card>
          <EmptyState
            icon="people-circle-outline"
            title="No committees yet"
            message="Create a committee to organise members and tasks for this event."
            actionLabel={canManage ? 'New committee' : undefined}
            onAction={canManage ? () => setCommitteeModal({ open: true, committee: null }) : undefined}
          />
        </Card>
      ) : (
        <>
          <Card padded={false} style={styles.committeeList}>
            {committees.map((item: any, index: number) => {
              const active = item.id === activeId;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setSelectedId(item.id)}
                  style={[
                    styles.committeeRow,
                    active && styles.committeeRowActive,
                    index === committees.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={styles.committeeIcon}>
                    <Ionicons name="layers-outline" size={17} color={colors.brandStrong} />
                  </View>
                  <View style={styles.committeeCopy}>
                    <Text style={styles.committeeName} numberOfLines={1}>
                      {item.name || titleCase(item.type)}
                    </Text>
                    <Text style={styles.committeeSub} numberOfLines={1}>
                      {titleCase(item.type)} · {item.memberCount ?? 0} members · {item.taskCount ?? 0} tasks
                    </Text>
                  </View>
                  {active ? (
                    <Ionicons name="chevron-forward" size={17} color={colors.brandStrong} />
                  ) : null}
                </Pressable>
              );
            })}
          </Card>

          {committeeQuery.isLoading ? (
            <SkeletonList rows={3} />
          ) : committeeQuery.isError || !committee ? (
            <Card>
              <ErrorState
                message="Could not load committee details."
                onRetry={() => void committeeQuery.refetch()}
              />
            </Card>
          ) : (
            <>
              <Card style={styles.section}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionTitleRow}>
                    <Ionicons name="people-outline" size={18} color={colors.brandStrong} />
                    <View style={styles.sectionTitleCopy}>
                      <Text style={styles.sectionTitle}>
                        {committee.name || titleCase(committee.type)}
                      </Text>
                      <Text style={styles.sectionSub}>
                        {titleCase(committee.type)} · {members.length} member
                        {members.length === 1 ? '' : 's'}
                      </Text>
                    </View>
                  </View>
                  {canManage ? (
                    <View style={styles.headerActions}>
                      <Button
                        label="Edit"
                        size="sm"
                        variant="secondary"
                        icon="create-outline"
                        onPress={() => setCommitteeModal({ open: true, committee })}
                      />
                      <Button
                        label="Delete"
                        size="sm"
                        variant="danger"
                        icon="trash-outline"
                        onPress={() => void deleteCommittee()}
                      />
                    </View>
                  ) : null}
                </View>
                {committee.description ? (
                  <Text style={styles.description}>{committee.description}</Text>
                ) : null}

                {members.length === 0 ? (
                  <Text style={styles.muted}>No members yet.</Text>
                ) : (
                  <View style={styles.memberList}>
                    {members.map((member: any) => (
                      <View key={member.id} style={styles.memberRow}>
                        <View style={styles.memberDot} />
                        <View style={styles.memberCopy}>
                          <Text style={styles.memberName} numberOfLines={1}>
                            {member.user?.fullName ?? 'Member'}
                          </Text>
                          {member.user?.email ? (
                            <Text style={styles.memberEmail} numberOfLines={1}>
                              {member.user.email}
                            </Text>
                          ) : null}
                        </View>
                        <Badge
                          label={titleCase(member.roleInCommittee)}
                          tone={member.roleInCommittee === 'LEAD' ? 'brand' : 'quiet'}
                          dot={false}
                        />
                        {canManage ? (
                          <Pressable onPress={() => void removeMember(member)} hitSlop={8}>
                            <Ionicons name="close-circle-outline" size={19} color={colors.badInk} />
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>
                )}

                {canManage ? (
                  <Button
                    label="Add member"
                    variant="secondary"
                    icon="person-add-outline"
                    fullWidth
                    onPress={() => setMemberModal(true)}
                  />
                ) : null}
              </Card>

              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="list-outline" size={18} color={colors.brandStrong} />
                  <Text style={styles.sectionTitle}>Tasks</Text>
                </View>
                {canManageTasks ? (
                  <Button
                    label="Add task"
                    size="sm"
                    icon="add-outline"
                    onPress={() => setTaskModal({ open: true, task: null })}
                  />
                ) : null}
              </View>

              {tasksQuery.isLoading ? (
                <SkeletonList rows={3} />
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
                    message="Tasks created for this committee appear here."
                  />
                </Card>
              ) : (
                <View style={styles.taskList}>
                  {tasks.map((task: any) => {
                    const canUpdate =
                      canManageTasks || task.assigneeId === me?.id;
                    const busy = updatingTaskId === task.id;
                    return (
                      <Card key={task.id} style={styles.taskCard}>
                        <View style={styles.taskHeader}>
                          <Text style={styles.taskTitle} numberOfLines={2}>
                            {task.title}
                          </Text>
                          <Badge
                            label={titleCase(task.status)}
                            tone={statusTone(task.status)}
                          />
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
                        {task.notes ? (
                          <Text style={styles.taskNotes}>Notes: {task.notes}</Text>
                        ) : null}
                        {canUpdate ? (
                          <View style={styles.statusRow}>
                            {TASK_STATUSES.map((status) => {
                              const selected = task.status === status;
                              return (
                                <Pressable
                                  key={status}
                                  onPress={() => void changeTaskStatus(task, status)}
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
                        {canManageTasks ? (
                          <View style={styles.taskActions}>
                            <Button
                              label="Edit"
                              size="sm"
                              variant="secondary"
                              icon="create-outline"
                              style={styles.actionButton}
                              onPress={() => setTaskModal({ open: true, task })}
                            />
                            <Button
                              label="Delete"
                              size="sm"
                              variant="danger"
                              icon="trash-outline"
                              style={styles.actionButton}
                              onPress={() => void deleteTask(task)}
                            />
                          </View>
                        ) : null}
                      </Card>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </>
      )}

      {committeeModal.open ? (
        <CommitteeModal
          eventId={String(eventId)}
          committee={committeeModal.committee}
          onClose={() => setCommitteeModal({ open: false, committee: null })}
          onSaved={(created?: any) => {
            setCommitteeModal({ open: false, committee: null });
            if (created?.id) setSelectedId(created.id);
            invalidate();
          }}
        />
      ) : null}

      {memberModal && committee ? (
        <MemberModal
          committeeId={committee.id}
          users={assignableUsers}
          existingMembers={members}
          onClose={() => setMemberModal(false)}
          onSaved={() => {
            setMemberModal(false);
            invalidate();
          }}
        />
      ) : null}

      {taskModal.open && committee ? (
        <TaskModal
          key={taskModal.task?.id ?? 'new-task'}
          committeeId={committee.id}
          task={taskModal.task}
          members={members}
          onClose={() => setTaskModal({ open: false, task: null })}
          onSaved={() => {
            setTaskModal({ open: false, task: null });
            invalidate();
          }}
        />
      ) : null}
    </Screen>
  );
}

function CommitteeModal({
  eventId,
  committee,
  onClose,
  onSaved,
}: {
  eventId: string;
  committee: any | null;
  onClose: () => void;
  onSaved: (created?: any) => void;
}) {
  const toast = useToast();
  const editing = Boolean(committee?.id);
  const [type, setType] = useState(committee?.type ?? 'ORGANIZING');
  const [name, setName] = useState(committee?.name ?? '');
  const [description, setDescription] = useState(committee?.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    if (trimmedName && trimmedName.length < 2) {
      setError('Name must be at least 2 characters or left blank.');
      return;
    }
    if (editing && !trimmedName && !trimmedDescription) {
      setError('Enter a name or description to update.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (editing) {
        const body: Record<string, unknown> = {};
        if (trimmedName) body.name = trimmedName;
        if (trimmedDescription) body.description = trimmedDescription;
        await committeesApi.updateCommittee(committee.id, body);
        toast.ok('Committee updated.');
        onSaved();
      } else {
        const created = await committeesApi.createCommittee(eventId, {
          type,
          ...(trimmedName ? { name: trimmedName } : {}),
          ...(trimmedDescription ? { description: trimmedDescription } : {}),
        });
        toast.ok('Committee created.');
        onSaved(created);
      }
    } catch (err) {
      setError(describeError(err, 'Could not save the committee.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="layers-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>{editing ? 'Edit committee' : 'New committee'}</Text>
          <Text style={styles.modalSub}>Committee membership grants event-scoped rights only.</Text>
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
        {editing ? null : (
          <ChipSelect label="Committee type *" value={type} onChange={setType} options={TYPE_OPTIONS} />
        )}
        <TextField
          label="Name (optional)"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Logistics Team"
        />
        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="What is this committee responsible for?"
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label={editing ? 'Save committee' : 'Create committee'}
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

function MemberModal({
  committeeId,
  users,
  existingMembers,
  onClose,
  onSaved,
}: {
  committeeId: string;
  users: any[];
  existingMembers: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [roleInCommittee, setRoleInCommittee] = useState<'LEAD' | 'MEMBER'>('MEMBER');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const memberIds = new Set(
    existingMembers.map((member: any) => member.user?.id ?? member.userId).filter(Boolean),
  );
  const filtered = users.filter((user) => {
    if (memberIds.has(user.id)) return false;
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return [user.fullName, user.email, user.studentId, user.employeeId]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle));
  });

  const save = async () => {
    if (saving) return;
    if (!selectedUserId) {
      setError('Choose a person to add.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await committeesApi.addMember(committeeId, { userId: selectedUserId, roleInCommittee });
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not add the member.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="person-add-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>Add committee member</Text>
          <Text style={styles.modalSub}>Members receive committee access for this event.</Text>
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
          label="Search people"
          placeholder="Name, student ID, employee ID or email"
          value={search}
          onChangeText={setSearch}
          icon="search-outline"
        />
        <ChipSelect
          label="Committee role"
          value={roleInCommittee}
          onChange={(value) => setRoleInCommittee(value as 'LEAD' | 'MEMBER')}
          options={[
            { value: 'MEMBER', label: 'Member' },
            { value: 'LEAD', label: 'Lead' },
          ]}
        />
        {filtered.length === 0 ? (
          <Text style={styles.muted}>No matching people available to add.</Text>
        ) : (
          <View style={styles.peopleList}>
            {filtered.map((user) => {
              const active = selectedUserId === user.id;
              return (
                <Pressable
                  key={user.id}
                  onPress={() => {
                    setSelectedUserId(user.id);
                    setError(null);
                  }}
                  style={[styles.personRow, active && styles.personRowActive]}
                >
                  <View style={styles.personCopy}>
                    <Text style={styles.personName} numberOfLines={1}>
                      {user.fullName}
                    </Text>
                    <Text style={styles.personSub} numberOfLines={1}>
                      {[user.studentId, user.employeeId, user.email].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {active ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.brand} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label="Add member"
          icon="person-add-outline"
          loading={saving}
          disabled={saving || !selectedUserId}
          fullWidth
          onPress={() => void save()}
        />
      </ScrollView>
    </GlassModal>
  );
}

function TaskModal({
  committeeId,
  task,
  members,
  onClose,
  onSaved,
}: {
  committeeId: string;
  task: any | null;
  members: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const editing = Boolean(task?.id);
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [status, setStatus] = useState(task?.status ?? 'TODO');
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? '');
  const [dueAt, setDueAt] = useState<Date | null>(task?.dueAt ? new Date(task.dueAt) : null);
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const memberOptions = [
    { value: '', label: 'Unassigned' },
    ...members.map((member: any) => ({
      value: member.user?.id ?? member.userId,
      label: member.user?.fullName ?? 'Member',
    })),
  ];

  const save = async () => {
    if (saving) return;
    if (title.trim().length < 2) {
      setError('Task title must be at least 2 characters.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (editing) {
        await committeesApi.updateTask(task.id, {
          title: title.trim(),
          description: description.trim() || null,
          status,
          assigneeId: assigneeId || null,
          dueAt: dueAt ? dueAt.toISOString() : null,
          notes: notes.trim() || null,
        });
        toast.ok('Task updated.');
      } else {
        await committeesApi.createTask(committeeId, {
          title: title.trim(),
          status,
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(assigneeId ? { assigneeId } : {}),
          ...(dueAt ? { dueAt: dueAt.toISOString() } : {}),
        });
        toast.ok('Task created.');
      }
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not save the task.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="checkbox-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>{editing ? 'Edit task' : 'Add task'}</Text>
          <Text style={styles.modalSub}>Assignees must be members of this committee.</Text>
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
        <TextField label="Title *" value={title} onChangeText={setTitle} />
        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
        />
        <ChipSelect label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        <ChipSelect
          label="Assignee"
          value={assigneeId}
          onChange={setAssigneeId}
          options={memberOptions}
        />
        <DateTimeField label="Due date (optional)" value={dueAt} onChange={setDueAt} />
        {editing ? (
          <TextField label="Notes" value={notes} onChangeText={setNotes} multiline />
        ) : null}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label={editing ? 'Save task' : 'Create task'}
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

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  committeeList: { gap: 0, overflow: 'hidden' },
  committeeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  committeeRowActive: { backgroundColor: colors.brandWash },
  committeeIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  committeeCopy: { flex: 1, minWidth: 0, gap: 2 },
  committeeName: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  committeeSub: { fontSize: 11, color: colors.ink3 },
  section: { gap: spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 },
  sectionTitleCopy: { flex: 1, minWidth: 0, gap: 1 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  sectionSub: { fontSize: 11.5, color: colors.ink3 },
  headerActions: { flexDirection: 'row', gap: spacing.xs },
  description: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink2 },
  muted: { fontSize: 12, lineHeight: 18, color: colors.ink3 },
  memberList: { gap: spacing.xs },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  memberDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.brand },
  memberCopy: { flex: 1, minWidth: 0, gap: 1 },
  memberName: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  memberEmail: { fontSize: 10.5, color: colors.ink3 },
  taskList: { gap: spacing.md },
  taskCard: { gap: spacing.sm },
  taskHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  taskTitle: { flex: 1, fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  taskDescription: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink2 },
  taskMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  taskMeta: { flex: 1, fontSize: 11.5, color: colors.ink3 },
  taskNotes: { fontSize: 11.5, lineHeight: 17, color: colors.ink2 },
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
  taskActions: { flexDirection: 'row', gap: spacing.sm },
  actionButton: { flex: 1 },
  errorText: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  modalIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeaderText: { flex: 1, minWidth: 0, gap: 2 },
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
  peopleList: { gap: spacing.xs, maxHeight: 230 },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  personRowActive: { borderColor: colors.brand, backgroundColor: colors.brandWash },
  personCopy: { flex: 1, minWidth: 0, gap: 1 },
  personName: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  personSub: { fontSize: 10.5, color: colors.ink3 },
});
