import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { certificatesApi, feedbackApi, paymentsApi, registrationsApi, ticketsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Screen } from '@/components/ui/Screen';
import { ErrorState } from '@/components/ui/States';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import {
  PaymentForm,
  type PaymentDraftState,
  type PaymentFormErrors,
} from '@/components/registration/PaymentForm';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatCurrency, formatDateTime, statusTone, titleCase } from '@/lib/format';
import { newIdempotencyKey } from '@/lib/idempotency';
import {
  buildPaymentPayload,
  isValidTransactionId,
  paymentNoteText,
  resolvePaymentMethod,
} from '@/lib/payment';
import { useNow } from '@/hooks/use-now';
import { previewHtml, saveAndSharePdf } from '@/lib/download';
import type { PaymentConfigSummary, PaymentSubmission, RegistrationSummary } from '@/types/api';

const TERMINAL_STATUSES = ['CANCELLED', 'REJECTED', 'WITHDRAWN'];

function answerValueText(answer: NonNullable<RegistrationSummary['answers']>[number]): string {
  if (Array.isArray(answer.valueJson)) return answer.valueJson.map(String).join(', ');
  if (answer.valueJson !== undefined && answer.valueJson !== null) return String(answer.valueJson);
  if (answer.value !== undefined && answer.value !== null) return String(answer.value);
  return '—';
}

