import { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { eventsApi, notificationsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { PressableScale } from '@/components/ui/PressableScale';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList, SkeletonStatGrid } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { formatDateTime, initials, statusTone, titleCase } from '@/lib/format';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import type { EventSummary } from '@/types/api';

const EDITABLE_STATUSES = [
  'DRAFT',
  'REJECTED',
  'PENDING_HOD_APPROVAL',
  'PENDING_SUPER_ADMIN_APPROVAL',
  'APPROVED',
  'PUBLISHED',
];

type DepartmentMode = 'hod' | 'faculty';

function workflowHint(status: string, mode: DepartmentMode): string {
  switch (status) {
    case 'DRAFT':
      return mode === 'hod' ? 'Draft · submit for final approval' : 'Draft · submit to HOD';
    case 'REJECTED':
      return mode === 'hod'
        ? 'Returned · edit and resubmit'
        : 'Returned · edit and resubmit to HOD';
    case 'PENDING_HOD_APPROVAL':
      return 'Waiting for HOD review';
    case 'PENDING_SUPER_ADMIN_APPROVAL':
      return 'HOD approved · awaiting Super Admin';
    case 'APPROVED':
      return mode === 'hod'
        ? 'Approved · ready to publish'
        : 'Approved · waiting for HOD to publish';
    case 'PUBLISHED':
      return 'Live · visible to participants';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    case 'ARCHIVED':
      return 'Archived';
    default:
      return titleCase(status);
  }
}

function StatTile({
  icon,
  label,
  value,
  hint,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  hint: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      pressedScale={0.975}
      onPress={onPress}
      style={styles.statTile}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}. ${hint}`}
    >
      <View style={styles.statTop}>
        <View style={styles.statIcon}>
          <Ionicons name={icon} size={17} color={colors.brandStrong} />
        </View>
        <Ionicons name="chevron-forward" size={15} color={colors.ink4} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statHint} numberOfLines={1}>
        {hint}
      </Text>
    </PressableScale>
  );
}

function ToolTile({
  icon,
  label,
  hint,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      pressedScale={0.975}
      onPress={onPress}
      style={styles.toolTile}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.toolIcon}>
        <Ionicons name={icon} size={18} color={colors.brandStrong} />
      </View>
      <View style={styles.toolCopy}>
        <Text style={styles.toolTitle} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.toolHint} numberOfLines={2}>
          {hint}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.ink4} />
    </PressableScale>
  );
}

export function DepartmentHome({ mode }: { mode: DepartmentMode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { me, can } = useAuth();
  const { isTwoPane } = useFoldableLayout();

  const isHod = mode === 'hod';
  const canReviewHod = isHod && can('event:hod_approve');

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<EventSummary | null>(null);
  const [rejecting, setRejecting] = useState(false);

  const eventsQuery = useQuery({
    queryKey: ['events', 'managed', 'department', mode],
    queryFn: () => eventsApi.managedEvents({ limit: 100, sort: '-createdAt' }),
  });
  const approvalsQuery = useQuery({
    queryKey: ['approvals', 'hod'],
    queryFn: () =>
      eventsApi.managedEvents({
        status: 'PENDING_HOD_APPROVAL',
        limit: 20,
        sort: 'startAt',
      }),
    enabled: canReviewHod,
  });
  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => notificationsApi.list({ read: 'false', limit: 1 }),
  });

  const allEvents = useMemo<EventSummary[]>(
    () => eventsQuery.data?.data ?? [],
    [eventsQuery.data],
  );
  const myEvents = useMemo(
    () =>
      allEvents
        .filter((event) => !event.createdById || event.createdById === me?.id)
        .sort((a, b) => {
          const aTime = new Date(a.createdAt ?? a.startAt).getTime();
          const bTime = new Date(b.createdAt ?? b.startAt).getTime();
          return bTime - aTime;
        }),
    [allEvents, me?.id],
  );
  const departmentEvents = useMemo(
    () =>
      [...allEvents].sort((a, b) => {
        const aTime = new Date(a.createdAt ?? a.startAt).getTime();
        const bTime = new Date(b.createdAt ?? b.startAt).getTime();
        return bTime - aTime;
      }),
    [allEvents],
  );
  const approvals = useMemo<EventSummary[]>(
    () => approvalsQuery.data?.data ?? [],
    [approvalsQuery.data],
  );
  const unread = unreadQuery.data?.meta?.unread ?? 0;

  const draftCount = myEvents.filter((event) => event.status === 'DRAFT').length;
  const inReviewCount = myEvents.filter((event) =>
    event.status.startsWith('PENDING_'),
  ).length;
  const liveCount = allEvents.filter((event) => event.status === 'PUBLISHED').length;
  const displayedEvents = isHod ? departmentEvents : myEvents;

  const firstName = me?.fullName?.split(' ')[0] ?? (isHod ? 'HOD' : 'Faculty');
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const departmentLabel = me?.department
    ? `${me.department.code} · ${me.department.name}`
    : 'Your department';

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['approvals'] });
    void queryClient.invalidateQueries({ queryKey: ['event'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const submitEvent = async (event: EventSummary) => {
    if (processingId) return;
    const confirmed = await confirm({
      title: isHod ? 'Submit for final approval' : 'Submit to HOD',
      message: isHod
        ? `Send "${event.title}" to Super Admin for final approval? HOD-created events skip the HOD review stage.`
        : `Send "${event.title}" to your HOD for review?`,
      confirmLabel: 'Submit event',
      cancelLabel: 'Not yet',
      icon: 'paper-plane-outline',
    });
    if (!confirmed) return;
    setProcessingId(event.id);
    try {
      await eventsApi.submitEvent(event.id);
      toast.ok(
        isHod ? 'Submitted to Super Admin for approval.' : 'Submitted to HOD for review.',
      );
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not submit the event.'));
    } finally {
      setProcessingId(null);
    }
  };

  const publishEvent = async (event: EventSummary) => {
    if (processingId) return;
    const confirmed = await confirm({
      title: 'Publish event',
      message: `Publish "${event.title}"? It will become visible to participants and open for registration.`,
      confirmLabel: 'Publish event',
      cancelLabel: 'Keep unpublished',
      icon: 'rocket-outline',
    });
    if (!confirmed) return;
    setProcessingId(event.id);
    try {
      await eventsApi.publish(event.id);
      toast.ok(`"${event.title}" is now live.`);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not publish the event.'));
    } finally {
      setProcessingId(null);
    }
  };

  const approveHod = async (event: EventSummary) => {
    if (processingId) return;
    setProcessingId(event.id);
    try {
      await eventsApi.hodApprove(event.id);
      toast.ok(`"${event.title}" approved and sent to Super Admin.`);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not approve the event.'));
      void approvalsQuery.refetch();
    } finally {
      setProcessingId(null);
    }
  };

  const confirmReject = async (reason: string) => {
    if (!rejectTarget) return;
    setRejecting(true);
    try {
      await eventsApi.hodReject(rejectTarget.id, reason);
      toast.ok(`"${rejectTarget.title}" sent back to the organizer.`);
      setRejectTarget(null);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not reject the event.'));
      void approvalsQuery.refetch();
    } finally {
      setRejecting(false);
    }
  };

  const refresh = () => {
    void eventsQuery.refetch();
    if (approvalsQuery.isEnabled) void approvalsQuery.refetch();
    void unreadQuery.refetch();
  };

  const tools = [
    {
      key: 'events',
      label: 'All events',
      hint: isHod ? 'Department event list' : 'Your department events',
      icon: 'calendar-outline' as const,
      route: '/manage/events',
      visible:
        can('event:create') ||
        can('event:update') ||
        can('event:read_dept') ||
        can('event:read_assigned'),
    },
    {
      key: 'approvals',
      label: 'HOD approvals',
      hint: 'Review faculty submissions',
      icon: 'checkmark-done-outline' as const,
      route: '/manage/approvals',
      visible: can('event:hod_approve'),
    },
    {
      key: 'registrations',
      label: 'Registrations',
      hint: 'Approve and manage attendees',
      icon: 'people-outline' as const,
      route: '/manage/registrations',
      visible:
        can('registration:read_dept') ||
        can('registration:read_assigned') ||
        can('registration:approve'),
    },
    {
      key: 'payments',
      label: 'Payments',
      hint: 'Payment settings and review',
      icon: 'card-outline' as const,
      route: '/manage/payments',
      visible:
        can('payment:read_assigned') ||
        can('payment:configure') ||
        can('payment:verify'),
    },
    {
      key: 'scanner',
      label: 'Scanner',
      hint: 'Check in attendees with QR',
      icon: 'scan-outline' as const,
      route: '/manage/checkin',
      visible: can('attendance:checkin') || can('attendance:manual_checkin'),
    },
    {
      key: 'reports',
      label: 'Reports',
      hint: 'Event performance and exports',
      icon: 'bar-chart-outline' as const,
      route: '/manage/reports',
      visible:
        can('report:read_assigned') ||
        can('report:read_dept') ||
        can('report:read_any'),
    },
    {
      key: 'certificates',
      label: 'Certificates',
      hint: 'Issue and manage certificates',
      icon: 'ribbon-outline' as const,
      route: '/manage/certificates',
      visible:
        can('certificate:issue') ||
        can('certificate:revoke') ||
        can('event:update'),
    },
    {
      key: 'committees',
      label: 'Committees',
      hint: 'Committee assignments and tasks',
      icon: 'people-circle-outline' as const,
      route: '/committees',
      visible:
        can('committee:read_assigned') ||
        can('committee:manage') ||
        can('committee:update_own_task'),
    },
    {
      key: 'venues',
      label: 'Venues',
      hint: 'Room catalogue and allocations',
      icon: 'business-outline' as const,
      route: '/manage/venues?tab=venues',
      visible:
        can('venue:manage') ||
        can('venue:approve') ||
        can('venue:request') ||
        can('venue:read_allocations'),
    },
    {
      key: 'request-venue',
      label: 'Request venue',
      hint: 'Book a room for an event',
      icon: 'location-outline' as const,
      route: '/manage/venues/request',
      visible: can('venue:request'),
    },
    {
      key: 'admin',
      label: 'Department admin',
      hint: 'Department users and settings',
      icon: 'settings-outline' as const,
      route: '/manage/admin',
      visible:
        can('user:read_dept') ||
        can('user:read_any') ||
        can('category:update') ||
        can('category:create'),
    },
  ].filter((tool) => tool.visible);

  const refreshing =
    eventsQuery.isRefetching ||
    approvalsQuery.isRefetching ||
    unreadQuery.isRefetching;

  const flowSteps = isHod
    ? ['Create', 'HOD review', 'Super Admin', 'Publish']
    : ['Draft', 'Submit', 'HOD review', 'Super Admin', 'HOD publishes'];

  return (
    <Screen withTabBar refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.pageHeader}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>{isHod ? 'HOD WORKSPACE' : 'FACULTY WORKSPACE'}</Text>
          <Text style={styles.pageTitle}>
            {isHod ? 'Department events' : 'Event management'}
          </Text>
          <Text style={styles.pageSub}>
            {greeting}, {firstName} · {departmentLabel}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <PressableScale
            pressedScale={0.92}
            onPress={() => router.push('/alerts')}
            style={styles.glassButton}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={20} color={colors.ink} />
            {unread > 0 ? <View style={styles.unreadDot} /> : null}
          </PressableScale>
          <PressableScale
            pressedScale={0.92}
            onPress={() => router.push('/profile')}
            style={styles.avatar}
            accessibilityRole="button"
            accessibilityLabel="Profile"
          >
            <Text style={styles.avatarText}>{initials(me?.fullName)}</Text>
          </PressableScale>
        </View>
      </View>

      <Animated.View entering={FadeInDown.duration(320)}>
        <LinearGradient
          colors={['#0D5C31', '#083F20', '#052A16']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View pointerEvents="none" style={styles.heroOrb} />
          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <Ionicons name="add-circle-outline" size={22} color="#FFFFFF" />
            </View>
            <View style={styles.heroCopy}>
              <Text style={styles.heroEyebrow}>START SOMETHING</Text>
              <Text style={styles.heroTitle}>Create a department event</Text>
              <Text style={styles.heroText}>
                {isHod
                  ? 'Arrange seminars, workshops and department events. Choose University-wide audience so students from every department can participate.'
                  : 'Draft a seminar, workshop or department event, then submit it to your HOD for review before Super Admin approval.'}
              </Text>
            </View>
          </View>
          <View style={styles.heroActions}>
            <Button
              label="Create event"
              icon="add-outline"
              onPress={() => router.push('/manage/events/new' as never)}
              style={styles.heroButton}
            />
            <Button
              label={isHod ? 'All events' : 'My events'}
              variant="secondary"
              icon="folder-open-outline"
              onPress={() => router.push('/manage/events' as never)}
              style={styles.heroButton}
            />
          </View>
        </LinearGradient>
      </Animated.View>

      <Card tone="surface2" style={styles.flowCard}>
        <View style={styles.flowHeader}>
          <Ionicons name="git-network-outline" size={17} color={colors.brandStrong} />
          <Text style={styles.flowTitle}>APPROVAL FLOW</Text>
        </View>
        <View style={styles.flowSteps}>
          {flowSteps.map((step, index) => (
            <View key={step} style={styles.flowStepWrap}>
              <View style={styles.flowStep}>
                <View style={styles.flowDot}>
                  <Text style={styles.flowDotText}>{index + 1}</Text>
                </View>
                <Text style={styles.flowStepText}>{step}</Text>
              </View>
              {index < flowSteps.length - 1 ? (
                <Ionicons
                  name="chevron-forward"
                  size={12}
                  color={colors.ink4}
                  style={styles.flowArrow}
                />
              ) : null}
            </View>
          ))}
        </View>
      </Card>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>AT A GLANCE</Text>
            <Text style={styles.sectionTitle}>
              {isHod ? 'Department overview' : 'Your overview'}
            </Text>
          </View>
        </View>
        {eventsQuery.isLoading ? (
          <SkeletonStatGrid count={4} />
        ) : (
          <View style={styles.statGrid}>
            {isHod ? (
              <StatTile
                icon="shield-checkmark-outline"
                label="Pending review"
                value={approvals.length}
                hint={approvals.length ? 'Waiting for you' : 'All caught up'}
                onPress={() => router.push('/manage/approvals' as never)}
              />
            ) : (
              <StatTile
                icon="calendar-outline"
                label="My events"
                value={myEvents.length}
                hint="Created by you"
                onPress={() => router.push('/manage/events' as never)}
              />
            )}
            <StatTile
              icon={isHod ? 'business-outline' : 'document-text-outline'}
              label={isHod ? 'Dept events' : 'Drafts'}
              value={isHod ? allEvents.length : draftCount}
              hint={isHod ? 'Across your department' : draftCount ? 'Needs attention' : 'No drafts'}
              onPress={() => router.push('/manage/events' as never)}
            />
            <StatTile
              icon="hourglass-outline"
              label="In review"
              value={inReviewCount}
              hint={inReviewCount ? 'Waiting approval' : 'None pending'}
              onPress={() => router.push('/manage/events' as never)}
            />
            <StatTile
              icon="radio-button-on-outline"
              label="Live"
              value={liveCount}
              hint={liveCount ? 'Published events' : 'Nothing live yet'}
              onPress={() => router.push('/manage/events' as never)}
            />
          </View>
        )}
      </View>

      {isHod ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionEyebrow}>FACULTY SUBMISSIONS</Text>
              <Text style={styles.sectionTitle}>Pending HOD review</Text>
            </View>
            {approvals.length > 0 ? (
              <Button
                label="View all"
                variant="ghost"
                size="sm"
                onPress={() => router.push('/manage/approvals' as never)}
              />
            ) : null}
          </View>

          {!canReviewHod ? null : approvalsQuery.isLoading ? (
            <SkeletonList rows={2} avatar lines={3} />
          ) : approvalsQuery.isError ? (
            <Card>
              <ErrorState
                message="Could not load pending HOD reviews."
                onRetry={() => void approvalsQuery.refetch()}
              />
            </Card>
          ) : approvals.length === 0 ? (
            <Card style={styles.allClear}>
              <Ionicons
                name="checkmark-circle-outline"
                size={20}
                color={colors.brandStrong}
              />
              <Text style={styles.allClearText}>
                No faculty submissions are waiting for your review.
              </Text>
            </Card>
          ) : (
            <View style={styles.list}>
              {approvals.slice(0, 4).map((event) => {
                const busy = processingId === event.id;
                return (
                  <Card key={event.id} style={styles.approvalCard}>
                    <View style={styles.cardTop}>
                      <View style={styles.cardIcon}>
                        <Ionicons
                          name="document-text-outline"
                          size={19}
                          color={colors.brandStrong}
                        />
                      </View>
                      <View style={styles.cardIdentity}>
                        <Text style={styles.cardTitle} numberOfLines={2}>
                          {event.title}
                        </Text>
                        <Text style={styles.cardSub} numberOfLines={1}>
                          {formatDateTime(event.startAt)}
                          {event.audience === 'UNIVERSITY'
                            ? ' · Open to all departments'
                            : event.audience === 'DEPARTMENT'
                              ? ' · Department only'
                              : ' · Department + guests'}
                        </Text>
                      </View>
                      <Badge
                        label={titleCase(event.status)}
                        tone={statusTone(event.status)}
                      />
                    </View>
                    {event.description ? (
                      <Text style={styles.cardDescription} numberOfLines={2}>
                        {event.description}
                      </Text>
                    ) : null}
                    <View style={styles.approvalActions}>
                      <Button
                        label="Reject"
                        variant="danger"
                        size="sm"
                        icon="close-circle-outline"
                        onPress={() => setRejectTarget(event)}
                        disabled={busy}
                        style={styles.approvalButton}
                      />
                      <Button
                        label="Approve & send"
                        size="sm"
                        icon="checkmark-circle-outline"
                        onPress={() => void approveHod(event)}
                        loading={busy}
                        disabled={busy}
                        style={styles.approvalButton}
                      />
                    </View>
                    <Button
                      label="Open event"
                      variant="ghost"
                      size="sm"
                      icon="arrow-forward-circle-outline"
                      onPress={() => router.push(`/manage/event/${event.id}` as never)}
                      fullWidth
                    />
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>
              {isHod ? 'YOUR DEPARTMENT' : 'YOUR EVENTS'}
            </Text>
            <Text style={styles.sectionTitle}>
              {isHod ? 'Department events' : 'Manage your events'}
            </Text>
          </View>
          {displayedEvents.length > 0 ? (
            <Button
              label="View all"
              variant="ghost"
              size="sm"
              onPress={() => router.push('/manage/events' as never)}
            />
          ) : null}
        </View>

        {eventsQuery.isLoading ? (
          <SkeletonList rows={2} avatar lines={3} />
        ) : eventsQuery.isError ? (
          <Card>
            <ErrorState
              message="Could not load events."
              onRetry={() => void eventsQuery.refetch()}
            />
          </Card>
        ) : displayedEvents.length === 0 ? (
          <Card>
            <EmptyState
              icon="calendar-outline"
              title={isHod ? 'No department events yet' : 'No events yet'}
              message={
                isHod
                  ? 'Create a department event or review faculty submissions as they arrive.'
                  : 'Create your first department event and submit it to your HOD for review.'
              }
              actionLabel="Create event"
              onAction={() => router.push('/manage/events/new' as never)}
            />
          </Card>
        ) : (
          <View style={styles.list}>
            {displayedEvents.slice(0, 6).map((event) => {
              const editable = EDITABLE_STATUSES.includes(event.status);
              const isMine = !event.createdById || event.createdById === me?.id;
              const canSubmit =
                isMine &&
                ['DRAFT', 'REJECTED'].includes(event.status) &&
                can('event:submit');
              const canPublish = event.status === 'APPROVED' && can('event:publish');
              const canAssign =
                editable && can('event:assign_staff');
              const busy = processingId === event.id;
              return (
                <Card key={event.id} style={styles.eventCard}>
                  <View style={styles.cardTop}>
                    <View style={styles.cardIcon}>
                      <Ionicons
                        name="calendar-outline"
                        size={19}
                        color={colors.brandStrong}
                      />
                    </View>
                    <View style={styles.cardIdentity}>
                      <Text style={styles.cardTitle} numberOfLines={2}>
                        {event.title}
                      </Text>
                      <Text style={styles.cardSub} numberOfLines={1}>
                        {formatDateTime(event.startAt)}
                        {event.venueRef?.name || event.venue
                          ? ` · ${event.venueRef?.name ?? event.venue}`
                          : ''}
                      </Text>
                    </View>
                    <Badge
                      label={titleCase(event.status)}
                      tone={statusTone(event.status)}
                    />
                  </View>

                  <View style={styles.eventBadges}>
                    {event.category?.name ? (
                      <Badge label={event.category.name} tone="quiet" dot={false} />
                    ) : null}
                    {event.audience === 'UNIVERSITY' ? (
                      <Badge label="Open to all departments" tone="brand" dot={false} />
                    ) : event.audience === 'DEPARTMENT' ? (
                      <Badge label="Department only" tone="info" dot={false} />
                    ) : (
                      <Badge label="Department + guests" tone="info" dot={false} />
                    )}
                    {isHod ? (
                      <Badge
                        label={isMine ? 'Created by you' : 'Faculty event'}
                        tone="quiet"
                        dot={false}
                      />
                    ) : null}
                  </View>

                  <View style={styles.workflowRow}>
                    <Ionicons
                      name={
                        event.status === 'PUBLISHED'
                          ? 'checkmark-circle-outline'
                          : event.status === 'REJECTED'
                            ? 'alert-circle-outline'
                            : 'information-circle-outline'
                      }
                      size={15}
                      color={colors.ink3}
                    />
                    <Text style={styles.workflowText}>
                      {workflowHint(event.status, mode)}
                    </Text>
                  </View>

                  <View style={styles.eventActions}>
                    <Button
                      label="Manage"
                      variant="secondary"
                      size="sm"
                      icon="settings-outline"
                      onPress={() => router.push(`/manage/event/${event.id}` as never)}
                      style={styles.eventActionButton}
                    />
                    {canAssign ? (
                      <Button
                        label="Assign roles"
                        variant="secondary"
                        size="sm"
                        icon="people-outline"
                        onPress={() =>
                          router.push(`/manage/event/${event.id}/assignments` as never)
                        }
                        style={styles.eventActionButton}
                      />
                    ) : null}
                    {canSubmit ? (
                      <Button
                        label={event.status === 'REJECTED' ? 'Resubmit' : 'Submit'}
                        size="sm"
                        icon="paper-plane-outline"
                        loading={busy}
                        disabled={busy}
                        onPress={() => void submitEvent(event)}
                        style={styles.eventActionButton}
                      />
                    ) : null}
                    {canPublish ? (
                      <Button
                        label="Publish"
                        size="sm"
                        icon="rocket-outline"
                        loading={busy}
                        disabled={busy}
                        onPress={() => void publishEvent(event)}
                        style={styles.eventActionButton}
                      />
                    ) : null}
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </View>

      {tools.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionEyebrow}>MANAGEMENT TOOLS</Text>
              <Text style={styles.sectionTitle}>Everything you manage</Text>
            </View>
          </View>
          <View style={[styles.toolGrid, isTwoPane && styles.toolGridWide]}>
            {tools.map((tool) => (
              <ToolTile
                key={tool.key}
                icon={tool.icon}
                label={tool.label}
                hint={tool.hint}
                onPress={() => router.push(tool.route as never)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <ReasonModal
        visible={Boolean(rejectTarget)}
        title="Send back to organizer"
        description={
          rejectTarget
            ? `Return "${rejectTarget.title}" to the organizer with a reason.`
            : undefined
        }
        placeholder="Explain what needs to be fixed before resubmission…"
        confirmLabel="Reject submission"
        minLength={5}
        danger
        loading={rejecting}
        onCancel={() => {
          if (!rejecting) setRejectTarget(null);
        }}
        onConfirm={(reason) => void confirmReject(reason)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: colors.brandStrong,
  },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 25,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.ink,
  },
  pageSub: { fontSize: 12, lineHeight: 17, color: colors.ink3 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: 4 },
  glassButton: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
    position: 'relative',
  },
  unreadDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(8,63,32,0.9)',
    borderWidth: 1,
    borderColor: glass.border,
  },
  avatarText: { fontFamily: fonts.bold, fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },

  hero: {
    borderRadius: radii.xxl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: spacing.lg,
    gap: spacing.md,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#052A16',
        shadowOpacity: 0.24,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
      },
      default: {},
    }),
  },
  heroOrb: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 999,
    right: -70,
    top: -90,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  heroCopy: { flex: 1, minWidth: 0, gap: 3 },
  heroEyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: 'rgba(255,255,255,0.68)',
  },
  heroTitle: {
    fontFamily: fonts.bold,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  heroText: { fontSize: 11.5, lineHeight: 17, color: 'rgba(255,255,255,0.76)' },
  heroActions: { flexDirection: 'row', gap: spacing.sm },
  heroButton: { flex: 1 },

  flowCard: { gap: spacing.sm },
  flowHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flowTitle: {
    fontFamily: fonts.bold,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: colors.brandStrong,
  },
  flowSteps: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  flowStepWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  flowStep: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  flowDot: {
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  flowDotText: { fontSize: 8.5, fontWeight: '800', color: colors.brandStrong },
  flowStepText: { fontSize: 10.5, fontWeight: '700', color: colors.ink2 },
  flowArrow: { marginHorizontal: 1 },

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
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.35,
    color: colors.ink,
  },

  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  statTile: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
    gap: 2,
    overflow: 'hidden',
  },
  statTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: 23,
    lineHeight: 27,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  statLabel: { fontSize: 11.5, fontWeight: '800', color: colors.ink2 },
  statHint: { fontSize: 10, color: colors.ink3 },

  list: { gap: spacing.md },
  allClear: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  allClearText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.ink2 },
  approvalCard: { gap: spacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  cardIdentity: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: colors.ink,
  },
  cardSub: { fontSize: 11.5, color: colors.ink3 },
  cardDescription: { fontSize: 12, lineHeight: 17.5, color: colors.ink2 },
  approvalActions: { flexDirection: 'row', gap: spacing.sm },
  approvalButton: { flex: 1 },

  eventCard: { gap: spacing.sm },
  eventBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  workflowRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  workflowText: { flex: 1, fontSize: 11.5, lineHeight: 16, fontWeight: '600', color: colors.ink3 },
  eventActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 },
  eventActionButton: { flexGrow: 1, flexBasis: '47%' },

  toolGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  toolGridWide: { flexDirection: 'row' },
  toolTile: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
  },
  toolIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  toolCopy: { flex: 1, minWidth: 0, gap: 1 },
  toolTitle: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
  toolHint: { fontSize: 10, lineHeight: 14, color: colors.ink3 },
});
