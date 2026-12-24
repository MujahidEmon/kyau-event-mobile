import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { eventsApi, registrationsApi, reportsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { ReportPdfButton } from '@/components/reports/ReportPdfButton';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { StaffEventPicker } from '@/components/staff/StaffEventPicker';
import { LoadMore } from '@/components/ui/LoadMore';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { mergePages, nextPageParam } from '@/lib/pages';
import { paymentNoteText } from '@/lib/payment';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatCurrency, formatDate, initials, statusTone, titleCase } from '@/lib/format';
import { saveAndShareCsv } from '@/lib/download';
import type { RegistrationSummary } from '@/types/api';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'REJECTED', label: 'Rejected' },
];
const PAYMENT_FILTERS = [
  { key: 'ALL', label: 'Any payment' },
  { key: 'UNPAID', label: 'Unpaid' },
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'UNDER_REVIEW', label: 'Under review' },
  { key: 'VERIFIED', label: 'Verified' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'RESUBMISSION_REQUIRED', label: 'Resubmit' },
];

export default function ManageRegistrationsScreen() {
  const { eventId } = useLocalSearchParams<{ eventId?: string }>();
  const id = Array.isArray(eventId) ? eventId[0] : eventId;
  const router = useRouter();
  const { canAny } = useAuth();

  if (!canAny(['registration:read_dept', 'registration:read_assigned', 'registration:approve'])) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Registrations are not available to you"
            message="Reviewing registrations requires registration access for your department or an assigned event."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (!id) {
    return (
      <StaffEventPicker
        title="Registrations"
        subtitle="Select an event to review and manage registrations"
        icon="people-outline"
        anyPermissions={[
          'registration:read_dept',
          'registration:read_assigned',
          'registration:approve',
          'registration:reject',
        ]}
        onSelect={(event) =>
          router.push(`/manage/registrations?eventId=${event.id}` as never)
        }
      />
    );
  }

  return <EventRegistrations eventId={id} />;
}

