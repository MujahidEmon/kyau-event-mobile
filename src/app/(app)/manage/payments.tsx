import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, paymentsApi, ticketsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { ReportPdfButton } from '@/components/reports/ReportPdfButton';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChipSelect } from '@/components/ui/ChipSelect';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { GlassModal } from '@/components/ui/GlassModal';
import { PressableScale } from '@/components/ui/PressableScale';
import { Screen } from '@/components/ui/Screen';
import { SelectField } from '@/components/ui/SelectField';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { StaffEventPicker } from '@/components/staff/StaffEventPicker';
import { LoadMore } from '@/components/ui/LoadMore';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { mergePages, nextPageParam } from '@/lib/pages';
import { paymentNoteText } from '@/lib/payment';
import { colors, fonts, glass, radii, spacing } from '@/theme';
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

const METHOD_FILTERS = [
  { value: '', label: 'Any method' },
  { value: 'BKASH', label: 'bKash' },
  { value: 'NAGAD', label: 'Nagad' },
  { value: 'ROCKET', label: 'Rocket' },
  { value: 'OTHER_MFS', label: 'Other MFS' },
  { value: 'BANK', label: 'Bank' },
];

const methodLabel = (method: string) =>
  METHOD_FILTERS.find((item) => item.value === method)?.label ?? titleCase(method);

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
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { canForEvent, refreshMe } = useAuth();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('');
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim());
  const [sendingTicketId, setSendingTicketId] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [methodModal, setMethodModal] = useState<{ open: boolean; account: any | null }>({
    open: false,
    account: null,
  });

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(eventId),
  });
  const configQuery = useQuery({
    queryKey: ['payment-config', eventId],
    queryFn: () => paymentsApi.config(eventId),
    retry: false,
  });
  const departmentId = eventQuery.data?.departmentId ?? null;
  // Same rule as the server: setting the fee does not include reading the
  // payments. Only the event's payment staff and the Super Admin can.
  const canRead = canForEvent('payment:read_assigned', eventId, departmentId);
  const canAssignStaff = canForEvent('event:assign_staff', eventId, departmentId);
  const submissionsQuery = useInfiniteQuery({
    queryKey: ['submissions', eventId, statusFilter, methodFilter, query],
    initialPageParam: 1,
    getNextPageParam: nextPageParam,
    queryFn: ({ pageParam }) =>
      paymentsApi.submissionsForEvent(eventId, {
        page: pageParam,
        limit: 50,
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(methodFilter ? { method: methodFilter } : {}),
        ...(query ? { q: query } : {}),
      }),
    enabled: canRead,
    placeholderData: keepPreviousData,
  });

  const canConfigure = canForEvent('payment:configure', eventId, departmentId);
  const canVerify = canForEvent('payment:verify', eventId, departmentId);
  const canSendTicket =
    canForEvent('event:update', eventId, departmentId) ||
    canVerify ||
    canForEvent('registration:approve', eventId, departmentId);
  const config = configQuery.data ?? null;
  const submissions: PaymentSubmission[] = mergePages(submissionsQuery.data?.pages);
  const total = submissionsQuery.data?.pages[0]?.meta?.total ?? submissions.length;
  const filtered = Boolean(query || statusFilter !== 'ALL' || methodFilter);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setMethodFilter('');
  };

  const refreshPayments = () => {
    void configQuery.refetch();
    if (canRead) void submissionsQuery.refetch();
    void eventQuery.refetch();
    void queryClient.invalidateQueries({ queryKey: ['payment-config', eventId] });
  };

  const sendTicket = useMutation({
    mutationFn: (registrationId: string) => ticketsApi.sendEmail(registrationId),
    onMutate: (registrationId) => setSendingTicketId(registrationId),
    onSuccess: (result) => {
      if (!result.queued) {
        toast.error(
          result.lastError ??
            'Ticket email could not be queued. Make sure the registration is confirmed.',
        );
      } else if (result.providerConfigured === false) {
        toast.warn('Ticket queued, but no email provider is configured on the server.');
      } else if (result.status === 'SENT') {
        toast.ok('Ticket email sent.');
      } else if (result.status === 'FAILED') {
        toast.error(result.lastError ?? 'Ticket email failed to send.');
      } else {
        toast.ok('Ticket email queued for delivery.');
      }
    },
    onError: (error) =>
      toast.error('Could not send the ticket email. ' + describeError(error)),
    onSettled: () => setSendingTicketId(null),
  });

  const bulkVerify = useMutation({
    mutationFn: () =>
      paymentsApi.bulkVerify(eventId, { allPending: true, approvePending: true }),
    onSuccess: (data) => {
      if (data.failed > 0) {
        toast.warn(
          `Verified ${data.verified} of ${data.total}. ${data.failed} could not be verified.`,
        );
      } else if (data.confirmed > 0) {
        toast.ok(
          `Verified ${data.verified} payment${data.verified === 1 ? '' : 's'}. ${data.confirmed} confirmed — tickets issued and emails queued.`,
        );
      } else {
        toast.ok(`Verified ${data.verified} payment${data.verified === 1 ? '' : 's'}.`);
      }
      void submissionsQuery.refetch();
      void configQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ['submissions', eventId] });
      void queryClient.invalidateQueries({ queryKey: ['registrations'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) =>
      toast.error('Could not verify all payments. ' + describeError(error)),
  });

  const askBulkVerify = async () => {
    if (bulkVerify.isPending) return;
    const confirmed = await confirm({
      title: 'Verify all pending payments',
      message:
        'Verify every SUBMITTED and UNDER_REVIEW payment for this event? Pending registrations will be approved, tickets issued, and ticket emails queued.',
      confirmLabel: 'Verify all',
      icon: 'checkmark-done-outline',
    });
    if (!confirmed) return;
    bulkVerify.mutate();
  };

  const deleteMethod = async (method: any) => {
    if (!config?.id || !method?.id) return;
    const confirmed = await confirm({
      title: 'Remove method account',
      message: `Remove the ${methodLabel(method.method)} receiver account?`,
      confirmLabel: 'Remove',
      danger: true,
      icon: 'trash-outline',
    });
    if (!confirmed) return;
    try {
      await paymentsApi.deleteMethodAccount(config.id, method.id);
      toast.ok('Method account removed.');
      await configQuery.refetch();
    } catch (error) {
      toast.error(describeError(error, 'Could not remove the method account.'));
    }
  };

  return (
    <Screen
      refreshing={submissionsQuery.isRefetching || eventQuery.isRefetching}
      onRefresh={() => {
        // Picks up a payment role that was assigned a moment ago.
        void refreshMe().catch(() => null);
        if (canRead) void submissionsQuery.refetch();
        void configQuery.refetch();
        void eventQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Payments</Text>
        </View>
        {submissionsQuery.data ? (
          <Badge
            label={`${total} ${filtered ? 'found' : total === 1 ? 'submission' : 'submissions'}`}
            tone="quiet"
            dot={false}
          />
        ) : null}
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
                    <Pressable
                      key={method.id}
                      style={styles.methodRow}
                      disabled={!canConfigure}
                      onPress={() => setMethodModal({ open: true, account: method })}
                    >
                      <Text style={styles.methodName}>
                        {methodLabel(method.method)}
                        {method.isEnabled === false ? ' (disabled)' : ''}
                      </Text>
                      <Text style={styles.methodAccount} numberOfLines={1}>
                        {method.receiverAccount ?? '—'}
                      </Text>
                      {canConfigure ? (
                        <Pressable
                          onPress={() => void deleteMethod(method)}
                          hitSlop={8}
                          accessibilityLabel={`Remove ${method.method}`}
                        >
                          <Ionicons name="trash-outline" size={16} color={colors.badInk} />
                        </Pressable>
                      ) : null}
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <Text style={styles.freeNote}>No payment is required for this event.</Text>
          )}
          {canConfigure ? (
            <View style={styles.configActions}>
              <Button
                label="Edit config"
                size="sm"
                variant="secondary"
                icon="create-outline"
                style={styles.configAction}
                onPress={() => setConfigOpen(true)}
              />
              <Button
                label="Add method"
                size="sm"
                variant="secondary"
                icon="add-outline"
                style={styles.configAction}
                onPress={() => setMethodModal({ open: true, account: null })}
              />
            </View>
          ) : null}
        </Card>
      ) : !configQuery.isLoading && !config && canConfigure ? (
        <Card style={styles.configCard}>
          <Text style={styles.configTitle}>Payment configuration</Text>
          <Text style={styles.freeNote}>No payment configuration exists for this event yet.</Text>
          <Button
            label="Configure payments"
            icon="settings-outline"
            fullWidth
            onPress={() => setConfigOpen(true)}
          />
        </Card>
      ) : null}

      <ReportPdfButton
        kind="payments"
        eventId={eventId}
        departmentId={departmentId}
        label="Download payments PDF"
      />

      {canRead ? (
        <View style={styles.filters}>
          <TextField
            placeholder="Search name, email or student ID"
            icon="search-outline"
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
            returnKeyType="search"
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.chipScroll}
            contentContainerStyle={styles.chipRow}
          >
            {STATUS_FILTERS.map((item) => {
              const active = statusFilter === item.key;
              return (
                <PressableScale
                  key={item.key}
                  pressedScale={0.94}
                  onPress={() => setStatusFilter(item.key)}
                  style={[styles.chip, active && styles.chipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {item.label}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
          <SelectField
            icon="card-outline"
            modalTitle="Payment method"
            value={methodFilter}
            options={METHOD_FILTERS}
            onChange={setMethodFilter}
          />
          {canVerify ? (
            <Button
              label={bulkVerify.isPending ? 'Verifying all…' : 'Verify all pending'}
              icon="checkmark-done-outline"
              size="sm"
              variant="secondary"
              fullWidth
              loading={bulkVerify.isPending}
              disabled={bulkVerify.isPending}
              onPress={() => void askBulkVerify()}
            />
          ) : null}
        </View>
      ) : null}

      {eventQuery.isLoading || submissionsQuery.isLoading ? (
        <SkeletonList rows={4} />
      ) : !canRead && eventQuery.isError ? (
        <Card>
          <ErrorState
            message={describeError(eventQuery.error, 'Could not load this event.')}
            onRetry={() => void eventQuery.refetch()}
          />
        </Card>
      ) : !canRead ? (
        <Card>
          <EmptyState
            icon="shield-checkmark-outline"
            title="Payments need a payment verifier"
            message={
              canAssignStaff
                ? 'You can set the fee, but only the payment verifier of this event can see and approve payments. Assign another person as Payment verifier.'
                : 'Only the payment verifier of this event can see and approve payments. Ask the event organizer to assign one.'
            }
            actionLabel={canAssignStaff ? 'Assign payment verifier' : undefined}
            onAction={
              canAssignStaff
                ? () => router.push(`/manage/event/${eventId}/assignments` as never)
                : undefined
            }
          />
        </Card>
      ) : submissionsQuery.isError ? (
        <Card>
          <ErrorState
            title="Could not load payments"
            message={describeError(submissionsQuery.error, 'Check your connection and try again.')}
            onRetry={() => void submissionsQuery.refetch()}
          />
        </Card>
      ) : submissions.length === 0 ? (
        <Card>
          <EmptyState
            icon="card-outline"
            title={filtered ? 'No payments match' : 'No payments yet'}
            message={
              filtered
                ? 'Try a different filter or search.'
                : 'Payments will appear here after participants submit them.'
            }
            actionLabel={filtered ? 'Clear filters' : undefined}
            onAction={filtered ? clearFilters : undefined}
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {submissions.map((submission) => {
            const participant = submission.registration?.user;
            const note = paymentNoteText(submission);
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
                    <Text style={styles.methodBadge}>{methodLabel(submission.method)}</Text>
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
                  <View style={styles.cardActions}>
                    {submission.status === 'VERIFIED' &&
                    submission.registration?.status === 'CONFIRMED' &&
                    canSendTicket ? (
                      <Button
                        label={sendingTicketId === submission.registrationId ? 'Sending…' : 'Send Ticket'}
                        size="sm"
                        variant="secondary"
                        icon="send-outline"
                        loading={sendingTicketId === submission.registrationId}
                        disabled={sendingTicketId === submission.registrationId}
                        onPress={() => sendTicket.mutate(submission.registrationId)}
                      />
                    ) : null}
                    <Button
                      label="Review"
                      size="sm"
                      icon="eye-outline"
                      onPress={() => router.push(`/submission/${submission.id}` as never)}
                    />
                  </View>
                </View>
              </Card>
            );
          })}
          <LoadMore
            shown={submissions.length}
            total={total}
            query={submissionsQuery}
          />
        </View>
      )}

      {configOpen ? (
        <PaymentConfigModal
          eventId={eventId}
          initial={config}
          onClose={() => setConfigOpen(false)}
          onSaved={() => {
            setConfigOpen(false);
            refreshPayments();
          }}
        />
      ) : null}

      {methodModal.open ? (
        <MethodAccountModal
          key={methodModal.account?.id ?? 'new-account'}
          eventId={eventId}
          account={methodModal.account}
          onClose={() => setMethodModal({ open: false, account: null })}
          onSaved={() => {
            setMethodModal({ open: false, account: null });
            void configQuery.refetch();
          }}
        />
      ) : null}
    </Screen>
  );
}

const PAYMENT_METHODS = ['BKASH', 'NAGAD', 'ROCKET', 'OTHER_MFS', 'BANK'];
const ACCOUNT_TYPES = ['PERSONAL', 'MERCHANT', 'AGENT', 'BANK_ACCOUNT'];

function PaymentConfigModal({
  eventId,
  initial,
  onClose,
  onSaved,
}: {
  eventId: string;
  initial: any | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [isPaid, setIsPaid] = useState(Boolean(initial?.isPaid));
  const [feeAmount, setFeeAmount] = useState(
    initial?.isPaid ? String(initial?.feeAmount ?? '') : '',
  );
  const [proofRequired, setProofRequired] = useState(initial?.proofRequired ?? true);
  const [deadline, setDeadline] = useState<Date | null>(
    initial?.paymentDeadline ? new Date(initial.paymentDeadline) : null,
  );
  const [instructions, setInstructions] = useState(initial?.instructions ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    const fee = isPaid ? Number(feeAmount) : 0;
    if (isPaid && (!Number.isFinite(fee) || fee <= 0)) {
      setError('A paid event needs a fee greater than 0.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await paymentsApi.saveConfig(eventId, {
        isPaid,
        feeAmount: fee,
        proofRequired,
        ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
        ...(deadline ? { paymentDeadline: deadline.toISOString() } : {}),
      });
      toast.ok('Payment configuration saved.');
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not save payment configuration.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="wallet-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>Payment configuration</Text>
          <Text style={styles.modalSub}>Free events waive payment for every registration.</Text>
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
        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={styles.switchLabel}>Paid event</Text>
            <Text style={styles.switchHelp}>Participants submit manual payment details.</Text>
          </View>
          <Switch
            value={isPaid}
            onValueChange={setIsPaid}
            trackColor={{ false: colors.line2, true: colors.brand }}
            thumbColor="#FFFFFF"
          />
        </View>
        {isPaid ? (
          <>
            <TextField
              label="Registration fee (BDT) *"
              value={feeAmount}
              onChangeText={setFeeAmount}
              keyboardType="numeric"
              placeholder="200"
            />
            <DateTimeField
              label="Payment deadline (optional)"
              value={deadline}
              onChange={setDeadline}
            />
            <View style={styles.switchRow}>
              <View style={styles.switchCopy}>
                <Text style={styles.switchLabel}>Require payment proof</Text>
                <Text style={styles.switchHelp}>Participants upload a screenshot or PDF.</Text>
              </View>
              <Switch
                value={proofRequired}
                onValueChange={setProofRequired}
                trackColor={{ false: colors.line2, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>
            <TextField
              label="Payment instructions"
              value={instructions}
              onChangeText={setInstructions}
              multiline
              placeholder="Explain how participants should pay."
            />
          </>
        ) : null}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label="Save payment configuration"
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

function MethodAccountModal({
  eventId,
  account,
  onClose,
  onSaved,
}: {
  eventId: string;
  account: any | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const editing = Boolean(account?.id);
  const [method, setMethod] = useState(account?.method ?? 'BKASH');
  const [receiverAccount, setReceiverAccount] = useState(account?.receiverAccount ?? '');
  const [accountType, setAccountType] = useState(account?.accountType ?? 'PERSONAL');
  const [instructions, setInstructions] = useState(account?.instructions ?? '');
  const [isEnabled, setIsEnabled] = useState(account?.isEnabled !== false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (receiverAccount.trim().length < 4) {
      setError('Receiver account must be at least 4 characters.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await paymentsApi.upsertMethodAccount(eventId, {
        method,
        receiverAccount: receiverAccount.trim(),
        accountType,
        isEnabled,
        ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
      });
      toast.ok('Method account saved.');
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not save the method account.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="card-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>{editing ? 'Edit method account' : 'Add method account'}</Text>
          <Text style={styles.modalSub}>Shown to participants during payment.</Text>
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
        <ChipSelect
          label="Payment method"
          value={method}
          onChange={setMethod}
          options={PAYMENT_METHODS.map((value) => ({ value, label: methodLabel(value) }))}
        />
        <TextField
          label="Receiver account *"
          value={receiverAccount}
          onChangeText={setReceiverAccount}
          placeholder="e.g. 017XXXXXXXX"
        />
        <ChipSelect
          label="Account type"
          value={accountType}
          onChange={setAccountType}
          options={ACCOUNT_TYPES.map((value) => ({ value, label: titleCase(value) }))}
        />
        <TextField
          label="Instructions"
          value={instructions}
          onChangeText={setInstructions}
          multiline
          placeholder="Optional note shown with this account"
        />
        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={styles.switchLabel}>Enabled</Text>
            <Text style={styles.switchHelp}>Disabled methods are hidden from participants.</Text>
          </View>
          <Switch
            value={isEnabled}
            onValueChange={setIsEnabled}
            trackColor={{ false: colors.line2, true: colors.brand }}
            thumbColor="#FFFFFF"
          />
        </View>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label="Save method account"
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
    backgroundColor: colors.surface,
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
  configActions: { flexDirection: 'row', gap: spacing.sm, marginTop: 2 },
  configAction: { flex: 1 },
  errorText: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchCopy: { flex: 1, minWidth: 0, gap: 2 },
  switchLabel: { fontSize: 12.5, fontWeight: '700', color: colors.ink2 },
  switchHelp: { fontSize: 11, lineHeight: 15.5, color: colors.ink3 },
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
  freeNote: { fontSize: 12, color: colors.ink3 },
  filters: { gap: spacing.md },
  chipScroll: { marginHorizontal: -spacing.lg },
  chipRow: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: 2 },
  chip: {
    height: 36,
    paddingHorizontal: 15,
    borderRadius: radii.pill,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.ink2 },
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
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  time: { fontSize: 10.5, color: colors.ink4 },
});
