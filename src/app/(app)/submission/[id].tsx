import { useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { paymentsApi, registrationsApi, ticketsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { GlassModal } from '@/components/ui/GlassModal';
import { ReasonModal } from '@/components/ui/ReasonModal';
import { Screen } from '@/components/ui/Screen';
import { ErrorState } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import {
  formatCurrency,
  formatDateTime,
  statusTone,
  titleCase,
} from '@/lib/format';

type ReasonAction = 'reject' | 'resubmit' | null;

const PROOF_IMAGE_FORMATS = ['jpg', 'jpeg', 'png', 'webp'];

function MetaRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.metaRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.metaKey}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

export default function PaymentSubmissionReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const submissionId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { canForEvent } = useAuth();

  const [verifying, setVerifying] = useState(false);
  const [openingReview, setOpeningReview] = useState(false);
  const [sendingTicket, setSendingTicket] = useState(false);
  const [approvingRegistration, setApprovingRegistration] = useState(false);
  const [approvePending, setApprovePending] = useState(true);
  const [reasonAction, setReasonAction] = useState<ReasonAction>(null);
  const [reasonLoading, setReasonLoading] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyNote, setVerifyNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const submissionQuery = useQuery({
    queryKey: ['submission', submissionId],
    queryFn: () => paymentsApi.submission(String(submissionId)),
    enabled: Boolean(submissionId),
  });

  const submission = submissionQuery.data;
  const registration = submission?.registration;
  const eventId = registration?.eventId ?? null;
  const departmentId = registration?.event?.departmentId ?? null;

  const canVerify = canForEvent('payment:verify', eventId, departmentId);
  const canReject = canForEvent('payment:reject', eventId, departmentId);
  const canResubmit = canForEvent('payment:request_resubmission', eventId, departmentId);
  const canSendTicket =
    canForEvent('event:update', eventId, departmentId) ||
    canForEvent('payment:verify', eventId, departmentId) ||
    canForEvent('registration:approve', eventId, departmentId);
  const canApproveRegistration = canForEvent('registration:approve', eventId, departmentId);
  const canAddNote = canForEvent('payment:add_note', eventId, departmentId);

  const proofQuery = useQuery({
    queryKey: ['submission-proof', submissionId],
    queryFn: () => paymentsApi.proof(String(submissionId)),
    enabled: Boolean(submissionId && submission?.proof?.id),
    retry: false,
  });

  const reviewsQuery = useQuery({
    queryKey: ['submission-reviews', submissionId],
    queryFn: () => paymentsApi.listReviews(String(submissionId)),
    enabled:
      Boolean(submissionId) &&
      (canVerify || canReject || canResubmit || Boolean(registration)),
    retry: false,
  });

  if (submissionQuery.isLoading) {
    return (
      <Screen>
        <SkeletonDetail />
      </Screen>
    );
  }

  if (submissionQuery.isError || !submission) {
    return (
      <Screen>
        <ErrorState
          title="Submission unavailable"
          message="This payment submission could not be loaded or you do not have access to it."
          onRetry={() => void submissionQuery.refetch()}
        />
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['submission', submissionId] });
    void queryClient.invalidateQueries({ queryKey: ['submission-reviews', submissionId] });
    void queryClient.invalidateQueries({ queryKey: ['submissions'] });
    void queryClient.invalidateQueries({ queryKey: ['payments'] });
    void queryClient.invalidateQueries({ queryKey: ['registrations'] });
    void queryClient.invalidateQueries({ queryKey: ['registration'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['approvals'] });
  };

  const verify = async (noteText?: string) => {
    if (verifying) return;
    setVerifying(true);
    try {
      const registrationPending = registration?.status === 'PENDING';
      const result = await paymentsApi.verify(submission.id, noteText, {
        approvePending: registrationPending && approvePending,
      });
      const confirmed = result?.registration?.status === 'CONFIRMED';
      toast.ok(
        confirmed
          ? 'Payment verified — registration confirmed. Ticket issued and email queued.'
          : 'Payment verified. Registration still needs approval.',
      );
      setVerifyOpen(false);
      setVerifyNote('');
      invalidate();
      await submissionQuery.refetch();
      await reviewsQuery.refetch();
    } catch (error) {
      toast.error(describeError(error, 'Could not verify the payment.'));
      await submissionQuery.refetch();
    } finally {
      setVerifying(false);
    }
  };

  const approveRegistrationAndIssueTicket = async () => {
    if (approvingRegistration || !registration?.id) return;
    setApprovingRegistration(true);
    try {
      await registrationsApi.approve(registration.id);
      toast.ok('Registration approved. Ticket issued and email queued.');
      invalidate();
      await submissionQuery.refetch();
    } catch (error) {
      toast.error(describeError(error, 'Could not approve the registration.'));
    } finally {
      setApprovingRegistration(false);
    }
  };

  const openReview = async () => {
    if (openingReview) return;
    setOpeningReview(true);
    try {
      await paymentsApi.markUnderReview(submission.id);
      toast.info('Payment marked as under review.');
      invalidate();
      await submissionQuery.refetch();
    } catch (error) {
      toast.error(describeError(error, 'Could not open review.'));
    } finally {
      setOpeningReview(false);
    }
  };

  const confirmReason = async (reason: string) => {
    if (!reasonAction) return;
    setReasonLoading(true);
    try {
      if (reasonAction === 'reject') {
        await paymentsApi.reject(submission.id, reason);
        toast.ok('Payment rejected.');
      } else {
        await paymentsApi.requestResubmission(submission.id, reason);
        toast.ok('Resubmission requested from the participant.');
      }
      invalidate();
      setReasonAction(null);
      await submissionQuery.refetch();
      await reviewsQuery.refetch();
    } catch (error) {
      toast.error(
        describeError(
          error,
          reasonAction === 'reject'
            ? 'Could not reject the payment.'
            : 'Could not request resubmission.',
        ),
      );
      await submissionQuery.refetch();
    } finally {
      setReasonLoading(false);
    }
  };

  const addNote = async () => {
    if (savingNote) return;
    if (!note.trim()) {
      toast.error('Enter an internal note.');
      return;
    }
    setSavingNote(true);
    try {
      await paymentsApi.addNote(submission.id, note.trim());
      toast.ok('Internal note added.');
      setNote('');
      setNoteOpen(false);
      await reviewsQuery.refetch();
    } catch (error) {
      toast.error(describeError(error, 'Could not add the note.'));
    } finally {
      setSavingNote(false);
    }
  };

  const sendTicket = async () => {
    if (sendingTicket || !registration?.id) return;
    setSendingTicket(true);
    try {
      const result = await ticketsApi.sendEmail(registration.id);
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
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not send the ticket email.'));
    } finally {
      setSendingTicket(false);
    }
  };

  const proof = proofQuery.data;
  const proofFormat = (proof?.format ?? submission.proof?.format ?? '').toLowerCase();
  const isProofImage = PROOF_IMAGE_FORMATS.includes(proofFormat);
  const proofUrl = proof?.url ?? null;

  const paymentNote =
    submission.paymentInfo ?? submission.note ?? submission.referenceRaw ?? null;
  const isActionable = ['SUBMITTED', 'UNDER_REVIEW'].includes(submission.status);
  const verified = submission.status === 'VERIFIED';
  const registrationConfirmed = registration?.status === 'CONFIRMED';
  const registrationPending = registration?.status === 'PENDING';
  const ticketReady = verified && registrationConfirmed;
  const reviews = reviewsQuery.data?.data ?? [];

  return (
    <Screen
      refreshing={submissionQuery.isRefetching}
      onRefresh={() => {
        void submissionQuery.refetch();
        void proofQuery.refetch();
        void reviewsQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Payment review</Text>
        </View>
      </View>

      <Card style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <Ionicons name="person-outline" size={21} color={colors.brandStrong} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.participantName}>
              {registration?.user?.fullName ?? 'Participant'}
            </Text>
            <Text style={styles.participantContact} numberOfLines={1}>
              {registration?.user?.studentId ? `${registration.user.studentId} · ` : ''}
              {registration?.user?.email ?? ''}
            </Text>
            {registration?.user?.phone ? (
              <Text style={styles.participantContact}>{registration.user.phone}</Text>
            ) : null}
          </View>
        </View>
        <View style={styles.badgeRow}>
          <Badge
            label={`Payment: ${titleCase(submission.status)}`}
            tone={statusTone(submission.status)}
          />
          <Badge
            label={`Registration: ${titleCase(registration?.status ?? 'UNKNOWN')}`}
            tone={statusTone(registration?.status)}
            dot={false}
          />
        </View>
      </Card>

      {paymentNote ? (
        <Card tone="brand" style={styles.noteCard}>
          <Text style={styles.noteLabel}>Payment note / TXID</Text>
          <Text style={styles.noteText}>{paymentNote}</Text>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Text style={styles.sectionHeading}>Payment details</Text>
        <MetaRow label="Amount" value={formatCurrency(submission.amount)} />
        <MetaRow label="Method" value={titleCase(submission.method)} />
        {submission.referenceRaw || submission.referenceNormalized ? (
          <MetaRow
            label="Reference"
            value={submission.referenceRaw ?? submission.referenceNormalized ?? '—'}
          />
        ) : null}
        {submission.senderAccount ? (
          <MetaRow label="Sender account" value={submission.senderAccount} />
        ) : null}
        {submission.receiverAccount ? (
          <MetaRow label="Receiver account" value={submission.receiverAccount} />
        ) : null}
        {submission.paidAt ? (
          <MetaRow label="Paid at" value={formatDateTime(submission.paidAt)} />
        ) : null}
        <MetaRow
          label="Submitted"
          value={formatDateTime(submission.submittedAt ?? submission.createdAt)}
          last
        />
      </Card>

      {submission.proof ? (
        <Card style={styles.card}>
          <Text style={styles.sectionHeading}>Payment proof</Text>
          {proofQuery.isLoading ? (
            <Text style={styles.hintText}>Loading proof preview…</Text>
          ) : proofQuery.isError ? (
            <View style={styles.proofFallback}>
              <Ionicons name="document-attach-outline" size={20} color={colors.ink3} />
              <Text style={styles.hintText}>
                Proof attached ({(proofFormat || 'file').toUpperCase()}
                {submission.proof.bytes ? `, ${Math.round(submission.proof.bytes / 1024)} KB` : ''}
                ). Preview is not available.
              </Text>
            </View>
          ) : proofUrl && isProofImage ? (
            <Image source={{ uri: proofUrl }} style={styles.proofImage} resizeMode="contain" />
          ) : proofUrl ? (
            <Button
              label="Open proof file"
              icon="open-outline"
              variant="secondary"
              onPress={() => void Linking.openURL(proofUrl)}
            />
          ) : (
            <View style={styles.proofFallback}>
              <Ionicons name="document-attach-outline" size={20} color={colors.ink3} />
              <Text style={styles.hintText}>
                Proof uploaded ({(proofFormat || 'file').toUpperCase()}
                {submission.proof.bytes ? `, ${Math.round(submission.proof.bytes / 1024)} KB` : ''}
                ). Preview is not available for local storage.
              </Text>
            </View>
          )}
        </Card>
      ) : null}

      {submission.status === 'VERIFIED' ? (
        <Card style={styles.card} tone={registrationConfirmed ? 'brand' : 'surface2'}>
          <View style={styles.ticketRow}>
            <View style={styles.ticketIcon}>
              <Ionicons name="ticket-outline" size={20} color={colors.brandStrong} />
            </View>
            <View style={styles.ticketText}>
              <Text style={styles.ticketTitle}>
                {registrationConfirmed ? 'Ticket is ready to send' : 'Payment verified'}
              </Text>
              <Text style={styles.hintText}>
                {registrationConfirmed
                  ? 'The ticket is issued and its email is queued automatically. Send Ticket resends it.'
                  : 'The registration is still pending approval. Approve it to issue the ticket and queue its email.'}
              </Text>
            </View>
          </View>
          {ticketReady && canSendTicket ? (
            <Button
              label={sendingTicket ? 'Sending ticket…' : 'Send Ticket'}
              icon="send-outline"
              loading={sendingTicket}
              disabled={sendingTicket}
              fullWidth
              onPress={() => void sendTicket()}
            />
          ) : null}
          {!ticketReady && registrationPending && canApproveRegistration ? (
            <Button
              label={approvingRegistration ? 'Approving…' : 'Approve & issue ticket'}
              icon="checkmark-circle-outline"
              variant="secondary"
              loading={approvingRegistration}
              disabled={approvingRegistration}
              fullWidth
              onPress={() => void approveRegistrationAndIssueTicket()}
            />
          ) : null}
        </Card>
      ) : null}

      {isActionable && (canVerify || canReject || canResubmit) ? (
        <Card style={styles.card}>
          <Text style={styles.sectionHeading}>Verification decision</Text>
          {submission.status === 'SUBMITTED' && canVerify ? (
            <Button
              label={openingReview ? 'Opening review…' : 'Mark under review'}
              variant="secondary"
              icon="eye-outline"
              loading={openingReview}
              disabled={openingReview || verifying}
              fullWidth
              onPress={() => void openReview()}
            />
          ) : null}
          {canResubmit ? (
            <Button
              label="Request resubmission"
              variant="secondary"
              icon="refresh-outline"
              disabled={verifying || reasonLoading || openingReview}
              fullWidth
              onPress={() => setReasonAction('resubmit')}
            />
          ) : null}
          {canReject ? (
            <Button
              label="Reject payment"
              variant="danger"
              icon="close-circle-outline"
              disabled={verifying || reasonLoading || openingReview}
              fullWidth
              onPress={() => setReasonAction('reject')}
            />
          ) : null}
          {canVerify ? (
            <Button
              label={verifying ? 'Verifying payment…' : 'Verify payment'}
              icon="checkmark-circle-outline"
              loading={verifying}
              disabled={verifying || reasonLoading || openingReview}
              fullWidth
              onPress={() => {
                setVerifyNote('');
                setApprovePending(true);
                setVerifyOpen(true);
              }}
            />
          ) : null}
        </Card>
      ) : null}

      {canAddNote ? (
        <Card style={styles.card}>
          <Text style={styles.sectionHeading}>Internal notes</Text>
          <Text style={styles.hintText}>
            Private to staff. Notes are recorded in the audit log and review history.
          </Text>
          <Button
            label="Add internal note"
            variant="secondary"
            icon="chatbox-ellipses-outline"
            fullWidth
            onPress={() => {
              setNote('');
              setNoteOpen(true);
            }}
          />
        </Card>
      ) : null}

      {!isActionable && !verified && !canVerify ? (
        <Card tone="surface2" style={styles.card}>
          <Text style={styles.hintText}>
            This submission is {titleCase(submission.status).toLowerCase()} and no further action
            is available for your role.
          </Text>
        </Card>
      ) : null}

      {reviews.length > 0 ? (
        <Card style={styles.card}>
          <Text style={styles.sectionHeading}>Review history</Text>
          {reviews.map((review, index) => (
            <View
              key={review.id}
              style={[
                styles.reviewItem,
                index === reviews.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View style={styles.reviewTop}>
                <Badge
                  label={titleCase(review.decision)}
                  tone={
                    review.decision === 'VERIFY'
                      ? 'ok'
                      : review.decision === 'REJECT'
                        ? 'bad'
                        : 'warn'
                  }
                />
                <Text style={styles.reviewMeta}>
                  {formatDateTime(review.createdAt)}
                </Text>
              </View>
              {review.reason ? <Text style={styles.reviewText}>{review.reason}</Text> : null}
              {review.note ? <Text style={styles.reviewText}>{review.note}</Text> : null}
              <Text style={styles.reviewer}>
                {review.reviewer?.fullName ?? 'Reviewer'}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      <GlassModal
        visible={verifyOpen}
        onClose={() => {
          if (!verifying) setVerifyOpen(false);
        }}
        variant="sheet"
        closeOnBackdrop={!verifying}
      >
        <View style={styles.modalHeader}>
          <View style={styles.modalIcon}>
            <Ionicons name="checkmark-circle-outline" size={20} color={colors.brandStrong} />
          </View>
          <View style={styles.modalHeaderText}>
            <Text style={styles.modalTitle}>Verify payment</Text>
            <Text style={styles.modalSub}>
              {registrationPending
                ? 'Approve the pending registration together with verification to confirm it, issue the ticket, and queue its email.'
                : 'Verifying confirms the registration and issues the ticket when approval is already satisfied.'}
            </Text>
          </View>
          <Pressable onPress={() => !verifying && setVerifyOpen(false)} style={styles.modalClose}>
            <Ionicons name="close" size={18} color={colors.ink2} />
          </Pressable>
        </View>
        <View style={styles.modalForm}>
          {registrationPending && canVerify ? (
            <View style={styles.approveRow}>
              <View style={styles.approveCopy}>
                <Text style={styles.approveLabel}>Approve pending registration</Text>
                <Text style={styles.hintText}>
                  Confirms the registration, issues the ticket, and queues its email.
                </Text>
              </View>
              <Switch
                value={approvePending}
                onValueChange={setApprovePending}
                trackColor={{ false: colors.line2, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>
          ) : null}
          <TextField
            label="Note (optional)"
            value={verifyNote}
            onChangeText={setVerifyNote}
            multiline
            placeholder="Optional note recorded with this decision"
          />
          <Button
            label={
              verifying
                ? 'Verifying…'
                : registrationPending && approvePending
                  ? 'Verify & approve'
                  : 'Verify payment'
            }
            icon="checkmark-circle-outline"
            loading={verifying}
            disabled={verifying}
            fullWidth
            onPress={() => void verify(verifyNote)}
          />
        </View>
      </GlassModal>

      <GlassModal
        visible={noteOpen}
        onClose={() => {
          if (!savingNote) setNoteOpen(false);
        }}
        variant="sheet"
        closeOnBackdrop={!savingNote}
      >
        <View style={styles.modalHeader}>
          <View style={styles.modalIcon}>
            <Ionicons name="chatbox-ellipses-outline" size={20} color={colors.brandStrong} />
          </View>
          <View style={styles.modalHeaderText}>
            <Text style={styles.modalTitle}>Add internal note</Text>
            <Text style={styles.modalSub}>Not shown to the participant.</Text>
          </View>
          <Pressable onPress={() => !savingNote && setNoteOpen(false)} style={styles.modalClose}>
            <Ionicons name="close" size={18} color={colors.ink2} />
          </Pressable>
        </View>
        <View style={styles.modalForm}>
          <TextField
            label="Internal note *"
            value={note}
            onChangeText={setNote}
            multiline
            placeholder="e.g. Verified against bank statement"
          />
          <Button
            label={savingNote ? 'Saving…' : 'Save note'}
            icon="checkmark-outline"
            loading={savingNote}
            disabled={savingNote}
            fullWidth
            onPress={() => void addNote()}
          />
        </View>
      </GlassModal>

      <ReasonModal
        visible={Boolean(reasonAction)}
        title={reasonAction === 'reject' ? 'Reject payment' : 'Request resubmission'}
        description={
          reasonAction === 'reject'
            ? 'The participant will see this reason with their rejected payment.'
            : 'Ask the participant to submit corrected payment details.'
        }
        placeholder={
          reasonAction === 'reject'
            ? 'Explain why the payment is rejected…'
            : 'Explain what the participant needs to correct…'
        }
        confirmLabel={reasonAction === 'reject' ? 'Reject payment' : 'Request resubmission'}
        minLength={5}
        danger={reasonAction === 'reject'}
        loading={reasonLoading}
        onCancel={() => {
          if (!reasonLoading) setReasonAction(null);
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
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  participantName: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '700', color: colors.ink },
  participantContact: { fontSize: 11.5, color: colors.ink3 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  noteCard: { gap: 4 },
  noteLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  noteText: { fontSize: 13.5, lineHeight: 20, fontWeight: '600', color: colors.ink },
  sectionHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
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
  hintText: { fontSize: 12, lineHeight: 18, color: colors.ink3 },
  proofImage: {
    width: '100%',
    height: 230,
    borderRadius: radii.md,
    backgroundColor: colors.surface2,
  },
  proofFallback: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  ticketRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ticketIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketText: { flex: 1, minWidth: 0, gap: 2 },
  ticketTitle: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  reviewItem: {
    paddingVertical: spacing.sm,
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  reviewTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  reviewMeta: { fontSize: 10.5, color: colors.ink4 },
  reviewText: { fontSize: 12, lineHeight: 17.5, color: colors.ink2 },
  reviewer: { fontSize: 10.5, color: colors.ink3, fontWeight: '600' },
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
  modalSub: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3 },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  modalForm: { gap: spacing.md, paddingBottom: spacing.lg },
  approveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface2,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  approveCopy: { flex: 1, minWidth: 0, gap: 2 },
  approveLabel: { fontSize: 12.5, fontWeight: '700', color: colors.ink2 },
});
