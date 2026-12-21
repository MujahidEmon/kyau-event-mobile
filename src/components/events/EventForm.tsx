import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { categoriesApi, departmentsApi, eventsApi, paymentsApi } from '@/api/endpoints';
import { describeError, toApiError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Screen } from '@/components/ui/Screen';
import { ErrorState } from '@/components/ui/States';
import { SkeletonForm } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { isFacultyAccount, isHodAccount, isManagementOnlyAccount } from '@/permissions';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { formatCurrency } from '@/lib/format';
import type { EventSummary } from '@/types/api';

interface EventFormProps {
  mode: 'create' | 'edit';
  initial?: EventSummary | null;
  onSaved: (eventId: string) => void;
}

interface EventCategoryOption {
  id: string;
  name: string;
  slug?: string;
  isActive?: boolean;
}

interface DepartmentOption {
  id: string;
  name: string;
  code: string;
  status?: string;
}

function defaultStart(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(9, 0, 0, 0);
  return date;
}

function defaultEnd(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(17, 0, 0, 0);
  return date;
}

function defaultOpen(): Date {
  return new Date();
}

function defaultClose(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 5);
  date.setHours(23, 59, 0, 0);
  return date;
}

function ChipGroup<T extends { id: string; label: string }>({
  options,
  value,
  onChange,
  error,
}: {
  options: T[];
  value: string;
  onChange: (id: string) => void;
  error?: string;
}) {
  return (
    <View style={styles.chipGroupWrap}>
      <View style={styles.chipGroup}>
        {options.map((option) => {
          const selected = option.id === value;
          return (
            <Pressable
              key={option.id}
              onPress={() => onChange(option.id)}
              style={[styles.chip, selected && styles.chipActive]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

function ToggleRow({
  label,
  help,
  value,
  onChange,
}: {
  label: string;
  help?: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleText}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {help ? <Text style={styles.toggleHelp}>{help}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.line2, true: colors.brand }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

export function EventForm({ mode, initial, onSaved }: EventFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { me, can, canForEvent } = useAuth();
  const managementOnly = isManagementOnlyAccount(me);
  const ownDepartment = me?.department ?? null;
  const departmentLocked =
    !managementOnly &&
    Boolean(ownDepartment) &&
    (isHodAccount(me) || isFacultyAccount(me));
  const lockedDepartmentId = ownDepartment?.id ?? initial?.departmentId ?? '';
  const needsDepartmentQuery = !managementOnly && !departmentLocked;

  const categoriesQuery = useQuery({
    queryKey: ['categories', 'active'],
    queryFn: () => categoriesApi.list({ limit: 100, isActive: 'true' }),
  });
  const departmentsQuery = useQuery({
    queryKey: ['departments', 'active'],
    queryFn: () => departmentsApi.list({ limit: 100, status: 'ACTIVE' }),
    enabled: needsDepartmentQuery,
  });

  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? '');
  const [departmentId, setDepartmentId] = useState(
    initial?.departmentId ?? (managementOnly ? '' : me?.department?.id ?? ''),
  );
  const [visibility, setVisibility] = useState(initial?.visibility ?? 'PUBLIC');
  const [audience, setAudience] = useState<string>(initial?.audience ?? 'UNIVERSITY');
  const [venue, setVenue] = useState(initial?.venue ?? '');
  const [contactEmail, setContactEmail] = useState(initial?.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(initial?.contactPhone ?? '');
  const [capacity, setCapacity] = useState(String(initial?.capacity ?? 100));

  const [startAt, setStartAt] = useState<Date | null>(() =>
    initial?.startAt ? new Date(initial.startAt) : defaultStart(),
  );
  const [endAt, setEndAt] = useState<Date | null>(() =>
    initial?.endAt ? new Date(initial.endAt) : defaultEnd(),
  );
  const [registrationOpenAt, setRegistrationOpenAt] = useState<Date | null>(() =>
    initial?.registrationOpenAt ? new Date(initial.registrationOpenAt) : defaultOpen(),
  );
  const [registrationCloseAt, setRegistrationCloseAt] = useState<Date | null>(() =>
    initial?.registrationCloseAt ? new Date(initial.registrationCloseAt) : defaultClose(),
  );

  const [requiresApproval, setRequiresApproval] = useState(
    initial?.requiresApproval ?? true,
  );
  const [allowWaitlist, setAllowWaitlist] = useState(initial?.allowWaitlist ?? false);
  const [facultyRegistrationEnabled, setFacultyRegistrationEnabled] = useState(
    initial?.facultyRegistrationEnabled ?? false,
  );
  const [studentsMustRegister, setStudentsMustRegister] = useState(
    initial?.studentsMustRegister ?? true,
  );
  const [attendanceMandatory, setAttendanceMandatory] = useState(
    initial?.attendanceMandatory ?? false,
  );

  const initialConfig = initial?.paymentConfig ?? null;
  const [isPaid, setIsPaid] = useState(Boolean(initialConfig?.isPaid));
  const [feeAmount, setFeeAmount] = useState(
    initialConfig?.isPaid ? String(initialConfig.feeAmount ?? '0') : '0',
  );
  const [proofRequired, setProofRequired] = useState(initialConfig?.proofRequired ?? true);
  const [paymentInstructions, setPaymentInstructions] = useState(
    initialConfig?.instructions ?? '',
  );
  const [paymentDeadline, setPaymentDeadline] = useState<Date | null>(() =>
    initialConfig?.paymentDeadline ? new Date(initialConfig.paymentDeadline) : null,
  );

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const categories: EventCategoryOption[] =
    (categoriesQuery.data?.data as EventCategoryOption[] | undefined) ?? [];
  const departments: DepartmentOption[] =
    (departmentsQuery.data?.data as DepartmentOption[] | undefined) ?? [];

  const effectiveCategoryId = categoryId || categories[0]?.id || '';
  const effectiveDepartmentId = managementOnly
    ? initial?.departmentId ?? ''
    : departmentLocked
      ? lockedDepartmentId
      : departmentId || me?.department?.id || departments[0]?.id || '';
  const showDepartmentField = !managementOnly || Boolean(initial?.departmentId);
  const effectiveAudience = managementOnly ? 'UNIVERSITY' : audience;

  const canConfigurePayment =
    can('payment:configure') ||
    (mode === 'edit' &&
      Boolean(initial?.id) &&
      canForEvent('payment:configure', initial?.id, initial?.departmentId));

  if (categoriesQuery.isLoading || (needsDepartmentQuery && departmentsQuery.isLoading)) {
    return (
      <Screen>
        <SkeletonForm />
      </Screen>
    );
  }

  if (
    categoriesQuery.isError ||
    (needsDepartmentQuery && departmentsQuery.isError) ||
    categories.length === 0 ||
    (needsDepartmentQuery && departments.length === 0)
  ) {
    return (
      <Screen>
        <ErrorState
          title="Event options unavailable"
          message="Could not load categories or departments. Check your permissions and try again."
          onRetry={() => {
            void categoriesQuery.refetch();
            void departmentsQuery.refetch();
          }}
        />
      </Screen>
    );
  }

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (title.trim().length < 3) next.title = 'Title must be at least 3 characters.';
    if (!description.trim()) next.description = 'Description is required.';
    if (!effectiveCategoryId) next.categoryId = 'Choose a category.';
    if (!managementOnly && !effectiveDepartmentId) {
      next.departmentId = 'Choose a department.';
    }
    if (!startAt) next.startAt = 'Start date and time is required.';
    if (!endAt) next.endAt = 'End date and time is required.';
    if (!registrationOpenAt) next.registrationOpenAt = 'Registration open time is required.';
    if (!registrationCloseAt) next.registrationCloseAt = 'Registration close time is required.';
    if (startAt && endAt && endAt.getTime() <= startAt.getTime()) {
      next.endAt = 'End time must be after start time.';
    }
    if (registrationOpenAt && registrationCloseAt && registrationOpenAt >= registrationCloseAt) {
      next.registrationCloseAt = 'Registration must close after it opens.';
    }
    if (startAt && registrationCloseAt && registrationCloseAt > startAt) {
      next.registrationCloseAt = 'Registration must close on or before the event starts.';
    }
    if (!capacity || Number(capacity) < 1) next.capacity = 'Capacity must be at least 1.';
    if (contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      next.contactEmail = 'Enter a valid email address.';
    }
    if (isPaid && (!feeAmount || Number(feeAmount) <= 0)) {
      next.feeAmount = 'Fee must be greater than 0 for a paid event.';
    }
    setErrors(next);
    setFormError(
      Object.keys(next).length > 0 ? 'Please fix the highlighted fields before saving.' : null,
    );
    return Object.keys(next).length === 0;
  };

  const save = async () => {
    if (submitting) return;
    if (!validate()) return;
    if (!startAt || !endAt || !registrationOpenAt || !registrationCloseAt) return;

    setSubmitting(true);
    setFormError(null);
    const payload: Record<string, unknown> = {
      title: title.trim(),
      description: description.trim(),
      categoryId: effectiveCategoryId,
      ...(!managementOnly && effectiveDepartmentId
        ? { departmentId: effectiveDepartmentId }
        : {}),
      visibility,
      audience: effectiveAudience,
      timezone: 'Asia/Dhaka',
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      registrationOpenAt: registrationOpenAt.toISOString(),
      registrationCloseAt: registrationCloseAt.toISOString(),
      capacity: Number(capacity),
      requiresApproval,
      allowWaitlist,
      facultyRegistrationEnabled,
      studentsMustRegister,
      attendanceMandatory,
    };
    if (venue.trim()) payload.venue = venue.trim();
    if (contactEmail.trim()) payload.contactEmail = contactEmail.trim();
    if (contactPhone.trim()) payload.contactPhone = contactPhone.trim();

    try {
      const saved =
        mode === 'edit' && initial?.id
          ? await eventsApi.update(initial.id, payload)
          : await eventsApi.create(payload);

      if (canConfigurePayment) {
        try {
          await paymentsApi.saveConfig(saved.id, {
            isPaid,
            feeAmount: isPaid ? Number(feeAmount) : 0,
            currency: 'BDT',
            proofRequired,
            ...(paymentInstructions.trim()
              ? { instructions: paymentInstructions.trim() }
              : {}),
            ...(paymentDeadline ? { paymentDeadline: paymentDeadline.toISOString() } : {}),
          });
        } catch (paymentError) {
          toast.warn(
            `Event saved, but payment settings could not be updated: ${describeError(paymentError)}`,
          );
        }
      }

      await queryClient.invalidateQueries({ queryKey: ['events'] });
      await queryClient.invalidateQueries({ queryKey: ['approvals'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['event', saved.id] });
      toast.ok(mode === 'edit' ? 'Event updated.' : 'Draft event created.');
      onSaved(saved.id);
    } catch (error) {
      const apiError = toApiError(error);
      const mapped: Record<string, string> = {};
      for (const item of apiError.errors ?? []) {
        if (item.field) mapped[item.field] = item.message;
      }
      setErrors(mapped);
      setFormError(describeError(error, 'Could not save the event.'));
      toast.error(describeError(error, 'Could not save the event.'));
    } finally {
      setSubmitting(false);
    }
  };

  const categoryOptions = categories.map((category) => ({
    id: category.id,
    label: category.name,
  }));
  const departmentOptions = departmentLocked
    ? [
        {
          id: lockedDepartmentId,
          label: ownDepartment
            ? `${ownDepartment.code} · ${ownDepartment.name}`
            : 'Your department',
        },
      ]
    : departments.map((department) => ({
        id: department.id,
        label: `${department.code} · ${department.name}`,
      }));
  const audienceOptions = managementOnly
    ? [{ id: 'UNIVERSITY', label: 'University' }]
    : [
        { id: 'UNIVERSITY', label: 'University' },
        { id: 'DEPARTMENT', label: 'Department only' },
        { id: 'DEPARTMENT_AND_GUESTS', label: 'Department + guests' },
      ];

  return (
    <Screen bottomInset={96}>
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>
            {mode === 'edit' ? 'Edit event' : 'Create event'}
          </Text>
          <Text style={styles.topSub}>
            {mode === 'edit' ? initial?.title ?? '' : 'Fill in the event details to create a draft'}
          </Text>
        </View>
      </View>

      <Card style={styles.section}>
        <Text style={styles.sectionHeading}>Basics</Text>
        <TextField
          label="Title *"
          placeholder="Event title"
          value={title}
          onChangeText={setTitle}
          error={errors.title}
        />
        <TextField
          label="Description *"
          placeholder="Describe the event"
          value={description}
          onChangeText={setDescription}
          multiline
          error={errors.description}
        />
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Category *</Text>
          <ChipGroup
            options={categoryOptions}
            value={effectiveCategoryId}
            onChange={setCategoryId}
            error={errors.categoryId}
          />
        </View>
        {showDepartmentField ? (
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>
              {managementOnly
                ? 'Owning department'
                : departmentLocked
                  ? 'Your department'
                  : 'Owning department *'}
            </Text>
            {departmentLocked ? (
              <>
                <View style={styles.lockedDept}>
                  <Ionicons
                    name="business-outline"
                    size={16}
                    color={colors.brandStrong}
                  />
                  <Text style={styles.lockedDeptText} numberOfLines={1}>
                    {ownDepartment
                      ? `${ownDepartment.code} · ${ownDepartment.name}`
                      : 'Your department'}
                  </Text>
                  <Text style={styles.lockedDeptTag}>Locked</Text>
                </View>
                <Text style={styles.fieldNote}>
                  Events you create belong to your department.
                </Text>
              </>
            ) : (
              <ChipGroup
                options={departmentOptions}
                value={effectiveDepartmentId}
                onChange={setDepartmentId}
                error={errors.departmentId}
              />
            )}
          </View>
        ) : null}
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Visibility</Text>
          <View style={styles.chipGroup}>
            {[
              { id: 'PUBLIC', label: 'Public' },
              { id: 'PRIVATE', label: 'Private' },
            ].map((option) => {
              const selected = visibility === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => setVisibility(option.id)}
                  style={[styles.chip, selected && styles.chipActive]}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Audience</Text>
          <View style={styles.chipGroup}>
            {audienceOptions.map((option) => {
              const selected = effectiveAudience === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => {
                    if (!managementOnly) setAudience(option.id);
                  }}
                  style={[styles.chip, selected && styles.chipActive]}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {managementOnly ? (
            <Text style={styles.fieldNote}>
              University-owned event — open to every department.
            </Text>
          ) : departmentLocked ? (
            <Text style={styles.fieldNote}>
              {effectiveAudience === 'UNIVERSITY'
                ? 'Open to students from every department.'
                : effectiveAudience === 'DEPARTMENT'
                  ? 'Only students in your department can register.'
                  : 'Your department plus invited guests.'}
            </Text>
          ) : null}
        </View>
        <TextField
          label="Venue"
          placeholder="e.g. Main Auditorium (optional if using a managed room)"
          value={venue}
          onChangeText={setVenue}
          error={errors.venue}
        />
      </Card>

      <Card style={styles.section}>
        <Text style={styles.sectionHeading}>Schedule</Text>
        <DateTimeField
          label="Starts"
          value={startAt}
          onChange={setStartAt}
          error={errors.startAt}
          required
        />
        <DateTimeField
          label="Ends"
          value={endAt}
          onChange={setEndAt}
          error={errors.endAt}
          required
        />
        <DateTimeField
          label="Registration opens"
          value={registrationOpenAt}
          onChange={setRegistrationOpenAt}
          error={errors.registrationOpenAt}
          required
        />
        <DateTimeField
          label="Registration closes"
          value={registrationCloseAt}
          onChange={setRegistrationCloseAt}
          error={errors.registrationCloseAt}
          required
        />
        <TextField
          label="Capacity *"
          placeholder="100"
          keyboardType="numeric"
          value={capacity}
          onChangeText={setCapacity}
          error={errors.capacity}
        />
        <TextField
          label="Contact email"
          placeholder="events@kyau.edu.bd"
          keyboardType="email-address"
          autoCapitalize="none"
          value={contactEmail}
          onChangeText={setContactEmail}
          error={errors.contactEmail}
        />
        <TextField
          label="Contact phone"
          placeholder="017XXXXXXXX"
          keyboardType="phone-pad"
          value={contactPhone}
          onChangeText={setContactPhone}
          error={errors.contactPhone}
        />
      </Card>

      <Card style={styles.section}>
        <Text style={styles.sectionHeading}>Registrations & attendance</Text>
        <ToggleRow
          label="Require registration approval"
          help="Staff must approve each participant before confirmation."
          value={requiresApproval}
          onChange={setRequiresApproval}
        />
        <ToggleRow
          label="Allow waiting list"
          help="Participants can join a waiting list when the event is full."
          value={allowWaitlist}
          onChange={setAllowWaitlist}
        />
        <ToggleRow
          label="Allow faculty registration"
          value={facultyRegistrationEnabled}
          onChange={setFacultyRegistrationEnabled}
        />
        <ToggleRow
          label="Students must register"
          value={studentsMustRegister}
          onChange={setStudentsMustRegister}
        />
        <ToggleRow
          label="Attendance is mandatory"
          value={attendanceMandatory}
          onChange={setAttendanceMandatory}
        />
      </Card>

      {canConfigurePayment ? (
        <Card style={styles.section}>
          <Text style={styles.sectionHeading}>Payment</Text>
          <ToggleRow
            label="Paid event"
            help="Participants submit manual payment details for verification."
            value={isPaid}
            onChange={setIsPaid}
          />
          {isPaid ? (
            <>
              <TextField
                label="Registration fee (BDT) *"
                placeholder="200"
                keyboardType="numeric"
                value={feeAmount}
                onChangeText={setFeeAmount}
                error={errors.feeAmount}
              />
              <View style={styles.feePreview}>
                <Text style={styles.feePreviewLabel}>Preview</Text>
                <Text style={styles.feePreviewValue}>
                  {formatCurrency(Number(feeAmount) || 0, 'BDT')}
                </Text>
              </View>
              <ToggleRow
                label="Require payment proof"
                value={proofRequired}
                onChange={setProofRequired}
              />
              <DateTimeField
                label="Payment deadline"
                value={paymentDeadline}
                onChange={setPaymentDeadline}
              />
              <TextField
                label="Payment instructions"
                placeholder="e.g. Send the fee via bKash Send Money to 017XXXXXXXX and enter your TrxID during registration."
                value={paymentInstructions}
                onChangeText={setPaymentInstructions}
                multiline
              />
            </>
          ) : null}
        </Card>
      ) : null}

      {formError ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={16} color={colors.badInk} />
          <Text style={styles.errorBannerText}>{formError}</Text>
        </View>
      ) : null}

      <View style={styles.footer}>
        <Button
          label="Cancel"
          variant="secondary"
          onPress={() => router.back()}
          disabled={submitting}
          style={styles.footerButton}
        />
        <Button
          label={mode === 'edit' ? 'Save changes' : 'Create draft event'}
          icon="checkmark-outline"
          onPress={() => void save()}
          loading={submitting}
          disabled={submitting}
          style={styles.footerButton}
        />
      </View>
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
  section: { gap: spacing.md },
  sectionHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  field: { gap: 6 },
  fieldNote: {
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.ink3,
    marginTop: 2,
  },
  lockedDept: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  lockedDeptText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.ink,
  },
  lockedDeptTag: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  fieldLabel: { fontFamily: fonts.bold, fontSize: 11.5, fontWeight: '700', color: colors.ink2 },
  chipGroupWrap: { gap: 5 },
  chipGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.ink2 },
  chipTextActive: { color: '#FFFFFF' },
  errorText: { fontSize: 11.5, color: colors.badInk },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 4 },
  toggleText: { flex: 1, minWidth: 0, gap: 2 },
  toggleLabel: { fontSize: 12.5, fontWeight: '600', color: colors.ink2 },
  toggleHelp: { fontSize: 11, lineHeight: 15.5, color: colors.ink3 },
  feePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.brandWash,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  feePreviewLabel: { fontSize: 11, fontWeight: '700', color: colors.brandStrong },
  feePreviewValue: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.badWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorBannerText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  footer: { flexDirection: 'row', gap: spacing.sm },
  footerButton: { flex: 1 },
});