function EventRegistrations({ eventId }: { eventId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { canForEvent } = useAuth();

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim());
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<RegistrationSummary | null>(null);
  const [rejecting, setRejecting] = useState(false);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(eventId),
  });

  const registrationsQuery = useInfiniteQuery({
    queryKey: ['registrations', 'event', eventId, statusFilter, paymentFilter, query],
    initialPageParam: 1,
    getNextPageParam: nextPageParam,
    queryFn: ({ pageParam }) =>
      registrationsApi.forEvent(eventId, {
        page: pageParam,
        limit: 50,
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(paymentFilter !== 'ALL' ? { paymentStatus: paymentFilter } : {}),
        ...(query ? { q: query } : {}),
      }),
  });

  const departmentId = eventQuery.data?.departmentId ?? null;
  const canApprove = canForEvent('registration:approve', eventId, departmentId);
  const canReject = canForEvent('registration:reject', eventId, departmentId);
  const canExport = canForEvent('report:export', eventId, departmentId);

  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const result = await reportsApi.exportParticipantsCsv(eventId, {
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(paymentFilter !== 'ALL' ? { paymentStatus: paymentFilter } : {}),
        ...(search.trim() ? { q: search.trim() } : {}),
      });
      await saveAndShareCsv(
        result.bytes,
        `registrations-${eventId.slice(0, 8)}.csv`,
        'Export registrations CSV',
      );
      if (result.truncated) {
        toast.warn(`Export capped at ${result.totalRows} total rows.`);
      } else {
        toast.ok('Registrations CSV ready to share.');
      }
    } catch (error) {
      toast.error(describeError(error, 'Could not export registrations CSV.'));
    } finally {
      setExporting(false);
    }
  };

  const registrations = mergePages(registrationsQuery.data?.pages);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['registrations'] });
    void queryClient.invalidateQueries({ queryKey: ['approvals'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const approve = async (registration: RegistrationSummary) => {
    if (processingId) return;
    setProcessingId(registration.id);
    try {
      await registrationsApi.approve(registration.id);
      toast.ok(`${registration.user?.fullName ?? 'Registration'} approved.`);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not approve the registration.'));
      void registrationsQuery.refetch();
    } finally {
      setProcessingId(null);
    }
  };

  const confirmReject = async (reason: string) => {
    if (!rejectTarget) return;
    setRejecting(true);
    try {
      await registrationsApi.reject(rejectTarget.id, reason);
      toast.ok(`${rejectTarget.user?.fullName ?? 'Registration'} rejected.`);
      setRejectTarget(null);
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not reject the registration.'));
      void registrationsQuery.refetch();
    } finally {
      setRejecting(false);
    }
  };

  return (
    <Screen
      refreshing={registrationsQuery.isRefetching}
      onRefresh={() => {
        void registrationsQuery.refetch();
        void eventQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Registrations</Text>
        </View>
        {canExport ? (
          <Button
            label={exporting ? '…' : 'Export'}
            size="sm"
            variant="secondary"
            icon="download-outline"
            loading={exporting}
            disabled={exporting}
            onPress={() => void exportCsv()}
          />
        ) : null}
        <Badge
          label={`${registrationsQuery.data?.pages[0]?.meta?.total ?? registrations.length} total`}
          tone="quiet"
          dot={false}
        />
      </View>

      <ReportPdfButton
        kind="participants"
        eventId={eventId}
        departmentId={departmentId}
        label="Download participants PDF"
      />

      <TextField
        placeholder="Search participant name, ID or email"
        icon="search-outline"
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        returnKeyType="search"
      />

      <View style={styles.chips}>
        {STATUS_FILTERS.map((item) => {
          const active = statusFilter === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setStatusFilter(item.key)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.chips}>
        {PAYMENT_FILTERS.map((item) => {
          const active = paymentFilter === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setPaymentFilter(item.key)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {registrationsQuery.isLoading ? (
        <SkeletonList rows={4} />
      ) : registrationsQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load registrations for this event."
            onRetry={() => void registrationsQuery.refetch()}
          />
        </Card>
      ) : registrations.length === 0 ? (
        <Card>
          <EmptyState
            icon="people-outline"
            title="No registrations match"
            message={
              search || statusFilter !== 'ALL' || paymentFilter !== 'ALL'
                ? 'Try a different search or filter.'
                : 'Registrations will appear here when participants sign up.'
            }
            actionLabel={
              search || statusFilter !== 'ALL' || paymentFilter !== 'ALL' ? 'Clear filters' : undefined
            }
            onAction={
              search || statusFilter !== 'ALL' || paymentFilter !== 'ALL'
                ? () => {
                    setSearch('');
                    setStatusFilter('ALL');
                    setPaymentFilter('ALL');
                  }
                : undefined
            }
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {registrations.map((registration) => {
            const participant = registration.user;
            const latestPayment = registration.latestPayment;
            const busy = processingId === registration.id;
            const showApprove = canApprove && ['PENDING', 'WAITLISTED'].includes(registration.status);
            // Verified payments are not refunded, so the server keeps those seats.
            const showReject =
              canReject &&
              ['PENDING', 'APPROVED', 'WAITLISTED'].includes(registration.status) &&
              registration.paymentStatus !== 'VERIFIED';
            const noteText = paymentNoteText(latestPayment);
            return (
              <Card key={registration.id} style={styles.regCard}>
                <View style={styles.regTop}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initials(participant?.fullName)}</Text>
                  </View>
                  <View style={styles.regIdentity}>
                    <Text style={styles.name} numberOfLines={1}>
                      {participant?.fullName ?? 'Participant'}
                    </Text>
                    <Text style={styles.contact} numberOfLines={1}>
                      {participant?.studentId ? `${participant.studentId} · ` : ''}
                      {participant?.email ?? ''}
                    </Text>
                  </View>
                </View>

                <View style={styles.badges}>
                  <Badge
                    label={titleCase(registration.status)}
                    tone={statusTone(registration.status)}
                  />
                  <Badge
                    label={`Payment: ${titleCase(registration.paymentStatus)}`}
                    tone={statusTone(registration.paymentStatus)}
                    dot={false}
                  />
                </View>

                {latestPayment ? (
                  <View style={styles.paymentBox}>
                    <View style={styles.paymentTop}>
                      <Text style={styles.paymentAmount}>
                        {formatCurrency(latestPayment.amount)}
                        {latestPayment.method ? ` · ${titleCase(latestPayment.method)}` : ''}
                      </Text>
                      <Badge
                        label={titleCase(latestPayment.status)}
                        tone={statusTone(latestPayment.status)}
                      />
                    </View>
                    {noteText ? (
                      <Text style={styles.paymentNote} numberOfLines={3}>
                        {noteText}
                      </Text>
                    ) : null}
                    <Button
                      label="Review payment"
                      variant="secondary"
                      size="sm"
                      icon="card-outline"
                      onPress={() =>
                        router.push(`/submission/${latestPayment.id}` as never)
                      }
                    />
                  </View>
                ) : null}

                <Text style={styles.registeredAt}>
                  Registered {formatDate(registration.registeredAt ?? registration.createdAt)}
                </Text>

                <View style={styles.actions}>
                  <Button
                    label="Details"
                    variant="secondary"
                    size="sm"
                    icon="eye-outline"
                    onPress={() =>
                      router.push(`/registration/${registration.id}` as never)
                    }
                  />
                  {showReject ? (
                    <Button
                      label="Reject"
                      variant="danger"
                      size="sm"
                      icon="close-circle-outline"
                      onPress={() => setRejectTarget(registration)}
                      disabled={busy}
                    />
                  ) : null}
                  {showApprove ? (
                    <Button
                      label="Approve"
                      size="sm"
                      icon="checkmark-circle-outline"
                      onPress={() => void approve(registration)}
                      loading={busy}
                      disabled={busy}
                    />
                  ) : null}
                </View>
              </Card>
            );
          })}
          <LoadMore
            shown={registrations.length}
            total={registrationsQuery.data?.pages[0]?.meta?.total}
            query={registrationsQuery}
          />
        </View>
      )}

      <ReasonModal
        visible={Boolean(rejectTarget)}
        title="Reject registration"
        description={
          rejectTarget
            ? `Reject ${rejectTarget.user?.fullName ?? 'this registration'} with a reason the participant will see.`
            : undefined
        }
        placeholder="Explain why this registration is rejected…"
        confirmLabel="Reject registration"
        minLength={3}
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  chipText: { fontSize: 11.5, fontWeight: '600', color: colors.ink2 },
  chipTextActive: { color: '#FFFFFF' },
  list: { gap: spacing.md },
  regCard: { gap: spacing.sm },
  regTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.bold, fontSize: 12.5, fontWeight: '800', color: colors.brandStrong },
  regIdentity: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  contact: { fontSize: 11.5, color: colors.ink3 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  paymentBox: {
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  paymentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  paymentAmount: { flex: 1, fontSize: 12.5, fontWeight: '700', color: colors.ink },
  paymentNote: { fontSize: 12, lineHeight: 17.5, color: colors.ink2 },
  registeredAt: { fontSize: 10.5, color: colors.ink4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 },
});
