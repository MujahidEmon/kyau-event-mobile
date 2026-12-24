import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { uploadMedia } from '@/api/client';
import { categoriesApi, certificatesApi, departmentsApi, eventsApi, paymentsApi, venuesApi } from '@/api/endpoints';
import { describeError, toApiError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Screen } from '@/components/ui/Screen';
import { ErrorState } from '@/components/ui/States';
import { SkeletonForm } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { SelectField } from '@/components/ui/SelectField';
import { useToast } from '@/components/ui/Toast';
import { isFacultyAccount, isHodAccount, isManagementOnlyAccount } from '@/permissions';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatCurrency } from '@/lib/format';
import { VenueBookingNote } from '@/components/events/VenueBookingNote';
import { MediaImage } from '@/components/ui/MediaImage';
import { pickImageFile } from '@/lib/pickers';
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

function FormSection({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <Card style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionIcon}>
          <Ionicons name={icon} size={18} color={colors.brandStrong} />
        </View>
        <View style={styles.sectionHeaderCopy}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {subtitle ? <Text style={styles.sectionSub}>{subtitle}</Text> : null}
        </View>
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </Card>
  );
}

export function EventForm({ mode, initial, onSaved }: EventFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { me, can, canForEvent, refreshMe } = useAuth();
  const managementOnly = isManagementOnlyAccount(me);
  const ownDepartment = me?.department ?? null;
  const isEdit = mode === 'edit';
  // Ownership is fixed once an event exists, so editing only displays it.
  const departmentLocked =
    isEdit ||
    (!managementOnly &&
      Boolean(ownDepartment) &&
      (isHodAccount(me) || isFacultyAccount(me)));
  const lockedDepartment = isEdit ? (initial?.department ?? null) : ownDepartment;
  const lockedDepartmentId = isEdit
    ? (initial?.departmentId ?? '')
    : (ownDepartment?.id ?? '');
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
  const venuesQuery = useQuery({
    queryKey: ['venues', 'active'],
    queryFn: () => venuesApi.list({ limit: 100, status: 'ACTIVE' }),
    enabled: can('venue:read'),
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
  const [venueId, setVenueId] = useState(initial?.venueId ?? '');
  const [coverMediaId, setCoverMediaId] = useState((initial as any)?.coverMediaId ?? '');
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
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
  const [facultyRegistrationEnabled, setFacultyRegistrationEnabled] = useState(
    initial?.facultyRegistrationEnabled ?? false,
  );
  const [studentsMustRegister, setStudentsMustRegister] = useState(
    initial?.studentsMustRegister ?? true,
  );
  const [attendanceMandatory, setAttendanceMandatory] = useState(
    initial?.attendanceMandatory ?? false,
  );
  const [hasCertificate, setHasCertificate] = useState(
    Boolean(initial?.certificateConfig?.enabled),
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
  const venueOptions = ((venuesQuery.data?.data ?? []) as any[]).filter(
    (item) => item.status !== 'INACTIVE',
  );

  const effectiveCategoryId = categoryId || categories[0]?.id || '';
  const effectiveDepartmentId = managementOnly
    ? initial?.departmentId ?? ''
    : departmentLocked
      ? lockedDepartmentId
      : departmentId || me?.department?.id || departments[0]?.id || '';
  const showDepartmentField = isEdit || !managementOnly;
  const effectiveAudience = managementOnly ? 'UNIVERSITY' : audience;

  const canConfigurePayment =
    mode === 'edit' && initial?.id
      ? canForEvent('payment:configure', initial.id, initial.departmentId)
      : can('payment:configure') || can('event:create');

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
    if (!isEdit && !managementOnly && !effectiveDepartmentId) {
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
    } else if (isEdit && initial?.contactEmail && !contactEmail.trim()) {
      next.contactEmail = 'The contact email can be changed but not removed.';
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

  const pickCover = async () => {
    if (coverUploading) return;
    setCoverError(null);
    try {
      const file = await pickImageFile({ aspect: [16, 9] });
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setCoverError('Choose an image file for the cover.');
        return;
      }
      if (file.size && file.size > 5 * 1024 * 1024) {
        setCoverError('Cover image must be 5 MB or smaller.');
        return;
      }
      setCoverUploading(true);
      const media = await uploadMedia(file, 'EVENT_COVER');
      setCoverMediaId(media.id);
      setCoverPreview(file.uri);
      toast.ok('Cover image uploaded.');
    } catch (error) {
      setCoverError(describeError(error, 'Could not upload the cover image.'));
    } finally {
      setCoverUploading(false);
    }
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
      ...(!isEdit && !managementOnly && effectiveDepartmentId
        ? { departmentId: effectiveDepartmentId }
        : {}),
      visibility,
      audience: effectiveAudience,
      ...(isEdit ? {} : { timezone: 'Asia/Dhaka' }),
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      registrationOpenAt: registrationOpenAt.toISOString(),
      registrationCloseAt: registrationCloseAt.toISOString(),
      capacity: Number(capacity),
      requiresApproval,
      facultyRegistrationEnabled,
      studentsMustRegister,
      attendanceMandatory,
    };
    if (venue.trim()) payload.venue = venue.trim();
    else if (mode === 'edit' && initial?.venue) payload.venue = '';
    if (venueId.trim()) payload.venueId = venueId.trim();
    else if (mode === 'edit' && initial?.venueId) payload.venueId = null;
    if (coverMediaId) payload.coverMediaId = coverMediaId;
    if (contactEmail.trim()) payload.contactEmail = contactEmail.trim();
    if (contactPhone.trim() || (isEdit && initial?.contactPhone)) {
      payload.contactPhone = contactPhone.trim();
    }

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

      try {
        if (mode === 'create') {
          if (hasCertificate) {
            await certificatesApi.saveConfig(saved.id, {
              enabled: true,
              title: 'Certificate of Participation',
              minAttendancePercentage: 100,
            });
          }
        } else {
          const existingConfig = await certificatesApi.getConfig(saved.id);
          await certificatesApi.saveConfig(saved.id, {
            enabled: hasCertificate,
            title: existingConfig?.title || 'Certificate of Participation',
            minAttendancePercentage: existingConfig?.minAttendancePercentage ?? 100,
            ...(existingConfig?.bodyTemplate
              ? { bodyTemplate: existingConfig.bodyTemplate }
              : {}),
          });
        }
      } catch (certificateError) {
        toast.warn(
          `Event saved, but certificate settings could not be updated: ${describeError(certificateError)}`,
        );
      }

      if (mode === 'create') {
        await refreshMe().catch(() => null);
      }
      await queryClient.invalidateQueries({ queryKey: ['events'] });
      await queryClient.invalidateQueries({ queryKey: ['approvals'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['event', saved.id] });
      await queryClient.invalidateQueries({ queryKey: ['certificate-config', saved.id] });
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
  const audienceOptions = managementOnly
    ? [{ id: 'UNIVERSITY', label: 'University' }]
    : [
        { id: 'UNIVERSITY', label: 'University' },
        { id: 'DEPARTMENT', label: 'Department only' },
        { id: 'DEPARTMENT_AND_GUESTS', label: 'Department + guests' },
      ];

  const activeVenueOptions = venueOptions.filter((item) => item.status !== 'INACTIVE');
  const CURRENT_VENUE_VALUE = '__current_venue__';
  const venueChoices = [
    { value: '', label: 'To be announced', hint: 'Set the room later if not confirmed' },
    ...(initial?.venueId && !activeVenueOptions.some((item) => item.id === initial.venueId)
      ? [
          {
            value: initial.venueId,
            label: initial.venueRef?.name ?? initial.venue ?? 'Current venue',
            hint: 'Currently selected managed venue',
          },
        ]
      : []),
    ...(initial?.venue && !initial?.venueId
      ? [{ value: CURRENT_VENUE_VALUE, label: initial.venue, hint: 'Current custom venue' }]
      : []),
    ...activeVenueOptions.map((item: any) => ({
      value: item.id,
      label: item.name,
      hint: [item.location, item.booked ? 'Booked now' : 'Managed venue']
        .filter(Boolean)
        .join(' · '),
    })),
  ];
  const venueSelectValue = venueId
    ? venueId
    : initial?.venue && !initial?.venueId && venue === initial.venue
      ? CURRENT_VENUE_VALUE
      : '';
  const handleVenueChange = (value: string) => {
    if (!value) {
      setVenueId('');
      setVenue('');
      return;
    }
    if (value === CURRENT_VENUE_VALUE) {
      setVenueId('');
      setVenue(initial?.venue ?? '');
      return;
    }
    const picked = activeVenueOptions.find((item: any) => item.id === value);
    setVenueId(value);
    setVenue(picked?.name ?? '');
  };
  const departmentSelectOptions = departments.map((department) => ({
    value: department.id,
    label: `${department.code} · ${department.name}`,
  }));
  const audienceHint = managementOnly
    ? 'University-owned event — open to every department.'
    : departmentLocked
      ? effectiveAudience === 'UNIVERSITY'
        ? 'Open to students from every department.'
        : effectiveAudience === 'DEPARTMENT'
          ? 'Only students in the owning department can register.'
          : 'The owning department plus invited guests.'
      : undefined;

  return (
    <Screen withTabBar={false} bottomInset={32}>
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>
            {mode === 'edit' ? 'Edit event' : 'Create event'}
          </Text>
        </View>
      </View>

      <FormSection
        icon="create-outline"
        title="Event details"
        subtitle="Name, description and category"
      >
        <TextField
          label="Title"
          required
          placeholder="e.g. Annual Tech Symposium"
          value={title}
          onChangeText={setTitle}
          error={errors.title}
        />
        <TextField
          label="Description"
          required
          placeholder="What should attendees expect?"
          value={description}
          onChangeText={setDescription}
          multiline
          hint="Give attendees a clear summary of the event."
          error={errors.description}
        />
        <SelectField
          label="Category"
          required
          icon="pricetag-outline"
          value={effectiveCategoryId}
          options={categoryOptions.map((option) => ({
            value: option.id,
            label: option.label,
          }))}
          onChange={setCategoryId}
          placeholder="Select a category"
          error={errors.categoryId}
          modalTitle="Select category"
        />
      </FormSection>

      <FormSection
        icon="people-outline"
        title="Organizer & visibility"
        subtitle="Who owns the event and who can see it"
      >
        {showDepartmentField ? (
          departmentLocked ? (
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>
                {isEdit ? 'Owning department' : 'Your department'}
              </Text>
              <View style={styles.lockedDept}>
                <Ionicons
                  name="business-outline"
                  size={16}
                  color={colors.brandStrong}
                />
                <Text style={styles.lockedDeptText} numberOfLines={1}>
                  {lockedDepartment
                    ? `${lockedDepartment.code} · ${lockedDepartment.name}`
                    : 'University-owned event'}
                </Text>
                <Text style={styles.lockedDeptTag}>Locked</Text>
              </View>
              <Text style={styles.fieldNote}>
                {isEdit
                  ? 'The owning department cannot be changed after the event is created.'
                  : 'Events you create belong to your department.'}
              </Text>
            </View>
          ) : (
            <SelectField
              label="Department"
              required
              icon="business-outline"
              value={effectiveDepartmentId}
              options={departmentSelectOptions}
              onChange={setDepartmentId}
              placeholder="Select a department"
              error={errors.departmentId}
              modalTitle="Select department"
            />
          )
        ) : null}
        <SelectField
          label="Visibility"
          icon="eye-outline"
          value={visibility}
          options={[
            { value: 'PUBLIC', label: 'Public', hint: 'Visible to participants once published' },
            { value: 'PRIVATE', label: 'Private', hint: 'Visible to staff only' },
          ]}
          onChange={setVisibility}
          modalTitle="Visibility"
        />
        <SelectField
          label="Audience"
          icon="people-circle-outline"
          value={effectiveAudience}
          options={audienceOptions.map((option) => ({
            value: option.id,
            label: option.label === 'University' ? 'University-wide' : option.label,
            hint:
              option.id === 'UNIVERSITY'
                ? 'Open to every department'
                : option.id === 'DEPARTMENT'
                  ? 'Only your department'
                  : 'Your department plus invited guests',
          }))}
          onChange={(value) => {
            if (!managementOnly) setAudience(value);
          }}
          disabled={managementOnly}
          hint={audienceHint}
          modalTitle="Audience"
        />
      </FormSection>

      <FormSection
        icon="image-outline"
        title="Cover image"
        subtitle="Optional banner shown on event cards"
      >
        {coverPreview || coverMediaId ? (
          <View style={styles.coverPreviewWrap}>
            {coverPreview ? (
              <Image
                source={{ uri: coverPreview }}
                style={styles.coverPreview}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.coverPreview}>
                <MediaImage mediaId={coverMediaId} />
              </View>
            )}
            <View style={styles.coverReadyBadge}>
              <Ionicons name="checkmark-circle" size={14} color={colors.brandStrong} />
              <Text style={styles.coverReadyText}>Cover ready</Text>
            </View>
          </View>
        ) : (
          <View style={styles.coverEmpty}>
            <View style={styles.coverEmptyIcon}>
              <Ionicons name="image-outline" size={24} color={colors.brandStrong} />
            </View>
            <Text style={styles.coverEmptyTitle}>No cover image</Text>
            <Text style={styles.coverEmptyText}>PNG, JPG or WebP · up to 5 MB</Text>
          </View>
        )}
        <Button
          label={
            coverUploading
              ? 'Uploading…'
              : coverPreview || coverMediaId
                ? 'Replace cover image'
                : 'Choose cover image'
          }
          variant="secondary"
          size="sm"
          icon="image-outline"
          loading={coverUploading}
          disabled={coverUploading}
          fullWidth
          onPress={() => void pickCover()}
        />
        {coverError ? (
          <Text style={styles.errorText}>{coverError}</Text>
        ) : (
          <Text style={styles.fieldNote}>
            A strong cover makes your event stand out on Home and Events.
          </Text>
        )}
      </FormSection>

      <FormSection
        icon="calendar-outline"
        title="Venue & schedule"
        subtitle="Where and when the event takes place"
      >
        <SelectField
          label="Venue"
          icon="location-outline"
          value={venueSelectValue}
          options={venueChoices}
          onChange={handleVenueChange}
          placeholder={venuesQuery.isLoading ? 'Loading venues…' : 'Select a venue'}
          disabled={venuesQuery.isLoading}
          error={errors.venue}
          hint={
            venuesQuery.isError
              ? 'Campus venues could not be loaded. You can still leave it to be announced.'
              : venueId
                ? 'This managed venue is linked for scheduling and room booking.'
                : 'Choose a campus venue or leave it to be announced.'
          }
          searchable
          modalTitle="Select venue"
        />
        <VenueBookingNote
          venueId={venueId}
          startAt={startAt}
          endAt={endAt}
          eventId={isEdit ? initial?.id : null}
        />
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
      </FormSection>

      <FormSection
        icon="id-card-outline"
        title="Capacity & contact"
        subtitle="Seat limit and organizer contact details"
      >
        <TextField
          label="Capacity"
          required
          placeholder="100"
          keyboardType="numeric"
          value={capacity}
          onChangeText={setCapacity}
          error={errors.capacity}
          icon="people-outline"
          hint="Maximum number of participants."
        />
        <TextField
          label="Contact email"
          placeholder="events@kyau.edu.bd"
          keyboardType="email-address"
          autoCapitalize="none"
          value={contactEmail}
          onChangeText={setContactEmail}
          error={errors.contactEmail}
          icon="mail-outline"
        />
        <TextField
          label="Contact phone"
          placeholder="017XXXXXXXX"
          keyboardType="phone-pad"
          value={contactPhone}
          onChangeText={setContactPhone}
          error={errors.contactPhone}
          icon="call-outline"
        />
      </FormSection>

      <FormSection
        icon="options-outline"
        title="Registration & attendance"
        subtitle="Approval and attendance rules"
      >
        <ToggleRow
          label="Require registration approval"
          help="Staff must approve each participant before confirmation."
          value={requiresApproval}
          onChange={setRequiresApproval}
        />
        <View style={styles.toggleDivider} />
        <ToggleRow
          label="Allow faculty registration"
          help="Faculty and faculty staff may register as participants."
          value={facultyRegistrationEnabled}
          onChange={setFacultyRegistrationEnabled}
        />
        <View style={styles.toggleDivider} />
        <ToggleRow
          label="Students must register"
          help="Registration is the participation record for students."
          value={studentsMustRegister}
          onChange={setStudentsMustRegister}
        />
        <View style={styles.toggleDivider} />
        <ToggleRow
          label="Attendance is mandatory"
          help="Check-in is expected for confirmed participants."
          value={attendanceMandatory}
          onChange={setAttendanceMandatory}
        />
      </FormSection>

      <FormSection
        icon="ribbon-outline"
        title="Certificate"
        subtitle="PDF certificate for attendees"
      >
        <ToggleRow
          label="Offer a certificate"
          help={
            hasCertificate
              ? 'Attendees who check in receive a PDF certificate by email after the event is completed.'
              : 'Turn on if attendees will earn a certificate for attending this event.'
          }
          value={hasCertificate}
          onChange={setHasCertificate}
        />
        {hasCertificate ? (
          <View style={styles.certificatePreview}>
            <Ionicons name="mail-outline" size={16} color={colors.brandStrong} />
            <Text style={styles.certificatePreviewText}>
              Certificate of Participation · emailed as PDF to attendees only
            </Text>
          </View>
        ) : null}
      </FormSection>

      {canConfigurePayment ? (
        <FormSection
          icon="card-outline"
          title="Payment"
          subtitle="Manual payment settings"
        >
          <ToggleRow
            label="Paid event"
            help="Participants submit manual payment details for verification."
            value={isPaid}
            onChange={setIsPaid}
          />
          {isPaid ? (
            <>
              <TextField
                label="Registration fee (BDT)"
                required
                placeholder="200"
                keyboardType="numeric"
                value={feeAmount}
                onChangeText={setFeeAmount}
                error={errors.feeAmount}
                icon="cash-outline"
              />
              <View style={styles.feePreview}>
                <Text style={styles.feePreviewLabel}>Preview</Text>
                <Text style={styles.feePreviewValue}>
                  {formatCurrency(Number(feeAmount) || 0, 'BDT')}
                </Text>
              </View>
              <ToggleRow
                label="Require payment proof"
                help="Participants upload a screenshot or PDF after paying."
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
        </FormSection>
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
          label={mode === 'edit' ? 'Save changes' : 'Create draft'}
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
  topText: { flex: 1, minWidth: 0 },
  topTitle: {
    fontFamily: fonts.bold,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  topSub: { fontSize: 12, lineHeight: 17, color: colors.ink3, marginTop: 2 },
  sectionCard: { gap: spacing.lg },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sectionIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandWash,
    borderWidth: 1,
    borderColor: colors.brandBorder,
  },
  sectionHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    color: colors.ink,
  },
  sectionSub: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },
  sectionBody: { gap: spacing.md },
  field: { gap: 7 },
  fieldNote: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },
  fieldLabel: { fontFamily: fonts.bold, fontSize: 12, fontWeight: '700', color: colors.ink },
  lockedDept: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.brandWashSolid,
    borderWidth: 1,
    borderColor: colors.brandBorder,
  },
  lockedDeptText: {
    flex: 1,
    fontSize: 13,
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
  errorText: { fontSize: 11.5, color: colors.badInk },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 8,
  },
  toggleDivider: { height: 1, backgroundColor: colors.line },
  toggleText: { flex: 1, minWidth: 0, gap: 2 },
  toggleLabel: { fontSize: 13, fontWeight: '700', color: colors.ink },
  toggleHelp: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },
  coverPreviewWrap: {
    borderRadius: radii.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line2,
    backgroundColor: colors.surface2,
  },
  coverPreview: { width: '100%', aspectRatio: 16 / 9 },
  coverReadyBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: colors.brandBorder,
  },
  coverReadyText: { fontSize: 10, fontWeight: '800', color: colors.brandStrong },
  coverEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.xxl,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line2,
    backgroundColor: colors.surface2,
  },
  coverEmptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandWash,
    borderWidth: 1,
    borderColor: colors.brandBorder,
  },
  coverEmptyTitle: { fontSize: 13, fontWeight: '700', color: colors.ink },
  coverEmptyText: { fontSize: 11.5, color: colors.ink3 },
  certificatePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.brandWashSolid,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.brandBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  certificatePreviewText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
    color: colors.brandStrong,
  },
  feePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.brandWashSolid,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.brandBorder,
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
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: colors.badInk,
    fontWeight: '600',
  },
  footer: { flexDirection: 'row', gap: 10 },
  footerButton: { flex: 1 },
});
