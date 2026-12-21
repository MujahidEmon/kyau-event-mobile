import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';
import type { EventSummary } from '@/types/api';

type ApprovalTab = 'hod' | 'final';

export default function ApprovalsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { can, canForEvent } = useAuth();

  const canHod = can('event:hod_approve');
  const canFinal = can('event:approve');

  const [tab, setTab] = useState<ApprovalTab>(canHod ? 'hod' : 'final');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<EventSummary | null>(null);
  const [rejecting, setRejecting] = useState(false);

  const status = tab === 'hod' ? 'PENDING_HOD_APPROVAL' : 'PENDING_SUPER_ADMIN_APPROVAL';
  const requiredPermission = tab === 'hod' ? 'event:hod_approve' : 'event:approve';

  const approvalsQuery = useQuery({
    queryKey: ['approvals', tab],
    queryFn: () => eventsApi.managedEvents({ status, limit: 50, sort: 'startAt' }),
    enabled: canHod || canFinal,
  });

  const events = useMemo(() => {
    const rows = approvalsQuery.data?.data ?? [];
    return rows.filter((event) =>
      canForEvent(requiredPermission, event.id, event.departmentId),
    );
  }, [approvalsQuery.data, canForEvent, requiredPermission]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['approvals'] });
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const approve = async (event: EventSummary) => {
    if (processingId) return;
    setProcessingId(event.id);
    try {
      if (tab === 'hod') await eventsApi.hodApprove(event.id);
      else await eventsApi.approve(event.id);
      toast.ok(`"${event.title}" approved.`);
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
      if (tab === 'hod') await eventsApi.hodReject(rejectTarget.id, reason);
      else await eventsApi.reject(rejectTarget.id, reason);
      toast.ok(`"${rejectTarget.title}" rejected.`);
      setRejectTarget(null);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not reject the event.'));
      void approvalsQuery.refetch();
    } finally {
      setRejecting(false);
    }
  };

  return (
    <Screen
      refreshing={approvalsQuery.isRefetching}
      onRefresh={() => void approvalsQuery.refetch()}
    >
      <View style={styles.topRow}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Approvals</Text>
          <Text style={styles.topSub}>Two-stage event approval queue</Text>
        </View>
      </View>

      {canHod && canFinal ? (
        <View style={styles.seg}>
          <Pressable
            onPress={() => setTab('hod')}
            style={[styles.segButton, tab === 'hod' && styles.segButtonActive]}
          >
            <Text style={[styles.segText, tab === 'hod' && styles.segTextActive]}>
              HOD stage
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('final')}
            style={[styles.segButton, tab === 'final' && styles.segButtonActive]}
          >
            <Text style={[styles.segText, tab === 'final' && styles.segTextActive]}>
              Final approval
            </Text>
          </Pressable>
        </View>
      ) : null}

      {!canHod && !canFinal ? (
        <Card>
          <EmptyState
            icon="shield-outline"
            title="No approval access"
            message="Your account does not have HOD or final event approval permission."
          />
        </Card>
      ) : approvalsQuery.isLoading ? (
        <Card>
          <LoadingState label="Loading approval queue…" />
        </Card>
      ) : approvalsQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load the approval queue."
            onRetry={() => void approvalsQuery.refetch()}
          />
        </Card>
      ) : events.length === 0 ? (
        <Card>
          <EmptyState
            icon="checkmark-done-outline"
            title="Nothing awaiting approval"
            message={
              tab === 'hod'
                ? 'No faculty submissions are waiting for HOD review.'
                : 'No HOD-approved events are waiting for final approval.'
            }
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {events.map((event) => {
            const busy = processingId === event.id;
            return (
              <Card key={event.id} style={styles.eventCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.eventTitle} numberOfLines={2}>
                      {event.title}
                    </Text>
                    <Text style={styles.eventMeta}>
                      {formatDateTime(event.startAt)}
                      {event.department?.code ? ` · ${event.department.code}` : ''}
                    </Text>
                  </View>
                  <Badge label={titleCase(event.status)} tone={statusTone(event.status)} />
                </View>

                {event.description ? (
                  <Text style={styles.description} numberOfLines={3}>
                    {event.description}
                  </Text>
                ) : null}

                <View style={styles.infoRow}>
                  <Ionicons name="location-outline" size={14} color={colors.ink3} />
                  <Text style={styles.infoText} numberOfLines={1}>
                    {event.venueRef?.name ?? event.venue ?? 'Venue to be announced'}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Ionicons name="people-outline" size={14} color={colors.ink3} />
                  <Text style={styles.infoText}>
                    Capacity {event.capacity ?? '—'}
                    {event.paymentConfig?.isPaid ? ' · Paid event' : ' · Free event'}
                  </Text>
                </View>

                <View style={styles.actions}>
                  <Button
                    label="Reject"
                    variant="danger"
                    icon="close-circle-outline"
                    onPress={() => setRejectTarget(event)}
                    disabled={busy}
                    style={styles.actionButton}
                  />
                  <Button
                    label={tab === 'hod' ? 'HOD approve' : 'Approve'}
                    icon="checkmark-circle-outline"
                    onPress={() => void approve(event)}
                    loading={busy}
                    disabled={busy}
                    style={styles.actionButton}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <ReasonModal
        visible={Boolean(rejectTarget)}
        title={tab === 'hod' ? 'Reject at HOD stage' : 'Reject event'}
        description={
          rejectTarget
            ? `Send "${rejectTarget.title}" back to the organizer with a reason.`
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
        onConfirm={(reason) => void confirmReject(reason)}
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
  eventCard: { gap: spacing.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  cardTitleWrap: { flex: 1, minWidth: 0, gap: 3 },
  eventTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '700',
    color: colors.ink,
  },
  eventMeta: { fontSize: 11.5, color: colors.ink3 },
  description: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink2 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoText: { flex: 1, fontSize: 11.5, color: colors.ink3 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  actionButton: { flex: 1 },
});
