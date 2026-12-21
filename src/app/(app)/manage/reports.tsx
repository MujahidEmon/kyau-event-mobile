import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, reportsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState } from '@/components/ui/States';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { StaffEventPicker } from '@/components/staff/StaffEventPicker';
import { colors, fonts, spacing } from '@/theme';
import { formatCurrency, titleCase } from '@/lib/format';
import { saveAndShareCsv } from '@/lib/download';

export default function ManageReportsScreen() {
  const { eventId } = useLocalSearchParams<{ eventId?: string }>();
  const id = Array.isArray(eventId) ? eventId[0] : eventId;
  const router = useRouter();
  const { canAny } = useAuth();

  if (!canAny(['report:read_assigned', 'report:read_dept', 'report:read_any'])) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Reports are not available to you"
            message="Viewing event reports requires report access for an event or department."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (!id) {
    return (
      <StaffEventPicker
        title="Reports"
        subtitle="Select an event to view reports and exports"
        icon="bar-chart-outline"
        anyPermissions={['report:read_assigned', 'report:read_dept', 'report:read_any']}
        onSelect={(event) => router.push(`/manage/reports?eventId=${event.id}` as never)}
      />
    );
  }

  return <EventReports eventId={id} />;
}

function SummaryRow({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryKey}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

function StatusList({ data }: { data: Record<string, number> }) {
  return (
    <View style={styles.statusList}>
      {Object.entries(data).map(([key, value]) => (
        <View key={key} style={styles.statusPill}>
          <Text style={styles.statusLabel}>{titleCase(key)}</Text>
          <Text style={styles.statusValue}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

function EventReports({ eventId }: { eventId: string }) {
  const router = useRouter();
  const toast = useToast();
  const { canForEvent } = useAuth();
  const [exporting, setExporting] = useState(false);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(eventId),
  });

  const registrationQuery = useQuery({
    queryKey: ['report', eventId, 'registrations'],
    queryFn: () => reportsApi.eventRegistrationSummary(eventId),
    retry: false,
  });
  const paymentQuery = useQuery({
    queryKey: ['report', eventId, 'payments'],
    queryFn: () => reportsApi.eventPaymentSummary(eventId),
    retry: false,
  });
  const attendanceQuery = useQuery({
    queryKey: ['report', eventId, 'attendance'],
    queryFn: () => reportsApi.eventAttendanceSummary(eventId),
    retry: false,
  });
  const committeeQuery = useQuery({
    queryKey: ['report', eventId, 'committees'],
    queryFn: () => reportsApi.eventCommitteeSummary(eventId),
    retry: false,
  });

  const departmentId = eventQuery.data?.departmentId ?? null;
  const canExport = canForEvent('report:export', eventId, departmentId);

  const registration = registrationQuery.data;
  const payment = paymentQuery.data;
  const attendance = attendanceQuery.data;
  const committee = committeeQuery.data;

  const refreshing =
    registrationQuery.isRefetching ||
    paymentQuery.isRefetching ||
    attendanceQuery.isRefetching ||
    committeeQuery.isRefetching;

  const refresh = () => {
    void registrationQuery.refetch();
    void paymentQuery.refetch();
    void attendanceQuery.refetch();
    void committeeQuery.refetch();
  };

  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const result = await reportsApi.exportParticipantsCsv(eventId);
      await saveAndShareCsv(
        result.bytes,
        `participants-${eventId.slice(0, 8)}.csv`,
        'Export participants CSV',
      );
      if (result.truncated) {
        toast.warn(
          `Export capped at ${result.totalRows} total rows; the file contains the first chunk.`,
        );
      } else {
        toast.ok('Participants CSV ready to share.');
      }
    } catch (error) {
      toast.error(describeError(error, 'Could not export participants CSV.'));
    } finally {
      setExporting(false);
    }
  };

  const loading =
    registrationQuery.isLoading ||
    paymentQuery.isLoading ||
    attendanceQuery.isLoading ||
    committeeQuery.isLoading;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Reports</Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {eventQuery.data?.title ?? 'Event reports'}
          </Text>
        </View>
        {canExport ? (
          <Button
            label={exporting ? 'Exporting…' : 'Export CSV'}
            size="sm"
            icon="download-outline"
            loading={exporting}
            disabled={exporting}
            onPress={() => void exportCsv()}
          />
        ) : null}
      </View>

      {loading ? (
        <SkeletonDetail withHeader={false} />
      ) : !registration && !payment && !attendance && !committee ? (
        <Card>
          <EmptyState
            icon="bar-chart-outline"
            title="Reports unavailable"
            message="Could not load reports for this event. You may not have report access."
          />
        </Card>
      ) : (
        <>
          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="people-outline" size={18} color={colors.brandStrong} />
              <Text style={styles.cardTitle}>Registrations</Text>
            </View>
            {registration ? (
              <>
                <SummaryRow label="Total registrations" value={registration.total ?? 0} />
                <SummaryRow label="Registered count" value={registration.registeredCount ?? 0} />
                <SummaryRow label="Capacity" value={registration.capacity ?? '—'} />
                <StatusList data={registration.byStatus ?? {}} />
              </>
            ) : (
              <Text style={styles.unavailable}>Not available for your role.</Text>
            )}
          </Card>

          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="card-outline" size={18} color={colors.brandStrong} />
              <Text style={styles.cardTitle}>Payments</Text>
            </View>
            {payment ? (
              <>
                {payment.verifiedAmount !== null && payment.verifiedAmount !== undefined ? (
                  <SummaryRow
                    label="Verified amount"
                    value={formatCurrency(payment.verifiedAmount)}
                  />
                ) : null}
                <Text style={styles.listHeading}>Submissions</Text>
                <StatusList data={payment.submissions ?? {}} />
                {payment.decisions && Object.keys(payment.decisions).length > 0 ? (
                  <>
                    <Text style={styles.listHeading}>Decisions</Text>
                    <StatusList data={payment.decisions} />
                  </>
                ) : null}
              </>
            ) : (
              <Text style={styles.unavailable}>Not available for your role.</Text>
            )}
          </Card>

          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="checkmark-done-outline" size={18} color={colors.brandStrong} />
              <Text style={styles.cardTitle}>Attendance</Text>
            </View>
            {attendance ? (
              <>
                <SummaryRow
                  label="Confirmed registrations"
                  value={attendance.confirmedRegistrations ?? 0}
                />
                <SummaryRow label="Checked in" value={attendance.attended ?? 0} />
                <SummaryRow
                  label="Attendance"
                  value={`${attendance.attendancePercentage ?? 0}%`}
                />
                <StatusList data={attendance.byMethod ?? {}} />
              </>
            ) : (
              <Text style={styles.unavailable}>Not available for your role.</Text>
            )}
          </Card>

          <Card style={styles.card}>
            <View style={styles.cardHeader}>
              <Ionicons name="people-circle-outline" size={18} color={colors.brandStrong} />
              <Text style={styles.cardTitle}>Committees & tasks</Text>
            </View>
            {committee ? (
              <>
                <SummaryRow label="Committees" value={committee.committees ?? 0} />
                <SummaryRow label="Total tasks" value={committee.totalTasks ?? 0} />
                <StatusList data={committee.byStatus ?? {}} />
              </>
            ) : (
              <Text style={styles.unavailable}>Not available for your role.</Text>
            )}
          </Card>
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
  card: { gap: spacing.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 14.5, fontWeight: '700', color: colors.ink },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  summaryKey: { fontSize: 12, color: colors.ink3 },
  summaryValue: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  listHeading: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.brandStrong,
    marginTop: 4,
  },
  statusList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.surface2,
  },
  statusLabel: { fontSize: 10.5, color: colors.ink3, fontWeight: '600' },
  statusValue: { fontSize: 11, color: colors.ink, fontWeight: '800' },
  unavailable: { fontSize: 12, color: colors.ink3, paddingVertical: 4 },
});
