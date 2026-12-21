import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { departmentsApi, venuesApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { GlassModal } from '@/components/ui/GlassModal';
import { PressableScale } from '@/components/ui/PressableScale';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, glass, radii, spacing } from '@/theme';

export interface VenueFormValue {
  id?: string;
  name: string;
  location?: string | null;
  capacity?: number | null;
  description?: string | null;
  departmentId?: string | null;
  department?: { id?: string; code?: string; name?: string } | null;
  status?: string;
}

interface VenueFormModalProps {
  visible: boolean;
  venue?: VenueFormValue | null;
  onClose: () => void;
  onSaved: (venue: any) => void;
}

export function VenueFormModal({ visible, venue, onClose, onSaved }: VenueFormModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { can } = useAuth();
  const editing = Boolean(venue?.id);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [capacity, setCapacity] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formKey, setFormKey] = useState('');

  const nextKey = visible ? venue?.id ?? 'new' : '';
  if (nextKey !== formKey) {
    setFormKey(nextKey);
    if (visible) {
      setName(venue?.name ?? '');
      setLocation(venue?.location ?? '');
      setCapacity(venue?.capacity ? String(venue.capacity) : '');
      setDescription(venue?.description ?? '');
      setDepartmentId(venue?.departmentId ?? venue?.department?.id ?? '');
      setStatus(venue?.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE');
      setError(null);
    }
  }

  const canReadDepartments = can('department:read');
  const departmentsQuery = useQuery({
    queryKey: ['departments', 'active'],
    queryFn: () => departmentsApi.list({ limit: 100, status: 'ACTIVE' }),
    enabled: visible && canReadDepartments,
  });
  const departments = (departmentsQuery.data?.data ?? []) as {
    id: string;
    code: string;
    name: string;
  }[];

  const save = async () => {
    if (submitting) return;
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Venue name must be at least 2 characters.');
      return;
    }
    const capacityText = capacity.trim();
    const capacityNumber = capacityText ? Number(capacityText) : null;
    if (
      capacityText &&
      (!Number.isFinite(capacityNumber) || !Number.isInteger(capacityNumber) || (capacityNumber ?? 0) < 1)
    ) {
      setError('Capacity must be a whole number greater than 0.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      let saved;
      if (editing && venue?.id) {
        saved = await venuesApi.update(venue.id, {
          name: trimmedName,
          location: location.trim() || null,
          capacity: capacityNumber,
          description: description.trim() || null,
          departmentId: departmentId || null,
          status,
        });
      } else {
        const payload: Record<string, unknown> = {
          name: trimmedName,
          status: 'ACTIVE',
        };
        if (location.trim()) payload.location = location.trim();
        if (capacityNumber !== null) payload.capacity = capacityNumber;
        if (description.trim()) payload.description = description.trim();
        if (departmentId) payload.departmentId = departmentId;
        saved = await venuesApi.create(payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['venues'] });
      toast.ok(editing ? 'Venue updated.' : 'Venue added.');
      onSaved(saved);
    } catch (err) {
      const message = describeError(err, 'Could not save the venue.');
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GlassModal visible={visible} onClose={onClose} variant="sheet" closeOnBackdrop={!submitting}>
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <Ionicons
            name={editing ? 'create-outline' : 'add-circle-outline'}
            size={21}
            color={colors.brandStrong}
          />
        </View>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{editing ? 'Edit venue' : 'Add venue'}</Text>
          <Text style={styles.subtitle}>
            {editing ? venue?.name ?? 'Update room details' : 'Create a new campus room or hall'}
          </Text>
        </View>
        <PressableScale
          pressedScale={0.9}
          onPress={onClose}
          style={styles.closeButton}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={19} color={colors.ink2} />
        </PressableScale>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TextField
          label="Venue name *"
          placeholder="e.g. Main Auditorium"
          value={name}
          onChangeText={(text) => {
            setName(text);
            if (error) setError(null);
          }}
        />
        <TextField
          label="Location"
          placeholder="e.g. Academic Building 1, 2nd Floor"
          value={location}
          onChangeText={setLocation}
        />
        <TextField
          label="Capacity"
          placeholder="e.g. 250"
          keyboardType="numeric"
          value={capacity}
          onChangeText={setCapacity}
        />
        <TextField
          label="Description"
          placeholder="Short note about the room and its facilities"
          value={description}
          onChangeText={setDescription}
          multiline
        />

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Owning department</Text>
          <View style={styles.chipWrap}>
            <PressableScale
              pressedScale={0.95}
              onPress={() => setDepartmentId('')}
              style={[styles.chip, !departmentId && styles.chipActive]}
            >
              <Text style={[styles.chipText, !departmentId && styles.chipTextActive]}>
                University-wide
              </Text>
            </PressableScale>
            {departments.map((department) => {
              const active = departmentId === department.id;
              return (
                <PressableScale
                  key={department.id}
                  pressedScale={0.95}
                  onPress={() => setDepartmentId(department.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {department.code}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        {editing ? (
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Status</Text>
            <View style={styles.statusRow}>
              {(['ACTIVE', 'INACTIVE'] as const).map((option) => {
                const active = status === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => setStatus(option)}
                    style={[styles.statusButton, active && styles.statusButtonActive]}
                  >
                    <Text
                      style={[styles.statusText, active && styles.statusTextActive]}
                    >
                      {option === 'ACTIVE' ? 'Active' : 'Inactive'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={16} color={colors.badInk} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.actions}>
        <Button
          label="Cancel"
          variant="secondary"
          onPress={onClose}
          disabled={submitting}
          style={styles.actionButton}
        />
        <Button
          label={editing ? 'Save changes' : 'Add venue'}
          onPress={() => void save()}
          loading={submitting}
          disabled={submitting}
          style={styles.actionButton}
        />
      </View>
    </GlassModal>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  headerCopy: { flex: 1, minWidth: 0, gap: 2 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
    color: colors.ink,
  },
  subtitle: { fontSize: 11.5, color: colors.ink3 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceSoft,
    borderWidth: 1,
    borderColor: glass.borderMuted,
  },
  scroll: { maxHeight: 430 },
  form: { gap: spacing.md, paddingBottom: spacing.xs },
  field: { gap: 6 },
  fieldLabel: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.ink2,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  chipText: { fontSize: 11.5, fontWeight: '700', color: colors.ink2 },
  chipTextActive: { color: '#FFFFFF' },
  statusRow: { flexDirection: 'row', gap: 7 },
  statusButton: {
    flex: 1,
    height: 36,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
  },
  statusButtonActive: { backgroundColor: glass.brandTint, borderColor: colors.brand },
  statusText: { fontSize: 12, fontWeight: '700', color: colors.ink3 },
  statusTextActive: { color: colors.brandStrong },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.badWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  actionButton: { flex: 1 },
});
