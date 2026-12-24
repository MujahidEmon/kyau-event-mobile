import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { certificatesApi, eventsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { GlassModal } from '@/components/ui/GlassModal';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { Screen } from '@/components/ui/Screen';
import { ErrorState } from '@/components/ui/States';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { isHodAccount, isSuperAdminUser } from '@/permissions';
import {
  formatCurrency,
  formatDateTime,
  statusTone,
  titleCase,
} from '@/lib/format';

type ReasonAction = 'cancel' | 'hod_reject' | 'reject' | null;

const AWAITING_FINAL_APPROVAL = ['PENDING_SUPER_ADMIN_APPROVAL', 'SUBMITTED'];

const EDITABLE = [
  'DRAFT',
  'REJECTED',
  'PENDING_HOD_APPROVAL',
  'PENDING_SUPER_ADMIN_APPROVAL',
  'APPROVED',
  'PUBLISHED',
];
const CANCELLABLE = [
  'DRAFT',
  'SUBMITTED',
  'PENDING_HOD_APPROVAL',
  'PENDING_SUPER_ADMIN_APPROVAL',
  'APPROVED',
  'PUBLISHED',
];

function MetaRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.metaRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.metaKey}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

export default function ManageEventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { me, canForEvent, canAnyForEvent } = useAuth();

  const [processingAction, setProcessingAction] = useState<string | null>(null);
  const [reasonAction, setReasonAction] = useState<ReasonAction>(null);
  const [sendingCertificates, setSendingCertificates] = useState(false);
  const [windowOpen, setWindowOpen] = useState(false);
  const [windowOpenAt, setWindowOpenAt] = useState<Date | null>(null);
  const [windowCloseAt, setWindowCloseAt] = useState<Date | null>(null);
  const [windowError, setWindowError] = useState<string | null>(null);
  const [savingWindow, setSavingWindow] = useState(false);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });
  const historyQuery = useQuery({
    queryKey: ['event-history', eventId],
    queryFn: () => eventsApi.statusHistory(String(eventId), { limit: 50 }),
    enabled: Boolean(eventId),
  });

  const certEvent = eventQuery.data;
  const canSendCertificate = Boolean(
    certEvent &&
      me?.id &&
      certEvent.createdById === me.id &&
      certEvent.status === 'COMPLETED' &&
      certEvent.certificateConfig?.enabled &&
      canForEvent('certificate:issue', certEvent.id, certEvent.departmentId ?? null),
  );
  const eligibleQuery = useQuery({
    queryKey: ['certificate-eligible', eventId],
    queryFn: () => certificatesApi.listEligible(String(eventId), { limit: 100 }),
    enabled: Boolean(eventId) && canSendCertificate,
  });

  const event = eventQuery.data;
  const status = event?.status ?? '';
  const departmentId = event?.departmentId ?? null;

  const canEdit = Boolean(
    event && EDITABLE.includes(status) && canForEvent('event:update', eventId, departmentId),
  );
  const canSubmit = Boolean(
    event &&
      ['DRAFT', 'REJECTED'].includes(status) &&
      canForEvent('event:submit', eventId, departmentId),
  );
  const canHodApprove = Boolean(
    event &&
      status === 'PENDING_HOD_APPROVAL' &&
      isHodAccount(me) &&
      event.createdById !== me?.id &&
      canForEvent('event:hod_approve', eventId, departmentId),
  );
  const canHodReject = Boolean(
    event &&
      status === 'PENDING_HOD_APPROVAL' &&
      isHodAccount(me) &&
      event.createdById !== me?.id &&
      canForEvent('event:hod_reject', eventId, departmentId),
  );
  const awaitingMyFinalDecision = Boolean(
    event && AWAITING_FINAL_APPROVAL.includes(status) && event.createdById !== me?.id,
  );
  const canFinalApprove =
    awaitingMyFinalDecision && canForEvent('event:approve', eventId, departmentId);
  const canFinalReject =
    awaitingMyFinalDecision && canForEvent('event:reject', eventId, departmentId);
  const canPublish = Boolean(
    event && status === 'APPROVED' && canForEvent('event:publish', eventId, departmentId),
  );
  const canComplete = Boolean(
    event &&
      status === 'PUBLISHED' &&
      canForEvent('event:complete', eventId, departmentId),
  );
  const canArchive = Boolean(
    event &&
      ['COMPLETED', 'CANCELLED'].includes(status) &&
      canForEvent('event:archive', eventId, departmentId),
  );
  const canCancel = Boolean(
    event &&
      CANCELLABLE.includes(status) &&
      canForEvent('event:cancel', eventId, departmentId),
  );

  if (eventQuery.isLoading) {
    return (
      <Screen>
        <SkeletonDetail />
      </Screen>
    );
  }

  if (eventQuery.isError || !event) {
    return (
      <Screen>
        <ErrorState
          title="Event unavailable"
          message="Could not load this event or you do not have access."
          onRetry={() => void eventQuery.refetch()}
        />
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const invalidate = async () => {
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['approvals'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    await Promise.all([eventQuery.refetch(), historyQuery.refetch()]);
  };

  const runAction = async (
    action: string,
    fn: () => Promise<unknown>,
    successMessage: string,
  ) => {
    if (processingAction) return;
    setProcessingAction(action);
    try {
      await fn();
      toast.ok(successMessage);
      await invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Event action failed.'));
      await eventQuery.refetch();
    } finally {
      setProcessingAction(null);
    }
  };

  const confirmReason = async (reason: string) => {
    if (!reasonAction || processingAction) return;
    const action = reasonAction;
    setProcessingAction(action);
    try {
      if (action === 'hod_reject') {
        await eventsApi.hodReject(event.id, reason);
        toast.ok('Event rejected by HOD.');
      } else if (action === 'reject') {
        await eventsApi.reject(event.id, reason);
        toast.ok('Event rejected.');
      } else {
        await eventsApi.cancel(event.id, reason);
        toast.ok('Event cancelled.');
      }
      setReasonAction(null);
      await invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not complete the action.'));
      await eventQuery.refetch();
    } finally {
      setProcessingAction(null);
    }
  };

  const eligibleAttendees = (eligibleQuery.data?.data ?? []) as {
    registrationId: string;
    alreadyIssued: boolean;
  }[];
  const pendingCertificates = eligibleAttendees.filter((row) => !row.alreadyIssued);
  const certifiedCount = eligibleAttendees.length - pendingCertificates.length;

  const sendCertificates = async () => {
    if (sendingCertificates) return;
    const confirmed = await confirm({
      title: 'Send certificate',
      message:
        pendingCertificates.length > 0
          ? `Email a PDF certificate to ${pendingCertificates.length} attendee${pendingCertificates.length === 1 ? '' : 's'} who attended "${event.title}"?`
          : `Email a PDF certificate to every attendee who was present at "${event.title}"?`,
      confirmLabel: 'Send certificate',
      cancelLabel: 'Cancel',
      icon: 'ribbon-outline',
    });
    if (!confirmed) return;
    setSendingCertificates(true);
    try {
      const result = await certificatesApi.bulkIssue(event.id);
      const issued = Number(result?.issued ?? 0);
      toast.ok(
        issued > 0
          ? `Sent ${issued} certificate${issued === 1 ? '' : 's'} to attendees.`
          : 'All attendees already have their certificates.',
      );
      void queryClient.invalidateQueries({ queryKey: ['certificates', eventId] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      await eligibleQuery.refetch();
    } catch (error) {
      toast.error(describeError(error, 'Could not send certificates.'));
    } finally {
      setSendingCertificates(false);
    }
  };

  const approveAndPublish = async () => {
    if (processingAction) return;
    const confirmed = await confirm({
      title: 'Approve & publish',
      message: `Approve "${event.title}"? It will be published immediately and visible to participants. Any linked managed venue will be booked automatically.`,
      confirmLabel: 'Approve & publish',
      cancelLabel: 'Cancel',
      icon: 'shield-checkmark-outline',
    });
    if (!confirmed) return;
    await runAction(
      'approve',
      () => eventsApi.approve(event.id),
      'Event approved and published.',
    );
  };

  const saveRegistrationWindow = async () => {
    if (savingWindow) return;
    if (!windowCloseAt) {
      setWindowError('Registration close time is required.');
      return;
    }
    if (windowOpenAt && windowCloseAt.getTime() <= windowOpenAt.getTime()) {
      setWindowError('Registration must close after it opens.');
      return;
    }
    setWindowError(null);
    setSavingWindow(true);
    try {
      await eventsApi.updateRegistrationWindow(event.id, {
        ...(windowOpenAt ? { registrationOpenAt: windowOpenAt.toISOString() } : {}),
        registrationCloseAt: windowCloseAt.toISOString(),
      });
      toast.ok('Registration window updated.');
      setWindowOpen(false);
      await invalidate();
    } catch (error) {
      setWindowError(describeError(error, 'Could not update the registration window.'));
    } finally {
      setSavingWindow(false);
    }
  };

  const hasLifecycleActions =
    canSubmit ||
    canHodApprove ||
    canHodReject ||
    canFinalApprove ||
    canFinalReject ||
    canPublish ||
    canComplete ||
    canArchive ||
    canCancel;

  const isTourEvent =
    event.category?.slug === 'department-tour' || event.category?.name === 'Department Tour';

  const links = [
    {
      key: 'registrations',
      label: 'Registrations',
      icon: 'people-outline' as const,
      route: `/manage/registrations?eventId=${event.id}`,
      allowed: canAnyForEvent(
        ['registration:read_dept', 'registration:read_assigned', 'registration:approve'],
        event.id,
        departmentId,
      ),
    },
    {
      key: 'assignments',
      label: 'Assign event roles',
      icon: 'people-circle-outline' as const,
      route: `/manage/event/${event.id}/assignments`,
      allowed: canAnyForEvent(['event:assign_staff', 'volunteer:manage'], event.id, departmentId),
    },
    {
      key: 'payments',
      label: 'Payments',
      icon: 'card-outline' as const,
      route: `/manage/payments?eventId=${event.id}`,
      allowed: canAnyForEvent(
        ['payment:read_assigned', 'payment:configure', 'payment:verify'],
        event.id,
        departmentId,
      ),
    },
    {
      key: 'checkin',
      label: 'Check-in scanner',
      icon: 'scan-outline' as const,
      route: `/manage/checkin?eventId=${event.id}`,
      allowed: canAnyForEvent(
        ['attendance:checkin', 'attendance:manual_checkin'],
        event.id,
        departmentId,
      ),
    },
    {
      key: 'reports',
      label: 'Reports',
      icon: 'bar-chart-outline' as const,
      route: `/manage/reports?eventId=${event.id}`,
      allowed: canAnyForEvent(
        ['report:read_assigned', 'report:read_dept'],
        event.id,
        departmentId,
      ),
    },
    {
      key: 'certificates',
      label: 'Certificates',
      icon: 'ribbon-outline' as const,
      route: `/manage/certificates?eventId=${event.id}`,
      allowed: canAnyForEvent(
        ['certificate:issue', 'certificate:revoke'],
        event.id,
        departmentId,
      ),
    },
    {
      key: 'content',
      label: 'Sessions, speakers & announcements',
      icon: 'megaphone-outline' as const,
      route: `/manage/event/${event.id}/content`,
      allowed: canAnyForEvent(
        ['event:update', 'event:read_assigned', 'event:read_dept', 'event:read_any'],
        event.id,
        departmentId,
      ),
    },
    {
      key: 'form',
      label: 'Registration form',
      icon: 'list-outline' as const,
      route: `/manage/event/${event.id}/form`,
      allowed: canAnyForEvent(['event:update'], event.id, departmentId),
    },
    {
      key: 'attendance',
      label: 'Attendance roster',
      icon: 'checkmark-done-outline' as const,
      route: `/manage/event/${event.id}/attendance`,
      allowed: canAnyForEvent(
        [
          'attendance:read_assigned',
          'attendance:manual_checkin',
          'attendance:correct',
          'attendance:checkin',
        ],
        event.id,
        departmentId,
      ),
    },
    {
      key: 'committees',
      label: 'Committees & tasks',
      icon: 'people-circle-outline' as const,
      route: `/manage/event/${event.id}/committees`,
      allowed: canAnyForEvent(
        [
          'committee:read_assigned',
          'committee:manage',
          'committee:manage_tasks',
          'committee:update_own_task',
        ],
        event.id,
        departmentId,
      ),
    },
    {
      key: 'feedback',
      label: 'Feedback & summary',
      icon: 'chatbubble-ellipses-outline' as const,
      route: `/manage/event/${event.id}/feedback`,
      allowed: canAnyForEvent(
        ['feedback:read_summary', 'event:update'],
        event.id,
        departmentId,
      ),
    },
    ...(isTourEvent
      ? [
          {
            key: 'tour',
            label: 'Tour planning',
            icon: 'map-outline' as const,
            route: `/manage/event/${event.id}/tour`,
            allowed: canAnyForEvent(
              ['event:read_dept', 'event:read_assigned', 'event:read_any', 'event:update'],
              event.id,
              departmentId,
            ),
          },
        ]
      : []),
  ].filter((item) => item.allowed);

  const history = historyQuery.data?.data ?? [];
  const payment = event.paymentConfig ?? null;

  return (
    <Screen
      refreshing={eventQuery.isRefetching}
      onRefresh={() => {
        void eventQuery.refetch();
        void historyQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Manage event</Text>
        </View>
        {canEdit ? (
          <Button
            label="Edit"
            size="sm"
            icon="create-outline"
            variant="secondary"
            onPress={() => router.push(`/manage/event/${event.id}/edit` as never)}
          />
        ) : null}
      </View>

      <Card style={styles.card}>
        <View style={styles.badgeRow}>
          <Badge label={titleCase(event.status)} tone={statusTone(event.status)} />
          {event.visibility ? (
            <Badge label={titleCase(event.visibility)} tone="quiet" dot={false} />
          ) : null}
          {event.category?.name ? (
            <Badge label={event.category.name} tone="info" dot={false} />
          ) : null}
        </View>
        <Text style={styles.title}>{event.title}</Text>
        {event.description ? (
          <Text style={styles.description}>{event.description}</Text>
        ) : null}
        <View style={styles.metaBlock}>
          <MetaRow label="Starts" value={formatDateTime(event.startAt)} />
          <MetaRow label="Ends" value={formatDateTime(event.endAt)} />
          <MetaRow
            label="Registration opens"
            value={formatDateTime(event.registrationOpenAt)}
          />
          <MetaRow
            label="Registration closes"
            value={formatDateTime(event.registrationCloseAt)}
          />
          <MetaRow
            label="Venue"
            value={
              event.venueRef?.name
                ? `${event.venueRef.name}${event.venueRef.location ? ` · ${event.venueRef.location}` : ''}`
                : event.venue ?? 'To be announced'
            }
          />
          <MetaRow
            label="Department"
            value={
              event.department ? `${event.department.code} · ${event.department.name}` : '—'
            }
          />
          <MetaRow
            label="Capacity"
            value={`${event.registeredCount ?? 0} / ${event.capacity ?? '—'}`}
          />
          <MetaRow
            label="Approval required"
            value={event.requiresApproval ? 'Yes' : 'No'}
          />
          <MetaRow
            label="Payment"
            value={
              payment?.isPaid
                ? formatCurrency(payment.feeAmount, payment.currency ?? 'BDT')
                : 'Free event'
            }
            last
          />
        </View>
      </Card>

      {hasLifecycleActions ? (
        <Card style={styles.card}>
          <Text style={styles.sectionHeading}>Lifecycle actions</Text>
          {canEdit ? (
            <Button
              label="Edit event details"
              variant="secondary"
              icon="create-outline"
              fullWidth
              onPress={() => router.push(`/manage/event/${event.id}/edit` as never)}
            />
          ) : null}
          {canEdit && event.status === 'PUBLISHED' ? (
            <Button
              label="Registration window"
              variant="secondary"
              icon="calendar-outline"
              fullWidth
              onPress={() => {
                setWindowOpenAt(
                  event.registrationOpenAt ? new Date(event.registrationOpenAt) : new Date(),
                );
                setWindowCloseAt(
                  event.registrationCloseAt ? new Date(event.registrationCloseAt) : null,
                );
                setWindowError(null);
                setWindowOpen(true);
              }}
            />
          ) : null}
          {canSubmit ? (
            <Button
              label="Submit event"
              icon="send-outline"
              loading={processingAction === 'submit'}
              disabled={Boolean(processingAction)}
              fullWidth
              onPress={() =>
                void runAction(
                  'submit',
                  () => eventsApi.submitEvent(event.id),
                  isSuperAdminUser(me)
                    ? 'Event submitted and published.'
                    : 'Event submitted.',
                )
              }
            />
          ) : null}
          {canHodApprove ? (
            <Button
              label="Approve (HOD stage)"
              icon="checkmark-circle-outline"
              loading={processingAction === 'hod_approve'}
              disabled={Boolean(processingAction)}
              fullWidth
              onPress={() =>
                void runAction(
                  'hod_approve',
                  () => eventsApi.hodApprove(event.id),
                  'Event approved and sent for final approval.',
                )
              }
            />
          ) : null}
          {canHodReject ? (
            <Button
              label="Reject (HOD stage)"
              variant="danger"
              icon="close-circle-outline"
              disabled={Boolean(processingAction)}
              fullWidth
              onPress={() => setReasonAction('hod_reject')}
            />
          ) : null}
          {canFinalApprove ? (
            <Button
              label="Approve & publish"
              icon="checkmark-circle-outline"
              loading={processingAction === 'approve'}
              disabled={Boolean(processingAction)}
              fullWidth
              onPress={() => void approveAndPublish()}
            />
          ) : null}
          {canFinalReject ? (
            <Button
              label="Reject event"
              variant="danger"
              icon="close-circle-outline"
              disabled={Boolean(processingAction)}
              fullWidth
              onPress={() => setReasonAction('reject')}
            />
          ) : null}
          {canPublish ? (
            <Button
              label="Publish event"
              icon="send-outline"
              loading={processingAction === 'publish'}
              disabled={Boolean(processingAction)}
              fullWidth
              onPress={() =>
                void runAction(
                  'publish',
                  () => eventsApi.publish(event.id),
                  'Event published.',
                )
              }
            />
          ) : null}
          {canComplete ? (
            <Button
              label="Mark completed"
              variant="secondary"
              icon="checkmark-done-outline"
              loading={processingAction === 'complete'}
              disabled={Boolean(processingAction)}
              fullWidth
              onPress={() =>
                void runAction(
                  'complete',
                  () => eventsApi.complete(event.id),
                  'Event marked as completed.',
                )
              }
            />
          ) : null}
          {canArchive ? (
            <Button
              label="Archive event"
              variant="secondary"
              icon="archive-outline"
              loading={processingAction === 'archive'}
              disabled={Boolean(processingAction)}
              fullWidth
              onPress={() =>
                void runAction(
                  'archive',
                  () => eventsApi.archive(event.id),
                  'Event archived.',
                )
              }
            />
          ) : null}
          {canCancel ? (
            <Button
              label="Cancel event"
              variant="danger"
              icon="close-circle-outline"
              disabled={Boolean(processingAction)}
              fullWidth
              onPress={() => setReasonAction('cancel')}
            />
          ) : null}
        </Card>
      ) : null}

      {canSendCertificate ? (
        <Card tone="brand" style={styles.card}>
          <View style={styles.certificateHeader}>
            <View style={styles.certificateIcon}>
              <Ionicons name="ribbon-outline" size={20} color={colors.brandStrong} />
            </View>
            <View style={styles.certificateHeaderText}>
              <Text style={styles.sectionHeading}>Certificates</Text>
              <Text style={styles.certificateSummary}>
                {eligibleQuery.isLoading
                  ? 'Checking attendees…'
                  : eligibleAttendees.length === 0
                    ? 'No attendees with recorded attendance'
                    : `${certifiedCount} of ${eligibleAttendees.length} attendee${eligibleAttendees.length === 1 ? '' : 's'} certified`}
              </Text>
            </View>
          </View>
          <Text style={styles.certificateHelp}>
            {eligibleAttendees.length > 0
              ? 'Send a PDF certificate by email to every attendee who was present at this event.'
              : 'Check in attendees first, then come back here to send their certificates.'}
          </Text>
          <Button
            label={
              eligibleQuery.isLoading
                ? 'Checking attendees…'
                : eligibleAttendees.length === 0
                  ? 'No attendees to certify'
                  : pendingCertificates.length === 0
                    ? 'Certificates sent'
                    : 'Send certificate'
            }
            icon={
              eligibleAttendees.length > 0 && pendingCertificates.length === 0
                ? 'checkmark-circle-outline'
                : 'mail-outline'
            }
            loading={sendingCertificates}
            disabled={
              sendingCertificates ||
              eligibleQuery.isLoading ||
              pendingCertificates.length === 0
            }
            fullWidth
            onPress={() => void sendCertificates()}
          />
        </Card>
      ) : null}

      {links.length > 0 ? (
        <Card style={styles.card} padded={false}>
          {links.map((item, index) => (
            <Pressable
              key={item.key}
              onPress={() => router.push(item.route as never)}
              style={[
                styles.linkRow,
                index === links.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View style={styles.linkIcon}>
                <Ionicons name={item.icon} size={18} color={colors.brandStrong} />
              </View>
              <Text style={styles.linkLabel}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.ink4} />
            </Pressable>
          ))}
        </Card>
      ) : null}

      {payment?.isPaid ? (
        <Card style={styles.card} tone="brand">
          <Text style={styles.sectionHeading}>Payment configuration</Text>
          <MetaRow
            label="Fee"
            value={formatCurrency(payment.feeAmount, payment.currency ?? 'BDT')}
          />
          <MetaRow label="Proof required" value={payment.proofRequired ? 'Yes' : 'No'} />
          <MetaRow
            label="Payment deadline"
            value={payment.paymentDeadline ? formatDateTime(payment.paymentDeadline) : 'Not set'}
            last={!payment.instructions}
          />
          {payment.instructions ? (
            <Text style={styles.instructions}>{payment.instructions}</Text>
          ) : null}
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Text style={styles.sectionHeading}>Status history</Text>
        {historyQuery.isLoading ? (
          <Text style={styles.muted}>Loading history…</Text>
        ) : history.length === 0 ? (
          <Text style={styles.muted}>No status history recorded yet.</Text>
        ) : (
          history.map((row: any, index: number) => (
            <View
              key={row.id}
              style={[
                styles.historyRow,
                index === history.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View style={styles.historyDot} />
              <View style={styles.historyBody}>
                <Text style={styles.historyTitle}>
                  {row.fromStatus ? `${titleCase(row.fromStatus)} → ` : ''}
                  {titleCase(row.toStatus)}
                </Text>
                {row.reason ? <Text style={styles.historyReason}>{row.reason}</Text> : null}
                <Text style={styles.historyMeta}>
                  {formatDateTime(row.createdAt)}
                  {row.actor?.fullName ? ` · ${row.actor.fullName}` : ''}
                  {row.stage ? ` · ${titleCase(row.stage)}` : ''}
                </Text>
              </View>
            </View>
          ))
        )}
      </Card>

      <GlassModal
        visible={windowOpen}
        onClose={() => {
          if (!savingWindow) setWindowOpen(false);
        }}
        variant="sheet"
        closeOnBackdrop={!savingWindow}
      >
        <View style={styles.windowHeader}>
          <View style={styles.certificateIcon}>
            <Ionicons name="calendar-outline" size={20} color={colors.brandStrong} />
          </View>
          <View style={styles.windowHeaderText}>
            <Text style={styles.windowTitle}>Registration window</Text>
            <Text style={styles.certificateHelp}>
              Opening must be before closing; closing must be on or before the event starts.
            </Text>
          </View>
          <Pressable
            onPress={() => {
              if (!savingWindow) setWindowOpen(false);
            }}
            style={styles.windowClose}
          >
            <Ionicons name="close" size={18} color={colors.ink2} />
          </Pressable>
        </View>
        <DateTimeField
          label="Registration opens *"
          value={windowOpenAt}
          onChange={setWindowOpenAt}
          required
        />
        <DateTimeField
          label="Registration closes *"
          value={windowCloseAt}
          onChange={setWindowCloseAt}
          required
        />
        {windowError ? <Text style={styles.windowError}>{windowError}</Text> : null}
        <Button
          label="Save registration window"
          icon="checkmark-outline"
          loading={savingWindow}
          disabled={savingWindow}
          fullWidth
          onPress={() => void saveRegistrationWindow()}
        />
      </GlassModal>

      <ReasonModal
        visible={Boolean(reasonAction)}
        title={
          reasonAction === 'hod_reject'
            ? 'Reject event (HOD stage)'
            : reasonAction === 'reject'
              ? 'Reject event'
              : 'Cancel event'
        }
        description={
          reasonAction === 'hod_reject'
            ? `Rejecting "${event.title}" at the HOD stage returns it to the organizer for changes.`
            : reasonAction === 'reject'
              ? `Rejecting "${event.title}" returns it to the organizer for changes.`
              : `Cancelling "${event.title}" will revoke its tickets and notify participants.`
        }
        placeholder={
          reasonAction === 'cancel'
            ? 'Explain why this event is being cancelled…'
            : 'Explain why this event is being rejected…'
        }
        confirmLabel={reasonAction === 'cancel' ? 'Cancel event' : 'Reject event'}
        minLength={5}
        danger
        loading={Boolean(processingAction)}
        onCancel={() => {
          if (!processingAction) setReasonAction(null);
        }}
        onConfirm={(reason) => void confirmReason(reason)}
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
  card: { gap: spacing.sm },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.ink,
  },
  description: { fontSize: 12.5, lineHeight: 19, color: colors.ink2 },
  metaBlock: { marginTop: 4, gap: 0 },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  metaKey: { fontSize: 12, color: colors.ink3 },
  metaValue: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.ink, textAlign: 'right' },
  sectionHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  certificateHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  certificateIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certificateHeaderText: { flex: 1, minWidth: 0, gap: 2 },
  certificateSummary: { fontSize: 13, fontWeight: '700', color: colors.ink },
  certificateHelp: { fontSize: 12, lineHeight: 18, color: colors.ink2 },
  windowHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  windowHeaderText: { flex: 1, minWidth: 0, gap: 2 },
  windowTitle: { fontFamily: fonts.bold, fontSize: 17, fontWeight: '800', color: colors.ink },
  windowClose: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  windowError: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.ink },
  instructions: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.ink2,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    marginTop: 2,
  },
  muted: { fontSize: 12, color: colors.ink3 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  historyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.brand,
    marginTop: 5,
  },
  historyBody: { flex: 1, minWidth: 0, gap: 2 },
  historyTitle: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  historyReason: { fontSize: 12, lineHeight: 17, color: colors.ink2 },
  historyMeta: { fontSize: 10.5, color: colors.ink4 },
});