function KeyValueRow({
  label,
  children,
  last = false,
}: {
  label: string;
  children: ReactNode;
  last?: boolean;
}) {
  return (
    <View style={[styles.kvRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.kvKey}>{label}</Text>
      <View style={styles.kvValueWrap}>{children}</View>
    </View>
  );
}

function PaymentHistory({
  submissions,
}: {
  submissions: PaymentSubmission[];
}) {
  if (submissions.length === 0) return null;
  return (
    <Card style={styles.card}>
      <Text style={styles.cardHeading}>Payment history</Text>
      {submissions.map((submission, index) => (
        <View
          key={submission.id}
          style={[styles.historyItem, index === submissions.length - 1 && { borderBottomWidth: 0 }]}
        >
          <View style={styles.historyTop}>
            <Text style={styles.historyAmount}>
              {formatCurrency(submission.amount)}
              {submission.method ? ` · ${titleCase(submission.method)}` : ''}
            </Text>
            <Badge
              label={titleCase(submission.status)}
              tone={statusTone(submission.status)}
            />
          </View>
          {paymentNoteText(submission) ? (
            <Text style={styles.historyNote}>{paymentNoteText(submission)}</Text>
          ) : null}
          <Text style={styles.historyMeta}>
            {formatDateTime(submission.submittedAt ?? submission.createdAt)}
            {submission.proof?.id ? ' · Proof attached' : ''}
          </Text>
        </View>
      ))}
    </Card>
  );
}

function PaymentResubmitCard({
  registration,
  config,
  onDone,
}: {
  registration: RegistrationSummary;
  config: PaymentConfigSummary;
  onDone: () => void;
}) {
  const toast = useToast();
  const [payment, setPayment] = useState<PaymentDraftState>(() => ({
    method: resolvePaymentMethod(config),
    reference: '',
    paymentInfo: '',
    proof: null,
  }));
  const [errors, setErrors] = useState<PaymentFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [paymentKey] = useState(() => newIdempotencyKey());
  const now = useNow();

  const deadlinePassed = Boolean(
    config.paymentDeadline &&
      now > 0 &&
      new Date(config.paymentDeadline).getTime() < now,
  );

  const submit = async () => {
    const nextErrors: PaymentFormErrors = {};
    if (!payment.method) nextErrors.method = 'Choose a payment method.';
    if (!isValidTransactionId(payment.reference)) {
      nextErrors.reference = 'Enter the transaction ID from your payment (at least 4 letters or digits).';
    }
    if (config.proofRequired && !payment.proof) nextErrors.proof = 'Upload the payment proof.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || deadlinePassed) return;

    setSubmitting(true);
    try {
      await paymentsApi.submit(
        registration.id,
        buildPaymentPayload(payment, config.feeAmount),
        paymentKey,
      );
      toast.ok('Payment submitted. Waiting for verification.');
      onDone();
    } catch (error) {
      toast.error(describeError(error, 'Could not submit payment.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Text style={styles.cardHeading}>Submit payment details</Text>
      <Text style={styles.cardSub}>
        {deadlinePassed
          ? 'The payment deadline for this event has passed.'
          : 'Add your payment information so the organizer can verify it.'}
      </Text>
      <PaymentForm
        config={config}
        value={payment}
        onChange={(next) => {
          setPayment(next);
          setErrors({});
        }}
        errors={errors}
        onUploadingChange={setUploading}
      />
      <Button
        label="Submit payment"
        icon="card-outline"
        onPress={() => void submit()}
        disabled={submitting || uploading || deadlinePassed}
        loading={submitting}
        fullWidth
      />
    </Card>
  );
}

export default function RegistrationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const registrationId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { me, can, canForEvent } = useAuth();
  const [downloadingCert, setDownloadingCert] = useState(false);
  const [sendingTicket, setSendingTicket] = useState(false);
  const [previewingTicket, setPreviewingTicket] = useState(false);
  const [reissuingTicket, setReissuingTicket] = useState(false);

  const registrationQuery = useQuery({
    queryKey: ['registration', registrationId],
    queryFn: () => registrationsApi.detail(String(registrationId)),
    enabled: Boolean(registrationId),
  });

  const registration = registrationQuery.data;
  const isOwner = Boolean(registration && me && registration.userId === me.id);
  const activeRegistration = Boolean(
    registration && !TERMINAL_STATUSES.includes(registration.status),
  );

  const configQuery = useQuery({
    queryKey: ['payment-config', registration?.eventId],
    queryFn: () => paymentsApi.config(String(registration?.eventId)),
    enabled: Boolean(registration?.eventId) && activeRegistration,
    retry: false,
  });

  const submissionsQuery = useQuery({
    queryKey: ['payments', 'registration', registrationId],
    queryFn: () => paymentsApi.listForRegistration(String(registrationId)),
    enabled: Boolean(registration && isOwner),
  });

  const canReadCertificate = can('certificate:read_self');
  const canSubmitFeedback = can('feedback:submit_self');

  const certificateQuery = useQuery({
    queryKey: ['certificate', registrationId],
    queryFn: () => certificatesApi.getForRegistration(String(registrationId)),
    enabled: Boolean(
      registrationId &&
        isOwner &&
        registration?.status === 'CONFIRMED' &&
        canReadCertificate,
    ),
    retry: false,
  });

  const feedbackFormQuery = useQuery({
    queryKey: ['feedback-form', registration?.eventId],
    queryFn: () => feedbackApi.getForm(String(registration?.eventId)),
    enabled: Boolean(
      registration?.eventId &&
        isOwner &&
        registration?.status === 'CONFIRMED' &&
        canSubmitFeedback,
    ),
    retry: false,
  });

  const historyQuery = useQuery({
    queryKey: ['registration-history', registrationId],
    queryFn: () => registrationsApi.statusHistory(String(registrationId), { limit: 50 }),
    enabled: Boolean(registrationId),
    retry: false,
  });

  if (registrationQuery.isLoading) {
    return (
      <Screen>
        <SkeletonDetail />
      </Screen>
    );
  }

  if (registrationQuery.isError || !registration) {
    return (
      <Screen>
        <ErrorState
          title="Registration not found"
          message="This registration does not exist or you do not have access to it."
          onRetry={() => void registrationQuery.refetch()}
        />
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const config = configQuery.data ?? null;
  const submissions = submissionsQuery.data?.data ?? [];
  const event = registration.event;
  const paymentStatus = registration.paymentStatus;
  const needsPayment =
    isOwner &&
    Boolean(config?.isPaid) &&
    activeRegistration &&
    ['PENDING', 'APPROVED', 'CONFIRMED'].includes(registration.status) &&
    ['UNPAID', 'RESUBMISSION_REQUIRED', 'REJECTED'].includes(paymentStatus);
  const paymentPending =
    paymentStatus === 'SUBMITTED' || paymentStatus === 'UNDER_REVIEW';
  const certificate = certificateQuery.data ?? null;
  const feedbackForm = feedbackFormQuery.data;
  const feedbackOpen = Boolean(
    feedbackForm?.isEnabled && (feedbackForm.questions?.length ?? 0) > 0,
  );

  const refresh = () => {
    void registrationQuery.refetch();
    void submissionsQuery.refetch();
    void configQuery.refetch();
  };

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['registration', registrationId] });
    void queryClient.invalidateQueries({ queryKey: ['payments', 'registration', registrationId] });
    void queryClient.invalidateQueries({ queryKey: ['registrations'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const downloadCertificate = async () => {
    if (!certificate || downloadingCert) return;
    setDownloadingCert(true);
    try {
      const bytes = await certificatesApi.downloadPdf(certificate.id);
      await saveAndSharePdf(
        bytes,
        `certificate-${certificate.certificateNumber}.pdf`,
        'Share or save your certificate',
      );
    } catch (error) {
      toast.error(describeError(error, 'Could not download the certificate.'));
    } finally {
      setDownloadingCert(false);
    }
  };

  const resendTicketEmail = async () => {
    if (sendingTicket) return;
    setSendingTicket(true);
    try {
      const result = await ticketsApi.sendEmail(registration.id);
      if (!result.queued) {
        toast.error(result.lastError ?? 'Ticket email could not be queued.');
      } else if (result.providerConfigured === false) {
        toast.warn('Ticket queued, but no email provider is configured on the server.');
      } else if (result.status === 'SENT') {
        toast.ok('Ticket email sent.');
      } else {
        toast.ok('Ticket email queued for delivery.');
      }
    } catch (error) {
      toast.error(describeError(error, 'Could not send the ticket email.'));
    } finally {
      setSendingTicket(false);
    }
  };

  const previewTicketEmail = async () => {
    if (previewingTicket) return;
    setPreviewingTicket(true);
    try {
      const preview = await ticketsApi.previewEmail(registration.id);
      if (!preview?.html) {
        toast.error('No email preview is available.');
        return;
      }
      await previewHtml(preview.html, 'ticket-email.html');
    } catch (error) {
      toast.error(describeError(error, 'Could not load the ticket email preview.'));
    } finally {
      setPreviewingTicket(false);
    }
  };

  const reissueTicket = async (ticketId: string) => {
    if (reissuingTicket) return;
    const confirmed = await confirm({
      title: 'Reissue ticket',
      message: 'Reissue the ticket? The previous QR code will stop working.',
      confirmLabel: 'Reissue ticket',
      danger: true,
      icon: 'refresh-outline',
    });
    if (!confirmed) return;
    setReissuingTicket(true);
    try {
      await ticketsApi.reissue(ticketId);
      toast.ok('Ticket reissued. The previous QR no longer checks in.');
      await registrationQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ['ticket', registration.id] });
    } catch (error) {
      toast.error(describeError(error, 'Could not reissue the ticket.'));
    } finally {
      setReissuingTicket(false);
    }
  };

  return (
    <Screen refreshing={registrationQuery.isRefetching} onRefresh={refresh}>
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Registration</Text>
        </View>
      </View>

      <Card style={styles.card}>
        <Text style={styles.eventTitle}>{event?.title ?? 'Event registration'}</Text>
        <View style={styles.badgeRow}>
          <Badge label={titleCase(registration.status)} tone={statusTone(registration.status)} />
          <Badge
            label={`Payment: ${titleCase(paymentStatus)}`}
            tone={statusTone(paymentStatus)}
            dot={false}
          />
        </View>
        <View style={styles.metaList}>
          {event?.startAt ? (
            <View style={styles.metaRow}>
              <Ionicons name="calendar-outline" size={15} color={colors.ink3} />
              <Text style={styles.metaText}>{formatDateTime(event.startAt)}</Text>
            </View>
          ) : null}
          {event?.venue ? (
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={15} color={colors.ink3} />
              <Text style={styles.metaText}>{event.venue}</Text>
            </View>
          ) : null}
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={15} color={colors.ink3} />
            <Text style={styles.metaText}>
              Registered {formatDateTime(registration.registeredAt ?? registration.createdAt)}
            </Text>
          </View>
        </View>
      </Card>

      {needsPayment && config ? (
        <PaymentResubmitCard
          registration={registration}
          config={config}
          onDone={() => {
            invalidateAll();
          }}
        />
      ) : null}

      {config?.isPaid && paymentPending ? (
        <View style={styles.infoBanner}>
          <Ionicons name="time-outline" size={17} color={colors.infoInk} />
          <Text style={styles.infoBannerText}>
            {isOwner
              ? 'Your payment has been submitted and is awaiting verification. You will be notified once it is verified.'
              : 'Payment submitted and awaiting verification.'}
          </Text>
        </View>
      ) : null}

      {config?.isPaid && paymentStatus === 'VERIFIED' && registration.status !== 'CONFIRMED' ? (
        <View style={styles.infoBanner}>
          <Ionicons name="shield-checkmark-outline" size={17} color={colors.infoInk} />
          <Text style={styles.infoBannerText}>
            {isOwner
              ? 'Payment verified. Your registration will be confirmed once any remaining approval is completed.'
              : 'Payment verified; registration is awaiting confirmation or approval.'}
          </Text>
        </View>
      ) : null}

      {config?.isPaid && paymentStatus === 'RESUBMISSION_REQUIRED' && !needsPayment ? (
        <View style={styles.warningBanner}>
          <Ionicons name="alert-circle-outline" size={17} color={colors.accentStrong} />
          <Text style={styles.warningText}>
            {isOwner
              ? 'The organizer requested updated payment details.'
              : 'Resubmission of payment details was requested.'}
          </Text>
        </View>
      ) : null}

      <PaymentHistory submissions={submissions} />

      <Card style={styles.card}>
        <Text style={styles.cardHeading}>Status history</Text>
        {historyQuery.isLoading ? (
          <Text style={styles.cardSub}>Loading history…</Text>
        ) : !historyQuery.data?.data?.length ? (
          <Text style={styles.cardSub}>No status changes recorded yet.</Text>
        ) : (
          historyQuery.data.data.map((entry: any, index: number, rows: any[]) => (
            <View
              key={entry.id}
              style={[styles.historyRow, index === rows.length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={styles.historyDot} />
              <View style={styles.historyCopy}>
                <Text style={styles.historyTitle}>
                  {entry.fromStatus
                    ? `${titleCase(entry.fromStatus)} → ${titleCase(entry.toStatus)}`
                    : titleCase(entry.toStatus)}
                </Text>
                {entry.reason ? <Text style={styles.historyReason}>{entry.reason}</Text> : null}
                <Text style={styles.statusHistoryMeta}>
                  {formatDateTime(entry.createdAt)}
                  {entry.actor?.fullName ? ` · ${entry.actor.fullName}` : ''}
                </Text>
              </View>
            </View>
          ))
        )}
      </Card>

      {registration.status === 'CONFIRMED' &&
      (isOwner || canForEvent('event:update', registration.eventId, event?.departmentId ?? null)) ? (
        <Card tone="brand" style={styles.card}>
          <View style={styles.ticketHeader}>
            <View style={styles.ticketIcon}>
              <Ionicons name="qr-code-outline" size={22} color={colors.brandStrong} />
            </View>
            <View style={styles.ticketText}>
              <Text style={styles.ticketTitle}>
                {isOwner ? 'Your ticket is ready' : 'Ticket issued'}
              </Text>
              <Text style={styles.ticketSub}>
                {isOwner
                  ? 'Open your QR code at the entrance for check-in. It matches the ticket email.'
                  : 'Resend or preview the ticket email, or reissue the QR if needed.'}
              </Text>
            </View>
          </View>
          {isOwner ? (
            <Button
              label="Open ticket QR"
              icon="qr-code-outline"
              fullWidth
              onPress={() => router.push('/tickets')}
            />
          ) : null}
          <View style={styles.ticketActions}>
            <Button
              label={sendingTicket ? 'Sending…' : 'Email ticket'}
              icon="mail-outline"
              variant="secondary"
              size="sm"
              loading={sendingTicket}
              disabled={sendingTicket}
              style={styles.ticketAction}
              onPress={() => void resendTicketEmail()}
            />
            <Button
              label={previewingTicket ? 'Loading…' : 'Preview email'}
              icon="eye-outline"
              variant="secondary"
              size="sm"
              loading={previewingTicket}
              disabled={previewingTicket}
              style={styles.ticketAction}
              onPress={() => void previewTicketEmail()}
            />
          </View>
          {(() => {
            const activeTicket = (registration.tickets ?? []).find(
              (ticket) => ticket.status === 'ACTIVE',
            );
            const canReissue =
              Boolean(activeTicket?.id) &&
              canForEvent('event:update', registration.eventId, event?.departmentId ?? null);
            if (!canReissue) return null;
            return (
              <Button
                label={reissuingTicket ? 'Reissuing…' : 'Reissue ticket QR'}
                icon="refresh-outline"
                variant="secondary"
                size="sm"
                loading={reissuingTicket}
                disabled={reissuingTicket}
                fullWidth
                onPress={() => void reissueTicket(String(activeTicket?.id))}
              />
            );
          })()}
        </Card>
      ) : null}

      {isOwner && registration.status === 'CONFIRMED' && canReadCertificate ? (
        certificate ? (
          <Card style={styles.card}>
            <Text style={styles.cardHeading}>Certificate</Text>
            <KeyValueRow label="Certificate number">
              <Text style={styles.kvValue}>{certificate.certificateNumber}</Text>
            </KeyValueRow>
            <KeyValueRow label="Status">
              <Badge
                label={titleCase(certificate.status)}
                tone={statusTone(certificate.status)}
              />
            </KeyValueRow>
            <KeyValueRow label="Issued" last>
              <Text style={styles.kvValue}>{formatDateTime(certificate.issuedAt)}</Text>
            </KeyValueRow>
            <Button
              label={downloadingCert ? 'Preparing PDF…' : 'Download / share PDF'}
              icon="download-outline"
              loading={downloadingCert}
              disabled={downloadingCert || certificate.status !== 'ACTIVE'}
              fullWidth
              onPress={() => void downloadCertificate()}
            />
          </Card>
        ) : certificateQuery.isError && event?.certificateConfig?.enabled ? (
          <Card tone="surface2" style={styles.certPendingCard}>
            <Ionicons name="ribbon-outline" size={20} color={colors.ink3} />
            <View style={styles.certPendingText}>
              <Text style={styles.certPendingTitle}>Certificate pending</Text>
              <Text style={styles.certPendingSub}>
                Attend and check in at the event. Your PDF certificate will appear here and be
                emailed to you after the organizer sends certificates.
              </Text>
            </View>
          </Card>
        ) : null
      ) : null}

      {isOwner && registration.status === 'CONFIRMED' && feedbackOpen ? (
        <Card style={styles.card}>
          <Text style={styles.cardHeading}>Feedback</Text>
          <Text style={styles.feedbackTitle}>Share your feedback</Text>
          <Text style={styles.cardSub}>
            Tell the organizer about your experience at this event.
          </Text>
          <Button
            label="Give feedback"
            icon="chatbubble-ellipses-outline"
            fullWidth
            onPress={() =>
              router.push(
                `/feedback/${registration.id}?eventId=${registration.eventId}&title=${encodeURIComponent(event?.title ?? '')}` as never,
              )
            }
          />
        </Card>
      ) : null}

      {registration.answers && registration.answers.length > 0 ? (
        <Card style={styles.card}>
          <Text style={styles.cardHeading}>
            {isOwner ? 'Your answers' : 'Participant answers'}
          </Text>
          {registration.answers.map((answer, index) => (
            <KeyValueRow
              key={`${answer.formFieldId}-${index}`}
              label={answer.formField?.label ?? 'Answer'}
              last={index === registration.answers!.length - 1}
            >
              <Text style={styles.kvValue}>{answerValueText(answer)}</Text>
            </KeyValueRow>
          ))}
        </Card>
      ) : null}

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
  cardHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  cardSub: { fontSize: 12, lineHeight: 18, color: colors.ink3 },
  ticketActions: { flexDirection: 'row', gap: spacing.sm },
  ticketAction: { flex: 1 },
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
  historyCopy: { flex: 1, minWidth: 0, gap: 2 },
  historyTitle: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  historyReason: { fontSize: 12, lineHeight: 17, color: colors.ink2 },
  statusHistoryMeta: { fontSize: 10.5, color: colors.ink4 },
  eventTitle: {
    fontFamily: fonts.bold,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.ink,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metaList: { gap: 7, marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  metaText: { flex: 1, fontSize: 12, color: colors.ink3 },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.infoWashSolid,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  infoBannerText: { flex: 1, fontSize: 12, lineHeight: 17.5, color: colors.infoInk },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.accentWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  warningText: { flex: 1, fontSize: 12, lineHeight: 17.5, color: colors.accentStrong, fontWeight: '600' },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  kvKey: { fontSize: 12, color: colors.ink3 },
  kvValueWrap: { flex: 1, alignItems: 'flex-end' },
  kvValue: { fontSize: 12.5, fontWeight: '600', color: colors.ink, textAlign: 'right' },
  historyItem: {
    paddingVertical: spacing.sm,
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  historyAmount: { flex: 1, fontSize: 12.5, fontWeight: '700', color: colors.ink },
  historyNote: { fontSize: 12, lineHeight: 17.5, color: colors.ink2 },
  historyMeta: { fontSize: 10.5, color: colors.ink4 },
  ticketHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ticketIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketText: { flex: 1, minWidth: 0, gap: 2 },
  ticketTitle: { fontFamily: fonts.bold, fontSize: 14.5, fontWeight: '700', color: colors.ink },
  ticketSub: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3 },
  certPendingCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  certPendingText: { flex: 1, minWidth: 0, gap: 2 },
  certPendingTitle: { fontSize: 12.5, fontWeight: '700', color: colors.ink2 },
  certPendingSub: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3 },
  feedbackTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '700', color: colors.ink },
});
