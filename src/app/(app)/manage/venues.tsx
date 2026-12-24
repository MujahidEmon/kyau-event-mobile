import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { venuesApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { VenueFormModal } from '@/components/venues/VenueFormModal';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';

type VenueTab = 'allocations' | 'venues';

export default function ManageVenuesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; add?: string }>();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();

  const canApprove = can('venue:approve');
  const canRequest = can('venue:request');
  const canCancel = can('venue:cancel') || canApprove;
  const canReadVenues = can('venue:read');
  const canManageVenues = can('venue:manage');
  const canReadAllocations = canApprove || can('venue:read_allocations') || canRequest;
  const canAccessVenues =
    can('venue:manage') || canApprove || canRequest || can('venue:read_allocations');

  const [tab, setTab] = useState<VenueTab>(
    params.tab === 'venues' && canReadVenues
      ? 'venues'
      : canReadAllocations || !canReadVenues
        ? 'allocations'
        : 'venues',
  );
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<any>(null);
  const [rejecting, setRejecting] = useState(false);
  const [venueFormVisible, setVenueFormVisible] = useState(
    params.add === '1' && canManageVenues,
  );
  const [editingVenue, setEditingVenue] = useState<any | null>(null);

  const allocationsQuery = useQuery({
    queryKey: ['venue-allocations'],
    queryFn: () => venuesApi.allocations({ limit: 100 }),
    enabled: tab === 'allocations' && canReadAllocations,
  });
  const venuesQuery = useQuery({
    queryKey: ['venues', 'catalogue'],
    queryFn: () => venuesApi.list({ limit: 100 }),
    enabled: tab === 'venues' && canReadVenues,
  });

  const allocations = allocationsQuery.data?.data ?? [];
  const venues = venuesQuery.data?.data ?? [];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['venue-allocations'] });
    void queryClient.invalidateQueries({ queryKey: ['venues'] });
    void queryClient.invalidateQueries({ queryKey: ['event'] });
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const approve = async (allocation: any) => {
    if (processingId) return;
    setProcessingId(allocation.id);
    try {
      await venuesApi.approveAllocation(allocation.id);
      toast.ok('Venue allocation approved.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not approve the allocation.'));
    } finally {
      setProcessingId(null);
    }
  };

  const confirmReject = async (note: string) => {
    if (!rejectTarget) return;
    setRejecting(true);
    try {
      await venuesApi.rejectAllocation(rejectTarget.id, note);
      toast.ok('Venue allocation rejected.');
      setRejectTarget(null);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not reject the allocation.'));
    } finally {
      setRejecting(false);
    }
  };

  const cancelAllocation = async (allocation: any) => {
    const confirmed = await confirm({
      title: 'Cancel allocation',
      message: 'Cancel this venue allocation request?',
      confirmLabel: 'Cancel allocation',
      cancelLabel: 'Keep',
      danger: true,
      icon: 'close-circle-outline',
    });
    if (!confirmed) return;
    setProcessingId(allocation.id);
    try {
      await venuesApi.cancelAllocation(allocation.id);
      toast.ok('Venue allocation cancelled.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not cancel the allocation.'));
    } finally {
      setProcessingId(null);
    }
  };

  const openAddVenue = () => {
    setEditingVenue(null);
    setVenueFormVisible(true);
  };

  const openEditVenue = (venue: any) => {
    setEditingVenue(venue);
    setVenueFormVisible(true);
  };

  const deleteVenue = async (venue: any) => {
    const confirmed = await confirm({
      title: 'Delete venue',
      message: `Remove "${venue.name}" from the venue catalogue? It will be deactivated and hidden from new events.`,
      confirmLabel: 'Delete venue',
      cancelLabel: 'Keep venue',
      danger: true,
      icon: 'trash-outline',
    });
    if (!confirmed) return;
    setProcessingId(venue.id);
    try {
      await venuesApi.remove(venue.id);
      toast.ok('Venue removed.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not remove the venue.'));
    } finally {
      setProcessingId(null);
    }
  };

  if (!canAccessVenues) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Venues are not available to you"
            message="Managing rooms and allocations requires venue management, approval or department request access."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      refreshing={tab === 'allocations' ? allocationsQuery.isRefetching : venuesQuery.isRefetching}
      onRefresh={() => {
        if (tab === 'allocations') void allocationsQuery.refetch();
        else void venuesQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Venues</Text>
        </View>
        {tab === 'allocations' && canRequest ? (
          <Button
            label="Request"
            size="sm"
            icon="add-outline"
            onPress={() => router.push('/manage/venues/request' as never)}
          />
        ) : tab === 'venues' && canManageVenues ? (
          <Button
            label="Add venue"
            size="sm"
            icon="add-outline"
            onPress={openAddVenue}
          />
        ) : null}
      </View>

      <View style={styles.seg}>
        <Pressable
          onPress={() => setTab('allocations')}
          style={[styles.segButton, tab === 'allocations' && styles.segButtonActive]}
        >
          <Text style={[styles.segText, tab === 'allocations' && styles.segTextActive]}>
            Allocations
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('venues')}
          style={[styles.segButton, tab === 'venues' && styles.segButtonActive]}
        >
          <Text style={[styles.segText, tab === 'venues' && styles.segTextActive]}>
            Room catalogue
          </Text>
        </Pressable>
      </View>

      {tab === 'allocations' ? (
        allocationsQuery.isLoading ? (
          <SkeletonList rows={4} />
        ) : allocationsQuery.isError ? (
          <Card>
            <ErrorState
              message="Could not load venue allocation requests."
              onRetry={() => void allocationsQuery.refetch()}
            />
          </Card>
        ) : allocations.length === 0 ? (
          <Card>
            <EmptyState
              icon="business-outline"
              title="No allocation requests"
              message="Room requests from department heads will appear here for review."
            />
          </Card>
        ) : (
          <View style={styles.list}>
            {allocations.map((allocation: any) => {
              const pending = allocation.status === 'PENDING';
              const cancellable = ['PENDING', 'APPROVED'].includes(allocation.status);
              const busy = processingId === allocation.id;
              return (
                <Card key={allocation.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={styles.cardIcon}>
                      <Ionicons name="business-outline" size={19} color={colors.brandStrong} />
                    </View>
                    <View style={styles.cardIdentity}>
                      <Text style={styles.cardTitle} numberOfLines={2}>
                        {allocation.venue?.name ?? 'Venue'}
                      </Text>
                      <Text style={styles.cardSub} numberOfLines={1}>
                        {allocation.event?.title ?? 'Event'}
                      </Text>
                    </View>
                    <Badge
                      label={titleCase(allocation.status)}
                      tone={statusTone(allocation.status)}
                    />
                  </View>

                  <View style={styles.timeBox}>
                    <Ionicons name="time-outline" size={14} color={colors.ink3} />
                    <Text style={styles.timeText}>
                      {formatDateTime(allocation.startAt)} → {formatDateTime(allocation.endAt)}
                    </Text>
                  </View>
                  {allocation.venue?.location ? (
                    <View style={styles.timeBox}>
                      <Ionicons name="location-outline" size={14} color={colors.ink3} />
                      <Text style={styles.timeText}>
                        {allocation.venue.location}
                        {allocation.venue.capacity ? ` · ${allocation.venue.capacity} seats` : ''}
                      </Text>
                    </View>
                  ) : null}
                  {allocation.purpose ? (
                    <Text style={styles.purpose}>{allocation.purpose}</Text>
                  ) : null}
                  {allocation.reviewNote ? (
                    <View style={styles.noteBox}>
                      <Text style={styles.noteText}>{allocation.reviewNote}</Text>
                    </View>
                  ) : null}
                  <Text style={styles.requestedBy}>
                    Requested by {allocation.requestedBy?.fullName ?? 'Department'}
                  </Text>

                  {(pending && canApprove) || (cancellable && (canCancel || canApprove)) ? (
                    <View style={styles.actions}>
                      {cancellable && (canCancel || canApprove) ? (
                        <Button
                          label="Cancel"
                          variant="secondary"
                          size="sm"
                          icon="close-outline"
                          disabled={busy}
                          onPress={() => void cancelAllocation(allocation)}
                        />
                      ) : null}
                      {pending && canApprove ? (
                        <>
                          <Button
                            label="Reject"
                            variant="danger"
                            size="sm"
                            icon="close-circle-outline"
                            disabled={busy}
                            onPress={() => setRejectTarget(allocation)}
                          />
                          <Button
                            label="Approve"
                            size="sm"
                            icon="checkmark-circle-outline"
                            loading={busy}
                            disabled={busy}
                            onPress={() => void approve(allocation)}
                          />
                        </>
                      ) : null}
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </View>
        )
      ) : venuesQuery.isLoading ? (
        <SkeletonList rows={4} />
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
            message={
              canManageVenues
                ? 'The room catalogue is empty. Add the first campus venue to get started.'
                : 'The room catalogue is empty. A Super Admin can add venues.'
            }
            actionLabel={canManageVenues ? 'Add venue' : undefined}
            onAction={canManageVenues ? openAddVenue : undefined}
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {venues.map((venue: any) => (
            <Card key={venue.id} style={styles.card}>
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
                    {venue.department?.code ? ` · ${venue.department.code}` : ' · University-wide'}
                  </Text>
                </View>
                <Badge
                  label={venue.booked ? 'Booked now' : titleCase(venue.status ?? 'ACTIVE')}
                  tone={venue.booked ? 'warn' : statusTone(venue.status ?? 'ACTIVE')}
                />
              </View>
              <View style={styles.metaRow}>
                <Ionicons name="people-outline" size={14} color={colors.ink3} />
                <Text style={styles.timeText}>Capacity {venue.capacity ?? '—'}</Text>
              </View>
              {venue.nextBooking ? (
                <View style={styles.nextBox}>
                  <Text style={styles.nextLabel}>Next approved booking</Text>
                  <Text style={styles.nextText}>
                    {venue.nextBooking.eventTitle} · {formatDateTime(venue.nextBooking.startAt)}
                  </Text>
                </View>
              ) : null}
              {venue.description ? (
                <Text style={styles.purpose}>{venue.description}</Text>
              ) : null}
              <View style={styles.manageActions}>
                <Button
                  label="Schedule"
                  variant="secondary"
                  size="sm"
                  icon="calendar-outline"
                  onPress={() => router.push(`/manage/venues/${venue.id}` as never)}
                  style={styles.manageButton}
                />
                {canManageVenues ? (
                  <>
                    <Button
                      label="Edit"
                      variant="secondary"
                      size="sm"
                      icon="create-outline"
                      onPress={() => openEditVenue(venue)}
                      disabled={processingId === venue.id}
                      style={styles.manageButton}
                    />
                    <Button
                      label="Delete"
                      variant="danger"
                      size="sm"
                      icon="trash-outline"
                      onPress={() => void deleteVenue(venue)}
                      loading={processingId === venue.id}
                      disabled={Boolean(processingId)}
                      style={styles.manageButton}
                    />
                  </>
                ) : null}
              </View>
            </Card>
          ))}
        </View>
      )}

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
          invalidate();
        }}
      />

      <ReasonModal
        visible={Boolean(rejectTarget)}
        title="Reject allocation request"
        description={
          rejectTarget
            ? `Reject the room request for ${rejectTarget.venue?.name ?? 'this venue'} with a note.`
            : undefined
        }
        placeholder="Explain why this request is rejected…"
        confirmLabel="Reject request"
        minLength={3}
        danger
        loading={rejecting}
        onCancel={() => {
          if (!rejecting) setRejectTarget(null);
        }}
        onConfirm={(note) => void confirmReject(note)}
      />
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
  list: { gap: spacing.md },
  card: { gap: spacing.sm },
  manageActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  manageButton: { flex: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIdentity: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  cardSub: { fontSize: 11.5, color: colors.ink3 },
  timeBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeText: { flex: 1, fontSize: 11.5, color: colors.ink3 },
  purpose: { fontSize: 12, lineHeight: 18, color: colors.ink2 },
  noteBox: {
    backgroundColor: colors.accentWash,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  noteText: { fontSize: 11.5, lineHeight: 17, color: colors.accentStrong },
  requestedBy: { fontSize: 10.5, color: colors.ink4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nextBox: {
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: 2,
  },
  nextLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  nextText: { fontSize: 11.5, fontWeight: '600', color: colors.ink2 },
});
