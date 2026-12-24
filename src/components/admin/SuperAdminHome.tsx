import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, notificationsApi, venuesApi } from '@/api/endpoints';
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
import { UserAvatar } from '@/components/ui/UserAvatar';
import { NotificationPanel } from '@/components/notifications/NotificationPanel';
import { VenueFormModal, type VenueFormValue } from '@/components/venues/VenueFormModal';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';
import type { EventSummary } from '@/types/api';

function SummaryTile({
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
  onPress?: () => void;
}) {
  const content = (
    <>
      <View style={styles.statTop}>
        <View style={styles.statIcon}>
          <Ionicons name={icon} size={17} color={colors.brandStrong} />
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={15} color={colors.ink4} /> : null}
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statHint} numberOfLines={1}>
        {hint}
      </Text>
    </>
  );

  if (!onPress) {
    return <View style={styles.statTile}>{content}</View>;
  }

  return (
    <PressableScale
      pressedScale={0.975}
      onPress={onPress}
      style={styles.statTile}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}. ${hint}`}
    >
      {content}
    </PressableScale>
  );
}

export function SuperAdminHome() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { me, can, canForEvent } = useAuth();

  const canManageVenues = can('venue:manage');
  const canApproveVenues = can('venue:approve');
  const canApproveEvents = can('event:approve');

  const [venueFormVisible, setVenueFormVisible] = useState(false);
  const [editingVenue, setEditingVenue] = useState<VenueFormValue | null>(null);
  const [deletingVenueId, setDeletingVenueId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [approvalBusyId, setApprovalBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<EventSummary | null>(null);
  const [rejecting, setRejecting] = useState(false);

  const approvalsQuery = useQuery({
    queryKey: ['events', 'approvals-final', { status: 'PENDING_SUPER_ADMIN_APPROVAL' }],
    queryFn: () =>
      eventsApi.managedEvents({
        status: 'PENDING_SUPER_ADMIN_APPROVAL',
        limit: 50,
        sort: 'startAt',
      }),
    enabled: canApproveEvents,
  });
  const legacyApprovalsQuery = useQuery({
    queryKey: ['events', 'approvals-final', { status: 'SUBMITTED' }],
    queryFn: () =>
      eventsApi.managedEvents({ status: 'SUBMITTED', limit: 50, sort: 'startAt' }),
    enabled: canApproveEvents,
  });
  const venuesQuery = useQuery({
    queryKey: ['venues', 'catalogue'],
    queryFn: () => venuesApi.list({ limit: 100 }),
    enabled: can('venue:read') || canManageVenues,
  });
  const allocationsQuery = useQuery({
    queryKey: ['venue-allocations', 'pending'],
    queryFn: () => venuesApi.allocations({ status: 'PENDING', limit: 20 }),
    enabled: canApproveVenues,
  });
  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => notificationsApi.list({ read: 'false', limit: 1 }),
  });

  const venues = useMemo<VenueFormValue[]>(
    () => (venuesQuery.data?.data ?? []) as VenueFormValue[],
    [venuesQuery.data],
  );
  const pendingApprovalEvents = useMemo<EventSummary[]>(() => {
    const combined = [
      ...(approvalsQuery.data?.data ?? []),
      ...(legacyApprovalsQuery.data?.data ?? []),
    ];
    return combined.filter((event) =>
      canForEvent('event:approve', event.id, event.departmentId),
    );
  }, [approvalsQuery.data, legacyApprovalsQuery.data, canForEvent]);
  const approvalsLoading =
    canApproveEvents && (approvalsQuery.isLoading || legacyApprovalsQuery.isLoading);
  const approvalsError =
    canApproveEvents &&
    (approvalsQuery.isError || legacyApprovalsQuery.isError) &&
    pendingApprovalEvents.length === 0;
  const pendingAllocations = allocationsQuery.data?.data ?? [];
  const activeVenues = venues.filter((venue) => (venue.status ?? 'ACTIVE') === 'ACTIVE').length;
  const inactiveVenues = venues.length - activeVenues;
  const unread = unreadQuery.data?.meta?.unread ?? 0;

  const invalidateVenues = () => {
    void queryClient.invalidateQueries({ queryKey: ['venues'] });
    void queryClient.invalidateQueries({ queryKey: ['venue-allocations'] });
    void queryClient.invalidateQueries({ queryKey: ['event'] });
  };

  const invalidateApprovals = () => {
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['approvals'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['venues'] });
    void queryClient.invalidateQueries({ queryKey: ['venue-allocations'] });
  };

  const approveEvent = async (event: EventSummary) => {
    if (approvalBusyId) return;
    const confirmed = await confirm({
      title: 'Approve & publish',
      message: `Approve "${event.title}"? It will be published immediately and visible to participants. Any linked managed venue will be booked automatically.`,
      confirmLabel: 'Approve & publish',
      cancelLabel: 'Cancel',
      icon: 'shield-checkmark-outline',
    });
    if (!confirmed) return;
    setApprovalBusyId(event.id);
    try {
      await eventsApi.approve(event.id);
      toast.ok('Event approved and published.');
      invalidateApprovals();
    } catch (error) {
      toast.error(describeError(error, 'Could not approve the event.'));
      invalidateApprovals();
    } finally {
      setApprovalBusyId(null);
    }
  };

  const rejectEvent = async (reason: string) => {
    if (!rejectTarget || rejecting) return;
    setRejecting(true);
    try {
      await eventsApi.reject(rejectTarget.id, reason);
      toast.ok('Event rejected.');
      setRejectTarget(null);
      invalidateApprovals();
    } catch (error) {
      toast.error(describeError(error, 'Could not reject the event.'));
      invalidateApprovals();
    } finally {
      setRejecting(false);
    }
  };

  const openAddVenue = () => {
    setEditingVenue(null);
    setVenueFormVisible(true);
  };

  const openEditVenue = (venue: VenueFormValue) => {
    setEditingVenue(venue);
    setVenueFormVisible(true);
  };

  const deleteVenue = async (venue: VenueFormValue) => {
    if (!venue.id || deletingVenueId) return;
    const confirmed = await confirm({
      title: 'Delete venue',
      message: `Remove "${venue.name}" from the venue catalogue? It will be deactivated and hidden from new events.`,
      confirmLabel: 'Delete venue',
      cancelLabel: 'Keep venue',
      danger: true,
      icon: 'trash-outline',
    });
    if (!confirmed) return;
    setDeletingVenueId(venue.id);
    try {
      await venuesApi.remove(venue.id);
      toast.ok('Venue removed.');
      invalidateVenues();
    } catch (error) {
      toast.error(describeError(error, 'Could not remove the venue.'));
    } finally {
      setDeletingVenueId(null);
    }
  };

  const refresh = () => {
    if (approvalsQuery.isEnabled) void approvalsQuery.refetch();
    if (legacyApprovalsQuery.isEnabled) void legacyApprovalsQuery.refetch();
    if (venuesQuery.isEnabled) void venuesQuery.refetch();
    if (allocationsQuery.isEnabled) void allocationsQuery.refetch();
    void unreadQuery.refetch();
  };

  const overviewLoading = venuesQuery.isLoading || allocationsQuery.isLoading || approvalsLoading;
  const refreshing =
    approvalsQuery.isRefetching ||
    legacyApprovalsQuery.isRefetching ||
    venuesQuery.isRefetching ||
    allocationsQuery.isRefetching ||
    unreadQuery.isRefetching;

  return (
    <Screen
      withTabBar
      header={
        <View style={styles.pageHeader}>
          <View style={styles.headerText}>
            <Text style={styles.pageTitle}>Approvals</Text>
          </View>
          <View style={styles.headerActions}>
            <PressableScale
              pressedScale={0.92}
              onPress={() => setNotificationsOpen(true)}
              style={styles.glassButton}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
            >
              <Ionicons name="notifications-outline" size={19} color="#FFFFFF" />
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
      {canApproveEvents ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionTitle}>Needs your approval</Text>
              <Text style={styles.sectionSub}>
                Approving publishes immediately and books any linked venue.
              </Text>
            </View>
            {pendingApprovalEvents.length > 0 ? (
              <Badge
                label={`${pendingApprovalEvents.length} waiting`}
                tone="warn"
                dot={false}
              />
            ) : null}
          </View>
            {approvalsLoading ? (
              <SkeletonList rows={3} avatar lines={2} />
            ) : approvalsError ? (
              <Card>
                <ErrorState
                  message="Could not load event approvals."
                  onRetry={() => {
                    void approvalsQuery.refetch();
                    void legacyApprovalsQuery.refetch();
                  }}
                />
              </Card>
            ) : pendingApprovalEvents.length === 0 ? (
              <Card style={styles.allClear}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={19}
                  color={colors.brandStrong}
                />
                <Text style={styles.allClearText}>No events waiting for approval.</Text>
              </Card>
            ) : (
              <View style={styles.list}>
                {pendingApprovalEvents.map((event) => {
                  const busy = approvalBusyId === event.id;
                  const meta = [
                    event.department?.code,
                    event.category?.name,
                    formatDateTime(event.startAt),
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <Card key={event.id} style={styles.approvalCard}>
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
                            {meta}
                          </Text>
                        </View>
                        <Badge label="Pending" tone="warn" />
                      </View>
                      {event.description ? (
                        <Text style={styles.cardDescription} numberOfLines={2}>
                          {event.description}
                        </Text>
                      ) : null}
                      <View style={styles.venueMetaRow}>
                        <Ionicons name="location-outline" size={14} color={colors.ink3} />
                        <Text style={styles.cardSub} numberOfLines={1}>
                          {event.venueRef?.name ?? event.venue ?? 'Venue to be announced'}
                        </Text>
                      </View>
                      <View style={styles.approvalActions}>
                        <Button
                          label="Review"
                          variant="secondary"
                          size="sm"
                          icon="open-outline"
                          onPress={() => router.push(`/manage/event/${event.id}` as never)}
                          disabled={busy || Boolean(approvalBusyId)}
                          style={styles.approvalButton}
                        />
                        <Button
                          label="Reject"
                          variant="danger"
                          size="sm"
                          icon="close-outline"
                          onPress={() => setRejectTarget(event)}
                          disabled={busy || Boolean(approvalBusyId)}
                          style={styles.approvalButton}
                        />
                      </View>
                      <Button
                        label="Approve & publish"
                        size="sm"
                        icon="shield-checkmark-outline"
                        onPress={() => void approveEvent(event)}
                        loading={busy}
                        disabled={Boolean(approvalBusyId)}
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
            <Text style={styles.sectionEyebrow}>AT A GLANCE</Text>
            <Text style={styles.sectionTitle}>Your console</Text>
          </View>
        </View>
        {overviewLoading ? (
          <SkeletonStatGrid count={4} />
        ) : (
          <View style={styles.statGrid}>
            <SummaryTile
              icon="shield-checkmark-outline"
              label="Pending approvals"
              value={pendingApprovalEvents.length}
              hint={pendingApprovalEvents.length ? 'Awaiting your decision' : 'All caught up'}
            />
            <SummaryTile
              icon="hourglass-outline"
              label="Venue requests"
              value={pendingAllocations.length}
              hint={pendingAllocations.length ? 'Awaiting review' : 'None pending'}
              onPress={() => router.push('/manage/venues' as never)}
            />
            <SummaryTile
              icon="business-outline"
              label="Active venues"
              value={activeVenues}
              hint="Available for events"
              onPress={() => router.push('/manage/venues?tab=venues' as never)}
            />
            <SummaryTile
              icon="archive-outline"
              label="Inactive venues"
              value={inactiveVenues}
              hint="Hidden from new events"
              onPress={() => router.push('/manage/venues?tab=venues' as never)}
            />
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>VENUE OPERATIONS</Text>
            <Text style={styles.sectionTitle}>Venue operations</Text>
          </View>
        </View>

        <Card style={styles.venueActionCard}>
          <View style={styles.venueActionTop}>
            <View style={styles.venueActionIcon}>
              <Ionicons name="business-outline" size={21} color={colors.brandStrong} />
            </View>
            <View style={styles.venueActionCopy}>
              <Text style={styles.venueActionTitle}>Venue catalogue</Text>
              <Text style={styles.venueActionText}>
                {activeVenues} active room{activeVenues === 1 ? '' : 's'}
                {pendingAllocations.length > 0
                  ? ` · ${pendingAllocations.length} allocation request${pendingAllocations.length === 1 ? '' : 's'} pending`
                  : ''}
              </Text>
            </View>
          </View>
          <View style={styles.venueActionButtons}>
            {canManageVenues ? (
              <Button
                label="Add venue"
                icon="add-outline"
                size="sm"
                onPress={openAddVenue}
                style={styles.venueActionButton}
              />
            ) : null}
            <Button
              label="Manage venues"
              variant="secondary"
              icon="settings-outline"
              size="sm"
              onPress={() => router.push('/manage/venues?tab=venues' as never)}
              style={styles.venueActionButton}
            />
          </View>
          {canApproveVenues && pendingAllocations.length > 0 ? (
            <Button
              label={`Review ${pendingAllocations.length} venue request${pendingAllocations.length === 1 ? '' : 's'}`}
              variant="ghost"
              size="sm"
              icon="hourglass-outline"
              onPress={() => router.push('/manage/venues' as never)}
              fullWidth
            />
          ) : null}
        </Card>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>VENUE CATALOGUE</Text>
            <Text style={styles.sectionTitle}>Venues</Text>
          </View>
          <View style={styles.sectionActions}>
            {canManageVenues ? (
              <Button
                label="Add"
                size="sm"
                icon="add-outline"
                onPress={openAddVenue}
              />
            ) : null}
            <Button
              label="All"
              variant="ghost"
              size="sm"
              onPress={() => router.push('/manage/venues?tab=venues' as never)}
            />
          </View>
        </View>

        {venuesQuery.isLoading ? (
          <SkeletonList rows={3} avatar lines={2} />
        ) : venuesQuery.isError ? (
          <Card>
            <ErrorState
              message="Could not load venues."
              onRetry={() => void venuesQuery.refetch()}
            />
          </Card>
        ) : venues.length === 0 ? (
          <Card>
            <EmptyState
              icon="business-outline"
              title="No venues yet"
              message="Add the first campus room or hall so organizers can request it."
              actionLabel={canManageVenues ? 'Add venue' : undefined}
              onAction={canManageVenues ? openAddVenue : undefined}
            />
          </Card>
        ) : (
          <View style={styles.list}>
            {venues.slice(0, 5).map((venue) => (
              <Card key={venue.id} style={styles.venueCard}>
                <View style={styles.cardTop}>
                  <View style={styles.cardIcon}>
                    <Ionicons name="business-outline" size={19} color={colors.brandStrong} />
                  </View>
                  <View style={styles.cardIdentity}>
                    <Text style={styles.cardTitle} numberOfLines={2}>
                      {venue.name}
                    </Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {venue.location ?? 'Location not set'}
                      {venue.department?.code
                        ? ` · ${venue.department.code}`
                        : ' · University-wide'}
                    </Text>
                  </View>
                  <Badge
                    label={titleCase(venue.status ?? 'ACTIVE')}
                    tone={statusTone(venue.status ?? 'ACTIVE')}
                  />
                </View>
                <View style={styles.venueMetaRow}>
                  <Ionicons name="people-outline" size={14} color={colors.ink3} />
                  <Text style={styles.cardSub}>
                    {venue.capacity ? `${venue.capacity} seats` : 'Capacity not set'}
                  </Text>
                </View>
                {canManageVenues ? (
                  <View style={styles.venueActions}>
                    <Button
                      label="Edit"
                      variant="secondary"
                      size="sm"
                      icon="create-outline"
                      onPress={() => openEditVenue(venue)}
                      disabled={deletingVenueId === venue.id}
                      style={styles.approvalButton}
                    />
                    <Button
                      label="Delete"
                      variant="danger"
                      size="sm"
                      icon="trash-outline"
                      onPress={() => void deleteVenue(venue)}
                      loading={deletingVenueId === venue.id}
                      disabled={Boolean(deletingVenueId)}
                      style={styles.approvalButton}
                    />
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        )}
      </View>

      <ReasonModal
        visible={Boolean(rejectTarget)}
        onCancel={() => {
          if (!rejecting) setRejectTarget(null);
        }}
        title="Reject event"
        description={
          rejectTarget
            ? `Tell the organizer why "${rejectTarget.title}" is rejected. The reason is recorded in history.`
            : undefined
        }
        placeholder="Explain why this event is rejected…"
        confirmLabel="Reject event"
        danger
        loading={rejecting}
        onConfirm={(reason) => void rejectEvent(reason)}
      />

      <VenueFormModal
        visible={venueFormVisible}
        venue={editingVenue}
        onClose={() => {
          setVenueFormVisible(false);
          setEditingVenue(null);
        }}
        onSaved={() => {
          setVenueFormVisible(false);
          setEditingVenue(null);
          invalidateVenues();
        }}
      />

      <NotificationPanel visible={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1, minWidth: 0, gap: 1 },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  pageSub: { fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.78)' },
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
    top: 8,
    right: 9,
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

  section: { gap: spacing.md },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleWrap: { flex: 1, minWidth: 0, gap: 2 },
  sectionSub: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },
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
  sectionActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },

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

  venueActionCard: { gap: spacing.md },
  venueActionTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  venueActionIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  venueActionCopy: { flex: 1, minWidth: 0, gap: 2 },
  venueActionTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  venueActionText: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },
  venueActionButtons: { flexDirection: 'row', gap: spacing.sm },
  venueActionButton: { flex: 1 },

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
  venueCard: { gap: spacing.sm },
  venueMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  venueActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
