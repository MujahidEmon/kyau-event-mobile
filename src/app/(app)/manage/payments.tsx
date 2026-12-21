import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, paymentsApi } from '@/api/endpoints';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { StaffEventPicker } from '@/components/staff/StaffEventPicker';
import { colors, fonts, radii, spacing } from '@/theme';
import {
  formatCurrency,
  formatDateTime,
  statusTone,
  titleCase,
} from '@/lib/format';
import type { PaymentSubmission } from '@/types/api';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'UNDER_REVIEW', label: 'Under review' },
  { key: 'VERIFIED', label: 'Verified' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'RESUBMISSION_REQUIRED', label: 'Resubmit' },
];

export default function ManagePaymentsScreen() {
  const { eventId } = useLocalSearchParams<{ eventId?: string }>();
  const id = Array.isArray(eventId) ? eventId[0] : eventId;
  const router = useRouter();
  const { canAny } = useAuth();

  if (
    !canAny([
      'payment:read_assigned',
      'payment:configure',
      'payment:verify',
      'payment:reject',
    ])
  ) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Payments are not available to you"
            message="Payment review and configuration require payment access for an event."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (!id) {
    return (
      <StaffEventPicker
        title="Payments"
        subtitle="Select an event to verify manual payments"
        icon="card-outline"
        anyPermissions={[
          'payment:read_assigned',
          'payment:configure',
          'payment:verify',
          'payment:reject',
        ]}
        onSelect={(event) => router.push(`/manage/payments?eventId=${event.id}` as never)}
      />
    );
  }

  return <EventPayments eventId={id} />;
}

