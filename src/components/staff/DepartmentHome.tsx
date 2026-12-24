import { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, notificationsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { MediaImage } from '@/components/ui/MediaImage';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { PressableScale } from '@/components/ui/PressableScale';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList, SkeletonStatGrid } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { NotificationPanel } from '@/components/notifications/NotificationPanel';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';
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

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<EventSummary | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const eventsQuery = useQuery({
    queryKey: ['events', 'managed', 'department', mode],
    queryFn: () => eventsApi.managedEvents({ limit: 100, sort: '-createdAt' }),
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
  const unread = unreadQuery.data?.meta?.unread ?? 0;

  const draftCount = myEvents.filter((event) => event.status === 'DRAFT').length;
  const inReviewCount = myEvents.filter((event) =>
    event.status.startsWith('PENDING_'),
  ).length;
  const liveCount = allEvents.filter((event) => event.status === 'PUBLISHED').length;
  const displayedEvents = isHod ? departmentEvents : myEvents;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['event'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const submitEvent = async (event: EventSummary) => {
    if (processingId) return;
    const confirmed = await confirm({
      title: 'Submit event',
      message: `Submit "${event.title}"?`,
      confirmLabel: 'Submit event',
      cancelLabel: 'Not yet',
      icon: 'paper-plane-outline',
    });
    if (!confirmed) return;
    setProcessingId(event.id);
    try {
      await eventsApi.submitEvent(event.id);
      toast.ok('Event submitted.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not submit the event.'));
    } finally {
      setProcessingId(null);
    }
  };

  const approveHodEvent = async (event: EventSummary) => {
    if (processingId) return;
    const confirmed = await confirm({
      title: 'Approve at HOD stage',
      message: `Approve "${event.title}" and send it to the Super Admin for final approval?`,
      confirmLabel: 'Approve',
      cancelLabel: 'Cancel',
      icon: 'checkmark-circle-outline',
    });
    if (!confirmed) return;
    setProcessingId(event.id);
    try {
      await eventsApi.hodApprove(event.id);
      toast.ok('HOD approval recorded.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not approve the event.'));
    } finally {
      setProcessingId(null);
    }
  };

  const rejectHodEvent = async (reason: string) => {
    if (!rejectTarget || rejecting) return;
    setRejecting(true);
    try {
      await eventsApi.hodReject(rejectTarget.id, reason);
      toast.ok('Event rejected at the HOD stage.');
      setRejectTarget(null);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not reject the event.'));
    } finally {
      setRejecting(false);
    }
  };

  const refresh = () => {
    void eventsQuery.refetch();
    void unreadQuery.refetch();
  };

  const tools = [
    {
      key: 'browse-events',
      label: 'Browse & register',
      hint: 'Find published events open to faculty',
      icon: 'calendar-outline' as const,
      route: '/events',
      visible: can('registration:create_self'),
    },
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

  const refreshing = eventsQuery.isRefetching || unreadQuery.isRefetching;

  return (
    <Screen
      withTabBar
      header={
        <View style={styles.pageHeader}>
          <View style={styles.headerText}>
            <Text style={styles.pageTitle}>Events</Text>
          </View>
          <View style={styles.headerActions}>
            <PressableScale
              pressedScale={0.92}
              onPress={() => setNotificationsOpen(true)}
              style={styles.glassButton}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
            >
              <Ionicons name="notifications-outline" size={20} color="#FFFFFF" />
              {unread > 0 ? <View style={styles.unreadDot} /> : null}
            </PressableScale>
            <PressableScale
              pressedScale={0.92}
              onPress={() => router.push('/profile')}
              style={styles.avatar}
              accessibilityRole="button"
              accessibilityLabel="Profile"
            >
              <UserAvatar fullName={me?.fullName} mediaId={me?.avatarMediaId} />
            </PressableScale>
          </View>
        </View>
      }
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <View>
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
                  : 'Draft a seminar, workshop or department event, then manage it from start to finish.'}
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
      </View>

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
            <StatTile
              icon="calendar-outline"
              label="My events"
              value={myEvents.length}
              hint="Created by you"
              onPress={() => router.push('/manage/events' as never)}
            />
            <StatTile
              icon={isHod ? 'business-outline' : 'document-text-outline'}
              label={isHod ? 'Dept events' : 'Drafts'}
              value={isHod ? allEvents.length : draftCount}
              hint={isHod ? 'Across your department' : draftCount ? 'Needs attention' : 'No drafts'}
              onPress={() => router.push('/manage/events' as never)}
            />
            <StatTile
              icon="hourglass-outline"
              label="In progress"
              value={inReviewCount}
              hint={inReviewCount ? 'Pending steps' : 'None pending'}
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
                'Create your first department event to get started.'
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
              const canAssign =
                editable && can('event:assign_staff');
              const canHodAction =
                isHod &&
                event.status === 'PENDING_HOD_APPROVAL' &&
                event.createdById !== me?.id &&
                can('event:hod_approve') &&
                can('event:hod_reject');
              const busy = processingId === event.id;
              return (
                <Card key={event.id} style={styles.eventCard}>
                  <View style={styles.cardTop}>
                    <View style={styles.cardIcon}>
                      <MediaImage
                        mediaId={event.coverMediaId}
                        fallback={
                          <Ionicons
                            name="calendar-outline"
                            size={19}
                            color={colors.brandStrong}
                          />
                        }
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
                    {canHodAction ? (
                      <>
                        <Button
                          label="Approve"
                          size="sm"
                          icon="checkmark-circle-outline"
                          loading={busy}
                          disabled={busy}
                          onPress={() => void approveHodEvent(event)}
                          style={styles.eventActionButton}
                        />
                        <Button
                          label="Reject"
                          size="sm"
                          variant="danger"
                          icon="close-circle-outline"
                          disabled={busy}
                          onPress={() => setRejectTarget(event)}
                          style={styles.eventActionButton}
                        />
                      </>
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

      <NotificationPanel visible={notificationsOpen} onClose={() => setNotificationsOpen(false)} />

      <ReasonModal
        visible={Boolean(rejectTarget)}
        title="Reject event (HOD stage)"
        description={
          rejectTarget
            ? `Reject "${rejectTarget.title}" and return it to the organizer for changes.`
            : undefined
        }
        placeholder="Explain why this event is being rejected…"
        confirmLabel="Reject event"
        minLength={5}
        danger
        loading={rejecting}
        onCancel={() => {
          if (!rejecting) setRejectTarget(null);
        }}
        onConfirm={(reason) => void rejectHodEvent(reason)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: 'rgba(255,255,255,0.74)',
  },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 25,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  pageSub: { fontSize: 12, lineHeight: 17, color: 'rgba(255,255,255,0.78)' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  glassButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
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
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    overflow: 'hidden',
  },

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
    overflow: 'hidden',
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
