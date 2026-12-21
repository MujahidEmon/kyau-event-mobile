import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, paymentsApi, registrationsApi } from '@/api/endpoints';
import { uploadMedia } from '@/api/client';
import { describeError, toApiError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, ErrorState } from '@/components/ui/States';
import { SkeletonForm } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import {
  FormFieldInput,
} from '@/components/registration/FormFieldInput';
import {
  PaymentForm,
  PAYMENT_METHOD_LABELS,
  type PaymentDraftState,
  type PaymentFormErrors,
} from '@/components/registration/PaymentForm';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatCurrency, formatDateTime, initials, titleCase } from '@/lib/format';
import { isManagementOnlyAccount } from '@/permissions';
import { newIdempotencyKey } from '@/lib/idempotency';
import { useNow } from '@/hooks/use-now';
import type { PickedFile } from '@/lib/pickers';
import {
  answerDisplay,
  buildRegistrationPayload,
  missingRequiredFields,
  type RegistrationFieldValues,
  type RegistrationFormField,
  type UploadedFileRef,
} from '@/lib/registration-fields';
import {
  clearRegistrationDraft,
  getRegistrationDraft,
  saveRegistrationDraft,
  type RegistrationDraft,
} from '@/lib/registration-drafts';
import type { EventSummary, Me, RegistrationSummary } from '@/types/api';

type SubmitResult = {
  registration: RegistrationSummary;
  paymentSubmitted: boolean;
  paymentError: string | null;
};

export default function RegisterScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const router = useRouter();
  const { me, can, canForEvent } = useAuth();
  const id = Array.isArray(eventId) ? eventId[0] : eventId;
  const managementOnly = isManagementOnlyAccount(me);
  const canRegister = can('registration:create_self');

  const eventQuery = useQuery({
    queryKey: ['event', id],
    queryFn: () => eventsApi.detail(String(id)),
    enabled: Boolean(id) && canRegister,
  });
  const fieldsQuery = useQuery({
    queryKey: ['registration-fields', id],
    queryFn: () => registrationsApi.formFields(String(id)),
    enabled: Boolean(id) && canRegister,
    staleTime: 30_000,
  });
  const draftQuery = useQuery({
    queryKey: ['registration-draft', me?.id, id],
    queryFn: () => getRegistrationDraft(me?.id, String(id)),
    enabled: Boolean(me?.id && id) && canRegister,
    staleTime: Infinity,
  });

  if (!canRegister) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Registration is not available to you"
            message={
              managementOnly
                ? 'Admin and Super Admin accounts are management-only and cannot register for events.'
                : 'Your account cannot register for events. Participant accounts can register through the mobile app.'
            }
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (eventQuery.isLoading || fieldsQuery.isLoading || draftQuery.isLoading) {
    return (
      <Screen>
        <SkeletonForm />
      </Screen>
    );
  }

  if (eventQuery.isError || fieldsQuery.isError || !eventQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Registration unavailable"
          message="Could not load this event. It may not be open for registration."
          onRetry={() => {
            void eventQuery.refetch();
            void fieldsQuery.refetch();
          }}
        />
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  if (!me) return null;

  const event = eventQuery.data;
  const managesEvent =
    canForEvent('event:update', event.id, event.departmentId) ||
    canForEvent('event:assign_staff', event.id, event.departmentId);
  if (managesEvent) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Organizers cannot register"
            message="You manage this event. Organizers cannot register for their own events."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  const fields = fieldsQuery.data?.data ?? [];

  return (
    <RegistrationWizard
      event={event}
      fields={fields}
      me={me}
      initialDraft={draftQuery.data ?? null}
    />
  );
}

