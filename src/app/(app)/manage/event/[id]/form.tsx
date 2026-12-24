import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, registrationsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChipSelect } from '@/components/ui/ChipSelect';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { GlassModal } from '@/components/ui/GlassModal';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, spacing } from '@/theme';
import { titleCase } from '@/lib/format';

const FIELD_TYPES = [
  'TEXT',
  'TEXTAREA',
  'NUMBER',
  'DATE',
  'SELECT',
  'MULTISELECT',
  'CHECKBOX',
  'FILE',
] as const;

const FIELD_TYPE_OPTIONS = FIELD_TYPES.map((type) => ({
  value: type,
  label: titleCase(type),
}));

const OPTION_TYPES = ['SELECT', 'MULTISELECT'];

export default function RegistrationFormBuilderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { canForEvent } = useAuth();

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });
  const fieldsQuery = useQuery({
    queryKey: ['registration-form-fields', eventId],
    queryFn: () => registrationsApi.formFields(String(eventId)),
    enabled: Boolean(eventId),
  });

  const departmentId = eventQuery.data?.departmentId ?? null;
  const canEdit = canForEvent('event:update', eventId, departmentId);
  const fields = [...(fieldsQuery.data?.data ?? [])].sort(
    (left: any, right: any) => (left.orderIndex ?? 0) - (right.orderIndex ?? 0),
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);

  if (eventQuery.isLoading) {
    return (
      <Screen>
        <SkeletonList rows={4} />
      </Screen>
    );
  }

  if (!canEdit && !eventQuery.isError && eventQuery.data) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Registration form is not available to you"
            message="Editing the registration form requires event:update on this event."
          />
        </Card>
      </Screen>
    );
  }

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['registration-form-fields', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['event', eventId] });
  };

  const removeField = async (field: any) => {
    const ok = await confirm({
      title: 'Remove question',
      message: `Remove "${field.label}" from the registration form?`,
      confirmLabel: 'Remove',
      danger: true,
      icon: 'trash-outline',
    });
    if (!ok) return;
    try {
      await registrationsApi.deleteFormField(String(eventId), field.id);
      toast.ok('Question removed.');
      invalidate();
    } catch (error: any) {
      if (error?.code === 'field_has_answers') {
        toast.error('Participants have already answered this question, so it cannot be removed.');
      } else {
        toast.error(describeError(error, 'Could not remove the question.'));
      }
    }
  };

  return (
    <Screen
      refreshing={fieldsQuery.isRefetching}
      onRefresh={() => {
        void fieldsQuery.refetch();
        void eventQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Registration form</Text>
        </View>
        {canEdit ? (
          <Button
            label="Add"
            size="sm"
            icon="add-outline"
            onPress={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          />
        ) : null}
      </View>

      <Card tone="surface2" style={styles.infoCard}>
        <Ionicons name="information-circle-outline" size={17} color={colors.brandStrong} />
        <Text style={styles.infoText}>
          These extra questions appear when someone registers. Name, email and student ID are
          always collected separately.
        </Text>
      </Card>

      {fieldsQuery.isLoading ? (
        <SkeletonList rows={4} />
      ) : fieldsQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load registration form questions."
            onRetry={() => void fieldsQuery.refetch()}
          />
        </Card>
      ) : fields.length === 0 ? (
        <Card>
          <EmptyState
            icon="list-outline"
            title="No extra questions"
            message="Add the first question participants should answer while registering."
            actionLabel={canEdit ? 'Add question' : undefined}
            onAction={
              canEdit
                ? () => {
                    setEditing(null);
                    setModalOpen(true);
                  }
                : undefined
            }
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {fields.map((field: any, index: number) => (
            <Card key={field.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.indexBadge}>
                  <Text style={styles.indexText}>{index + 1}</Text>
                </View>
                <View style={styles.cardCopy}>
                  <Text style={styles.cardTitle}>{field.label}</Text>
                  <Text style={styles.cardSub}>
                    {titleCase(field.fieldType)} · Order {field.orderIndex ?? 0}
                  </Text>
                </View>
                <Badge
                  label={field.isRequired ? 'Required' : 'Optional'}
                  tone={field.isRequired ? 'brand' : 'quiet'}
                  dot={false}
                />
              </View>
              {Array.isArray(field.options) && field.options.length > 0 ? (
                <Text style={styles.optionsText}>Options: {field.options.join(' · ')}</Text>
              ) : null}
              {canEdit ? (
                <View style={styles.actions}>
                  <Button
                    label="Edit"
                    size="sm"
                    variant="secondary"
                    icon="create-outline"
                    style={styles.actionButton}
                    onPress={() => {
                      setEditing(field);
                      setModalOpen(true);
                    }}
                  />
                  <Button
                    label="Remove"
                    size="sm"
                    variant="danger"
                    icon="trash-outline"
                    style={styles.actionButton}
                    onPress={() => void removeField(field)}
                  />
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      )}

      {modalOpen ? (
        <FieldModal
          eventId={String(eventId)}
          field={editing}
          nextOrder={fields.length}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
          onSaved={() => {
            setModalOpen(false);
            setEditing(null);
            invalidate();
          }}
        />
      ) : null}
    </Screen>
  );
}

function FieldModal({
  eventId,
  field,
  nextOrder,
  onClose,
  onSaved,
}: {
  eventId: string;
  field: any | null;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const editing = Boolean(field?.id);
  const [label, setLabel] = useState(field?.label ?? '');
  const [fieldType, setFieldType] = useState<string>(field?.fieldType ?? 'TEXT');
  const [isRequired, setIsRequired] = useState(Boolean(field?.isRequired));
  const [optionsText, setOptionsText] = useState<string>(
    Array.isArray(field?.options) ? String(field.options.join(', ')) : '',
  );
  const [orderIndex, setOrderIndex] = useState(String(field?.orderIndex ?? nextOrder));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const needsOptions = OPTION_TYPES.includes(fieldType);

  const save = async () => {
    if (saving) return;
    if (label.trim().length < 1) {
      setError('Enter a question label.');
      return;
    }
    const order = Number(orderIndex);
    if (!Number.isFinite(order) || order < 0 || !Number.isInteger(order)) {
      setError('Order must be a whole number of 0 or more.');
      return;
    }
    const options = optionsText
      .split(',')
      .map((option) => option.trim())
      .filter(Boolean);
    if (needsOptions && options.length < 2) {
      setError('Add at least two options separated by commas.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        label: label.trim(),
        fieldType,
        isRequired,
        orderIndex: order,
      };
      if (needsOptions) body.options = options;
      else if (editing) body.options = null;
      if (editing) {
        await registrationsApi.updateFormField(eventId, field.id, body);
      } else {
        await registrationsApi.createFormField(eventId, body);
      }
      toast.ok(editing ? 'Question updated.' : 'Question added.');
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not save the question.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="help-circle-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>{editing ? 'Edit question' : 'Add question'}</Text>
          <Text style={styles.modalSub}>Shown to participants during registration.</Text>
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
        <TextField
          label="Question label *"
          value={label}
          onChangeText={setLabel}
          placeholder="e.g. T-shirt size"
        />
        <ChipSelect
          label="Field type"
          value={fieldType}
          onChange={setFieldType}
          options={FIELD_TYPE_OPTIONS}
        />
        {needsOptions ? (
          <TextField
            label="Options *"
            value={optionsText}
            onChangeText={setOptionsText}
            placeholder="Small, Medium, Large"
            hint="Separate options with commas."
          />
        ) : null}
        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={styles.switchLabel}>Required</Text>
            <Text style={styles.switchHelp}>Participants must answer before continuing.</Text>
          </View>
          <Switch
            value={isRequired}
            onValueChange={setIsRequired}
            trackColor={{ false: colors.line2, true: colors.brand }}
            thumbColor="#FFFFFF"
          />
        </View>
        <TextField
          label="Display order"
          value={orderIndex}
          onChangeText={setOrderIndex}
          keyboardType="numeric"
          hint="Lower numbers appear first."
        />
        {error ? <Text style={styles.modalError}>{error}</Text> : null}
        <Button
          label={editing ? 'Save question' : 'Add question'}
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
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  infoCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  infoText: { flex: 1, fontSize: 12, lineHeight: 18, color: colors.ink2 },
  list: { gap: spacing.md },
  card: { gap: spacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  indexBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexText: { fontFamily: fonts.bold, fontSize: 12, fontWeight: '800', color: colors.brandStrong },
  cardCopy: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  cardSub: { fontSize: 11.5, color: colors.ink3 },
  optionsText: { fontSize: 11.5, lineHeight: 17, color: colors.ink2 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  actionButton: { flex: 1 },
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
  modalError: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchCopy: { flex: 1, minWidth: 0, gap: 2 },
  switchLabel: { fontSize: 12.5, fontWeight: '700', color: colors.ink2 },
  switchHelp: { fontSize: 11, lineHeight: 15.5, color: colors.ink3 },
});