function EventPayments({ eventId }: { eventId: string }) {
  const router = useRouter();
  const { canForEvent } = useAuth();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(eventId),
  });
  const configQuery = useQuery({
    queryKey: ['payment-config', eventId],
    queryFn: () => paymentsApi.config(eventId),
    retry: false,
  });
  const submissionsQuery = useQuery({
    queryKey: ['submissions', eventId, statusFilter, search],
    queryFn: () =>
      paymentsApi.submissionsForEvent(eventId, {
        limit: 50,
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(search.trim() ? { q: search.trim() } : {}),
      }),
  });

  const departmentId = eventQuery.data?.departmentId ?? null;
  const canReview =
    canForEvent('payment:read_assigned', eventId, departmentId) ||
    canForEvent('payment:verify', eventId, departmentId) ||
    canForEvent('payment:reject', eventId, departmentId) ||
    canForEvent('payment:configure', eventId, departmentId);

  const config = configQuery.data ?? null;
  const submissions: PaymentSubmission[] = submissionsQuery.data?.data ?? [];

  return (
    <Screen
      refreshing={submissionsQuery.isRefetching}
      onRefresh={() => {
        void submissionsQuery.refetch();
        void configQuery.refetch();
        void eventQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Payments</Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {eventQuery.data?.title ?? 'Payment submissions'}
          </Text>
        </View>
        <Badge
          label={`${submissionsQuery.data?.meta?.total ?? submissions.length} submissions`}
          tone="quiet"
          dot={false}
        />
      </View>

      {configQuery.isLoading ? null : config ? (
        <Card tone={config.isPaid ? 'brand' : 'surface2'} style={styles.configCard}>
          <View style={styles.configHeader}>
            <View style={styles.configTitleRow}>
              <Ionicons name="wallet-outline" size={18} color={colors.brandStrong} />
              <Text style={styles.configTitle}>Payment configuration</Text>
            </View>
            <Badge label={config.isPaid ? 'Paid event' : 'Free event'} tone={config.isPaid ? 'accent' : 'ok'} dot={false} />
          </View>
          {config.isPaid ? (
            <>
              <View style={styles.configGrid}>
                <View style={styles.configItem}>
                  <Text style={styles.configLabel}>Fee</Text>
                  <Text style={styles.configValue}>
                    {formatCurrency(config.feeAmount, config.currency ?? 'BDT')}
                  </Text>
                </View>
                <View style={styles.configItem}>
                  <Text style={styles.configLabel}>Proof</Text>
                  <Text style={styles.configValue}>
                    {config.proofRequired ? 'Required' : 'Optional'}
                  </Text>
                </View>
                <View style={styles.configItem}>
                  <Text style={styles.configLabel}>Deadline</Text>
                  <Text style={styles.configValue} numberOfLines={2}>
                    {config.paymentDeadline ? formatDateTime(config.paymentDeadline) : 'Not set'}
                  </Text>
                </View>
              </View>
              {config.instructions ? (
                <Text style={styles.configInstructions}>{config.instructions}</Text>
              ) : null}
              {config.methods && config.methods.length > 0 ? (
                <View style={styles.methodsList}>
                  {config.methods.map((method) => (
                    <View key={method.id} style={styles.methodRow}>
                      <Text style={styles.methodName}>
                        {titleCase(method.method)}
                        {method.isEnabled === false ? ' (disabled)' : ''}
                      </Text>
                      <Text style={styles.methodAccount} numberOfLines={1}>
                        {method.receiverAccount ?? '—'}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <Text style={styles.freeNote}>No payment is required for this event.</Text>
          )}
        </Card>
      ) : null}

      <TextField
        placeholder="Search participant name or email"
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

      {submissionsQuery.isLoading ? (
        <SkeletonList rows={4} />
      ) : submissionsQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load payment submissions."
            onRetry={() => void submissionsQuery.refetch()}
          />
        </Card>
      ) : submissions.length === 0 ? (
        <Card>
          <EmptyState
            icon="card-outline"
            title="No payment submissions"
            message={
              search || statusFilter !== 'ALL'
                ? 'Try a different filter or search.'
                : 'Manual payment submissions will appear here after participants submit them.'
            }
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {submissions.map((submission) => {
            const participant = submission.registration?.user;
            const note = submission.paymentInfo ?? submission.note ?? submission.reference;
            return (
              <Card key={submission.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.avatar}>
                    <Ionicons name="person-outline" size={19} color={colors.brandStrong} />
                  </View>
                  <View style={styles.identity}>
                    <Text style={styles.name} numberOfLines={1}>
                      {participant?.fullName ?? 'Participant'}
                    </Text>
                    <Text style={styles.contact} numberOfLines={1}>
                      {participant?.studentId ? `${participant.studentId} · ` : ''}
                      {participant?.email ?? ''}
                    </Text>
                  </View>
                  <Badge
                    label={titleCase(submission.status)}
                    tone={statusTone(submission.status)}
                  />
                </View>

                <View style={styles.amountRow}>
                  <Text style={styles.amount}>{formatCurrency(submission.amount)}</Text>
                  {submission.method ? (
                    <Text style={styles.methodBadge}>{titleCase(submission.method)}</Text>
                  ) : null}
                </View>

                {note ? (
                  <View style={styles.noteBox}>
                    <Text style={styles.noteLabel}>Payment note / TXID</Text>
                    <Text style={styles.noteText}>{note}</Text>
                  </View>
                ) : null}

                <View style={styles.cardFoot}>
                  <Text style={styles.time}>
                    {formatDateTime(submission.submittedAt ?? submission.createdAt)}
                  </Text>
                  {canReview ? (
                    <Button
                      label="Review"
                      size="sm"
                      icon="eye-outline"
                      onPress={() => router.push(`/submission/${submission.id}` as never)}
                    />
                  ) : null}
                </View>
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
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  configCard: { gap: spacing.sm },
  configHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  configTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 },
  configTitle: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.brandInk },
  configGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  configItem: {
    flexBasis: '30%',
    flexGrow: 1,
    backgroundColor: 'rgba(255,255,255,0.62)',
    borderRadius: radii.sm,
    padding: spacing.sm,
    gap: 2,
  },
  configLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.ink3,
  },
  configValue: { fontSize: 11.5, fontWeight: '700', color: colors.ink },
  configInstructions: { fontSize: 12, lineHeight: 18, color: colors.ink2 },
  methodsList: { gap: 5 },
  methodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  methodName: { fontSize: 11.5, fontWeight: '700', color: colors.ink2 },
  methodAccount: { flex: 1, textAlign: 'right', fontSize: 11.5, color: colors.ink3 },
  freeNote: { fontSize: 12, color: colors.ink3 },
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
  card: { gap: spacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  contact: { fontSize: 11, color: colors.ink3 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  amount: { fontFamily: fonts.bold, fontSize: 17, fontWeight: '800', color: colors.ink },
  methodBadge: {
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.ink2,
    backgroundColor: colors.surface3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  noteBox: {
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 2,
  },
  noteLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  noteText: { fontSize: 12, lineHeight: 17.5, color: colors.ink2 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  time: { fontSize: 10.5, color: colors.ink4 },
});