function RegistrationWizard({
  event,
  fields,
  me,
  initialDraft,
}: {
  event: EventSummary;
  fields: RegistrationFormField[];
  me: Me;
  initialDraft: RegistrationDraft | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const now = useNow();

  const paymentConfig = event.paymentConfig ?? null;
  const isPaid = Boolean(paymentConfig?.isPaid);
  const steps = isPaid
    ? ['Your details', 'Registration details', 'Payment', 'Review & confirm']
    : ['Your details', 'Registration details', 'Review & confirm'];
  const reviewStep = steps.length - 1;
  const paymentStep = isPaid ? 2 : -1;

  const [step, setStep] = useState(() =>
    Math.min(Math.max(initialDraft?.step ?? 0, 0), steps.length - 1),
  );
  const [values, setValues] = useState<RegistrationFieldValues>(
    () => initialDraft?.values ?? {},
  );
  const [consent, setConsent] = useState(() => Boolean(initialDraft?.consent));
  const [payment, setPayment] = useState<PaymentDraftState>(() => ({
    method: initialDraft?.paymentMethod ?? 'BKASH',
    paymentInfo: initialDraft?.paymentInfo ?? '',
    proof: initialDraft?.paymentProof ?? null,
  }));
  const [paymentErrors, setPaymentErrors] = useState<PaymentFormErrors>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingFieldId, setUploadingFieldId] = useState<string | null>(null);
  const [paymentUploading, setPaymentUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<SubmitResult | null>(null);
  const [registrationKey] = useState(() => newIdempotencyKey());
  const [paymentKey] = useState(() => newIdempotencyKey());

  const capacity = event.capacity ?? null;
  const registered = event.registeredCount ?? 0;
  const full = capacity !== null && registered >= capacity;
  const paymentDeadlinePassed = Boolean(
    paymentConfig?.paymentDeadline &&
      now > 0 &&
      new Date(paymentConfig.paymentDeadline).getTime() < now,
  );
  const feeLabel = isPaid && paymentConfig
    ? formatCurrency(paymentConfig.feeAmount, paymentConfig.currency ?? 'BDT')
    : 'Free';

  // Persist an in-progress draft as the participant moves through the steps.
  useEffect(() => {
    if (submitted) return;
    const timer = setTimeout(() => {
      const hasFieldData = Object.values(values).some((value) => {
        if (Array.isArray(value)) return value.length > 0;
        if (typeof value === 'string') return value.trim().length > 0;
        return Boolean(value);
      });
      const hasPaymentData =
        payment.paymentInfo.trim().length > 0 || Boolean(payment.proof);
      if (!hasFieldData && !hasPaymentData && !consent && step === 0) {
        void clearRegistrationDraft(me.id, event.id);
        return;
      }
      void saveRegistrationDraft(me.id, {
        eventId: event.id,
        eventTitle: event.title,
        step,
        values,
        consent,
        paymentMethod: payment.method,
        paymentInfo: payment.paymentInfo,
        paymentProof: payment.proof,
        updatedAt: Date.now(),
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [submitted, me.id, event.id, event.title, step, values, consent, payment]);

  const setFieldValue = (field: RegistrationFormField, value: unknown) => {
    setValues((current) => ({ ...current, [field.id]: value }));
    setFieldErrors((current) => {
      if (!current[field.id]) return current;
      const next = { ...current };
      delete next[field.id];
      return next;
    });
  };

  const uploadFieldFile = async (field: RegistrationFormField, file: PickedFile) => {
    setUploadingFieldId(field.id);
    setFieldErrors((current) => {
      if (!current[field.id]) return current;
      const next = { ...current };
      delete next[field.id];
      return next;
    });
    try {
      const media = await uploadMedia(file, 'REGISTRATION_DOCUMENT');
      setFieldValue(field, { mediaId: media.id, name: file.name } satisfies UploadedFileRef);
    } catch (error) {
      setFieldErrors((current) => ({
        ...current,
        [field.id]: describeError(error, 'Could not upload the document.'),
      }));
    } finally {
      setUploadingFieldId(null);
    }
  };

  const clearFieldFile = (field: RegistrationFormField) => {
    setFieldValue(field, undefined);
  };

  const validatePayment = (): boolean => {
    if (!isPaid) return true;
    const errors: PaymentFormErrors = {};
    if (!payment.method) errors.method = 'Choose a payment method.';
    if (!payment.paymentInfo.trim()) errors.info = 'Enter your payment information.';
    if (paymentConfig?.proofRequired && !payment.proof) {
      errors.proof = 'Upload the payment proof.';
    }
    if (paymentDeadlinePassed) {
      errors.info = 'The payment deadline for this event has passed.';
    }
    setPaymentErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateFields = (): boolean => {
    const missing = missingRequiredFields(fields, values);
    if (missing.length === 0) return true;
    const next: Record<string, string> = {};
    for (const field of missing) next[field.id] = 'This field is required.';
    setFieldErrors(next);
    setFormError('Complete the required fields marked below.');
    return false;
  };

  const goNext = () => {
    setFormError(null);
    if (step === 0) {
      setStep(1);
      return;
    }
    if (step === 1) {
      if (!validateFields()) return;
      setStep(isPaid ? paymentStep : reviewStep);
      return;
    }
    if (isPaid && step === paymentStep) {
      if (!validatePayment()) return;
      setStep(reviewStep);
    }
  };

  const goBack = () => {
    setFormError(null);
    if (step > 0) setStep((current) => current - 1);
  };

  const invalidateAfterSuccess = () => {
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['registrations'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['registration-drafts', me.id] });
  };

  const submit = async () => {
    if (submitting || !consent || full) return;
    if (isPaid && !validatePayment()) {
      setStep(paymentStep);
      return;
    }
    setSubmitting(true);
    setFormError(null);
    let created: RegistrationSummary;
    try {
      created = await registrationsApi.create(
        event.id,
        buildRegistrationPayload(fields, values),
        registrationKey,
      );
    } catch (error) {
      const apiError = toApiError(error);
      const mapped: Record<string, string> = {};
      for (const item of apiError.errors ?? []) {
        if (item.field === 'answers' && item.code === 'required') {
          // Form-field errors carry a formFieldId on the raw error item.
          const raw = item as unknown as { formFieldId?: string };
          if (raw.formFieldId) mapped[raw.formFieldId] = item.message;
        }
      }
      setFieldErrors(mapped);
      if (Object.keys(mapped).length > 0) {
        setFormError('Please fix the highlighted fields and try again.');
        setStep(1);
      } else {
        setFormError(describeError(error, 'Registration could not be submitted.'));
      }
      if (['duplicate_registration', 'capacity_exceeded', 'registration_closed'].includes(apiError.code ?? '')) {
        invalidateAfterSuccess();
      }
      toast.error(describeError(error, 'Registration could not be submitted.'));
      setSubmitting(false);
      return;
    }

    let paymentSubmitted = false;
    let paymentError: string | null = null;

    if (isPaid && paymentConfig) {
      try {
        await paymentsApi.submit(
          created.id,
          {
            method: payment.method,
            amount: Number(paymentConfig.feeAmount),
            paymentInfo: payment.paymentInfo.trim(),
            ...(payment.proof?.mediaId ? { proofMediaId: payment.proof.mediaId } : {}),
          },
          paymentKey,
        );
        paymentSubmitted = true;
      } catch (error) {
        paymentError = describeError(
          error,
          'Payment could not be submitted. You can try again from your registration page.',
        );
      }
    }

    await clearRegistrationDraft(me.id, event.id);
    invalidateAfterSuccess();
    setSubmitted({ registration: created, paymentSubmitted, paymentError });
    if (isPaid) {
      if (paymentSubmitted) {
        toast.ok('Registration & payment submitted. Waiting for verification.');
      } else {
        toast.warn('Registration received, but payment was not submitted. Try again from your registration.');
      }
    } else if (created.status === 'CONFIRMED') {
      toast.ok('Registration confirmed. Your ticket is ready.');
    } else {
      toast.ok('Registration submitted.');
    }
    setSubmitting(false);
  };

  const reviewAnswers = useMemo(
    () =>
      fields
        .map((field) => ({ field, value: answerDisplay(field, values) }))
        .filter((item) => item.value !== ''),
    [fields, values],
  );

  if (submitted) {
    const confirmed = submitted.registration.status === 'CONFIRMED';
    const paidPending = isPaid && !submitted.paymentSubmitted;
    const ref = submitted.registration.id.slice(0, 8).toUpperCase();
    return (
      <Screen>
        <View style={styles.successWrap}>
          <View style={styles.successRing}>
            <Ionicons name="checkmark" size={32} color={colors.okInk} />
          </View>
          <Text style={styles.successTitle}>
            {confirmed ? "You're registered!" : 'Registration submitted'}
          </Text>
          <Text style={styles.successCopy}>
            {paidPending
              ? submitted.paymentError ??
                'Payment is still pending. Open your registration to submit it.'
              : isPaid
                ? 'Registration will be completed after your payment is verified. We will notify you when it is confirmed.'
                : confirmed
                  ? 'Your seat is confirmed. Open your ticket when you are ready to check in.'
                  : 'You can track the status from your registration page.'}
          </Text>
          <Card style={styles.summaryCard}>
            <Text style={styles.summaryTitle} numberOfLines={2}>
              {event.title}
            </Text>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>Reference</Text>
              <Text style={styles.summaryValue}>#{ref}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>Registration</Text>
              <Badge label={titleCase(submitted.registration.status)} tone="info" />
            </View>
            <View style={[styles.summaryRow, { borderBottomWidth: 0 }]}>
              <Text style={styles.summaryKey}>Payment</Text>
              <Badge
                label={
                  isPaid
                    ? paymentSubmittedToLabel(submitted)
                    : titleCase(submitted.registration.paymentStatus)
                }
                tone={paidPending ? 'warn' : 'ok'}
              />
            </View>
          </Card>
          <Button
            label="View my registration"
            icon="document-text-outline"
            fullWidth
            onPress={() =>
              router.replace(`/registration/${submitted.registration.id}` as never)
            }
          />
          <Button
            label="Back to home"
            variant="ghost"
            fullWidth
            onPress={() => router.replace('/')}
          />
        </View>
      </Screen>
    );
  }

  const continueLabel =
    step === reviewStep
      ? isPaid
        ? 'Confirm & submit payment'
        : 'Confirm registration'
      : isPaid && step === 1
        ? 'Continue to payment'
        : isPaid && step === paymentStep
          ? 'Continue to review'
          : step === 1
            ? 'Continue to review'
            : 'Continue';

  return (
    <Screen>
      <View style={styles.topRow}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Register</Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {event.title} · {feeLabel}
          </Text>
        </View>
      </View>

      <View style={styles.stepsWrap}>
        <View style={styles.stepBars}>
          {steps.map((_, index) => (
            <View
              key={index}
              style={[styles.stepBar, index <= step && styles.stepBarDone]}
            />
          ))}
        </View>
        <Text style={styles.stepLabel}>
          Step {step + 1} of {steps.length} · {steps[step]}
        </Text>
      </View>

      {full ? (
        <View style={styles.warningBanner}>
          <Ionicons name="alert-circle-outline" size={17} color={colors.accentStrong} />
          <Text style={styles.warningText}>This event is full.</Text>
        </View>
      ) : null}

      {step === 0 ? (
        <>
          <Card style={styles.accountCard}>
            <View style={styles.accountHeader}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials(me.fullName)}</Text>
              </View>
              <View style={styles.accountHeaderText}>
                <Text style={styles.accountName}>{me.fullName}</Text>
                <Text style={styles.accountSub}>Taken from your university account</Text>
              </View>
            </View>
            <InfoRow label="Student ID" value={me.studentId ?? '—'} />
            <InfoRow label="Email" value={me.email} />
            <InfoRow label="Contact" value={me.phone ?? '—'} />
            <InfoRow
              label="Department"
              value={me.department ? `${me.department.code} · ${me.department.name}` : '—'}
              last
            />
          </Card>
          <View style={styles.infoBanner}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.infoInk} />
            <Text style={styles.infoBannerText}>
              This information is attached to your registration and shared only with the event
              organizers and authorized staff.
            </Text>
          </View>
        </>
      ) : null}

      {step === 1 ? (
        fields.length === 0 ? (
          <Card>
            <Text style={styles.noFieldsTitle}>No extra questions</Text>
            <Text style={styles.noFieldsText}>
              This event does not collect additional details. Your university account information
              will be used for the registration.
            </Text>
          </Card>
        ) : (
          <Card style={styles.fieldsCard}>
            {fields.map((field) => (
              <FormFieldInput
                key={field.id}
                field={field}
                value={values[field.id]}
                error={fieldErrors[field.id]}
                uploading={uploadingFieldId === field.id}
                onChange={setFieldValue}
                onPickFile={(target, file) => void uploadFieldFile(target, file)}
                onClearFile={clearFieldFile}
              />
            ))}
          </Card>
        )
      ) : null}

      {isPaid && step === paymentStep && paymentConfig ? (
        <PaymentForm
          config={paymentConfig}
          value={payment}
          onChange={(next) => {
            setPayment(next);
            setPaymentErrors({});
          }}
          errors={paymentErrors}
          onUploadingChange={setPaymentUploading}
        />
      ) : null}

      {step === reviewStep ? (
        <>
          <Card style={styles.reviewCard}>
            <Text style={styles.reviewHeading}>Event</Text>
            <Text style={styles.reviewTitle}>{event.title}</Text>
            <Text style={styles.reviewMeta}>{formatDateTime(event.startAt)}</Text>
            <Text style={styles.reviewMeta}>
              {event.venueRef?.name ?? event.venue ?? 'Venue to be announced'}
            </Text>
          </Card>

          <Card style={styles.reviewCard}>
            <Text style={styles.reviewHeading}>Your details</Text>
            <InfoRow label="Name" value={me.fullName} />
            <InfoRow label="Student ID" value={me.studentId ?? '—'} />
            {reviewAnswers.length > 0 ? (
              reviewAnswers.map((item, index) => (
                <InfoRow
                  key={item.field.id}
                  label={item.field.label}
                  value={item.value}
                  last={index === reviewAnswers.length - 1}
                />
              ))
            ) : (
              <InfoRow label="Additional details" value="No extra questions" last />
            )}
          </Card>

          {isPaid && paymentConfig ? (
            <Card style={styles.reviewCard}>
              <Text style={styles.reviewHeading}>Payment</Text>
              <InfoRow label="Fee" value={formatCurrency(paymentConfig.feeAmount, paymentConfig.currency ?? 'BDT')} />
              <InfoRow
                label="Method"
                value={PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
              />
              <InfoRow label="Payment info" value={payment.paymentInfo || '—'} />
              <InfoRow
                label="Proof"
                value={payment.proof?.name ?? 'Not uploaded'}
                last
              />
            </Card>
          ) : null}

          <Card style={styles.reviewCard}>
            <Pressable
              onPress={() => setConsent((current) => !current)}
              style={styles.consentRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consent }}
            >
              <View style={[styles.checkbox, consent && styles.checkboxChecked]}>
                {consent ? <Ionicons name="checkmark" size={15} color="#FFFFFF" /> : null}
              </View>
              <Text style={styles.consentText}>
                I confirm that the details above are correct and I want to register for this event.
              </Text>
            </Pressable>
          </Card>

          {formError ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={16} color={colors.badInk} />
              <Text style={styles.errorBannerText}>{formError}</Text>
            </View>
          ) : null}
        </>
      ) : null}

      {formError && step !== reviewStep ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={16} color={colors.badInk} />
          <Text style={styles.errorBannerText}>{formError}</Text>
        </View>
      ) : null}

      <View style={styles.footer}>
        {step > 0 ? (
          <Button
            label="Back"
            variant="secondary"
            icon="chevron-back"
            onPress={goBack}
            disabled={submitting}
            style={styles.backFooterButton}
          />
        ) : null}
        {step < reviewStep ? (
          <Button
            label={continueLabel}
            onPress={goNext}
            disabled={full || uploadingFieldId !== null || paymentUploading}
            loading={false}
            fullWidth
            style={styles.nextButton}
          />
        ) : (
          <Button
            label={continueLabel}
            onPress={() => void submit()}
            disabled={!consent || full || submitting || uploadingFieldId !== null || paymentUploading}
            loading={submitting}
            fullWidth
            style={styles.nextButton}
          />
        )}
      </View>
    </Screen>
  );
}

function paymentSubmittedToLabel(result: SubmitResult): string {
  if (result.paymentSubmitted) return 'Submitted';
  return titleCase(result.registration.paymentStatus);
}

function InfoRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.infoRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.infoKey}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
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
  stepsWrap: { gap: spacing.sm },
  stepBars: { flexDirection: 'row', gap: 5 },
  stepBar: {
    flex: 1,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(13, 26, 18, 0.1)',
  },
  stepBarDone: { backgroundColor: colors.brand },
  stepLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.accentWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  warningText: { flex: 1, fontSize: 12, fontWeight: '600', color: colors.accentStrong },
  accountCard: { gap: 0 },
  accountHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.bold, fontSize: 13, fontWeight: '800', color: colors.brandStrong },
  accountHeaderText: { flex: 1, minWidth: 0, gap: 2 },
  accountName: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '700', color: colors.ink },
  accountSub: { fontSize: 11.5, color: colors.ink3 },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.infoWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  infoBannerText: { flex: 1, fontSize: 11.5, lineHeight: 17, color: colors.infoInk },
  noFieldsTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  noFieldsText: { fontSize: 12.5, lineHeight: 19, color: colors.ink3, marginTop: 5 },
  fieldsCard: { gap: spacing.lg },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  infoKey: { fontSize: 12, color: colors.ink3 },
  infoValue: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.ink, textAlign: 'right' },
  reviewCard: { gap: spacing.xs },
  reviewHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.brandStrong,
    marginBottom: 4,
  },
  reviewTitle: { fontFamily: fonts.bold, fontSize: 16, fontWeight: '800', color: colors.ink },
  reviewMeta: { fontSize: 12, color: colors.ink3 },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  checkbox: {
    width: 23,
    height: 23,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.line2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: colors.brand, borderColor: colors.brand },
  consentText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: colors.ink2 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.badWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorBannerText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  footer: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  backFooterButton: { flex: 0 },
  nextButton: { flex: 1 },
  successWrap: {
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xxl,
  },
  successRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: colors.okWash,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 8,
    borderColor: 'rgba(15,137,67,0.05)',
  },
  successTitle: {
    fontFamily: fonts.bold,
    fontSize: 23,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
  },
  successCopy: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.ink3,
    textAlign: 'center',
    maxWidth: 320,
  },
  summaryCard: { width: '100%', gap: 0 },
  summaryTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '700', color: colors.ink, marginBottom: 6 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  summaryKey: { fontSize: 12, color: colors.ink3 },
  summaryValue: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
});
