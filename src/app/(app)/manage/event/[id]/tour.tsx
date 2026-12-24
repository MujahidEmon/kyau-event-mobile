import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, toursApi } from '@/api/endpoints';
import { describeError, toApiError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { GlassModal } from '@/components/ui/GlassModal';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime } from '@/lib/format';

export default function EventTourScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { canForEvent } = useAuth();

  const [stopModal, setStopModal] = useState(false);
  const [groupModal, setGroupModal] = useState(false);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });
  const tourQuery = useQuery({
    queryKey: ['event-tour', eventId],
    queryFn: () => toursApi.get(String(eventId)),
    enabled: Boolean(eventId),
    retry: false,
  });

  const departmentId = eventQuery.data?.departmentId ?? null;
  const canEdit = canForEvent('event:update', eventId, departmentId);

  const apiError = tourQuery.error ? toApiError(tourQuery.error) : null;
  const status = (tourQuery.error as any)?.response?.status;
  const errorCode = apiError?.code ?? '';
  const notATour = errorCode === 'not_a_tour_event';
  const missing = status === 404 || errorCode === 'not_found' || errorCode === 'not_found_error';

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['event-tour', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['event', eventId] });
  };

  const deleteStop = async (item: any) => {
    const ok = await confirm({
      title: 'Remove stop',
      message: `Remove "${item.activity}" from the itinerary?`,
      confirmLabel: 'Remove',
      danger: true,
      icon: 'trash-outline',
    });
    if (!ok) return;
    try {
      await toursApi.deleteItineraryItem(String(eventId), item.id);
      toast.ok('Stop removed.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not remove the stop.'));
    }
  };

  const deleteGroup = async (group: any) => {
    const ok = await confirm({
      title: 'Remove travel group',
      message: `Remove "${group.name}"?`,
      confirmLabel: 'Remove',
      danger: true,
      icon: 'trash-outline',
    });
    if (!ok) return;
    try {
      await toursApi.deleteGroup(String(eventId), group.id);
      toast.ok('Group removed.');
      invalidate();
    } catch (error) {
      toast.error(describeError(error, 'Could not remove the group.'));
    }
  };

  if (tourQuery.isLoading) {
    return (
      <Screen>
        <SkeletonDetail />
      </Screen>
    );
  }

  if (notATour) {
    return (
      <Screen>
        <View style={styles.topRow}>
          <View style={{ width: 40, height: 40 }} />
          <View style={styles.topText}>
            <Text style={styles.topTitle}>Tour</Text>
          </View>
        </View>
        <Card>
          <EmptyState
            icon="location-outline"
            title="This event is not a department tour"
            message="Tours are available only for events in the Department Tour category."
          />
        </Card>
      </Screen>
    );
  }

  if (tourQuery.isError && !missing) {
    return (
      <Screen>
        <Card>
          <ErrorState
            message="Could not load the tour plan."
            onRetry={() => void tourQuery.refetch()}
          />
        </Card>
      </Screen>
    );
  }

  if (missing && !canEdit) {
    return (
      <Screen>
        <View style={styles.topRow}>
          <View style={{ width: 40, height: 40 }} />
          <View style={styles.topText}>
            <Text style={styles.topTitle}>Tour</Text>
          </View>
        </View>
        <Card>
          <EmptyState
            icon="map-outline"
            title="No tour plan yet"
            message="The organizer has not added destination, itinerary or travel groups yet."
          />
        </Card>
      </Screen>
    );
  }

  const tour = tourQuery.data ?? null;
  const itinerary = [...(tour?.itinerary ?? [])].sort(
    (left: any, right: any) => (left.orderIndex ?? 0) - (right.orderIndex ?? 0),
  );
  const groups = tour?.groups ?? [];

  return (
    <Screen
      refreshing={tourQuery.isRefetching}
      onRefresh={() => {
        void tourQuery.refetch();
        void eventQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Tour</Text>
        </View>
        <Badge label={canEdit ? 'Editable' : 'View only'} tone={canEdit ? 'brand' : 'quiet'} dot={false} />
      </View>

      <TourDetailsForm
        key={tour?.id ?? 'new-tour'}
        eventId={String(eventId)}
        tour={tour}
        canEdit={canEdit}
        onSaved={invalidate}
      />

      <Card style={styles.card}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="map-outline" size={18} color={colors.brandStrong} />
            <Text style={styles.sectionTitle}>Itinerary</Text>
          </View>
          {canEdit ? (
            <Button
              label="Add stop"
              size="sm"
              icon="add-outline"
              onPress={() => setStopModal(true)}
            />
          ) : null}
        </View>
        {itinerary.length === 0 ? (
          <Text style={styles.muted}>No stops added yet.</Text>
        ) : (
          <View style={styles.list}>
            {itinerary.map((item: any) => (
              <View key={item.id} style={styles.itemRow}>
                <View style={styles.itemCopy}>
                  <Text style={styles.itemTitle}>{item.activity}</Text>
                  <Text style={styles.itemMeta}>
                    {[item.location, item.startAt ? formatDateTime(item.startAt) : null]
                      .filter(Boolean)
                      .join(' · ') || 'No time set'}
                  </Text>
                </View>
                {canEdit ? (
                  <Pressable onPress={() => void deleteStop(item)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={18} color={colors.badInk} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </Card>

      <Card style={styles.card}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="bus-outline" size={18} color={colors.brandStrong} />
            <Text style={styles.sectionTitle}>Travel groups</Text>
          </View>
          {canEdit ? (
            <Button
              label="Add group"
              size="sm"
              icon="add-outline"
              onPress={() => setGroupModal(true)}
            />
          ) : null}
        </View>
        {groups.length === 0 ? (
          <Text style={styles.muted}>No travel groups yet.</Text>
        ) : (
          <View style={styles.list}>
            {groups.map((group: any) => (
              <View key={group.id} style={styles.itemRow}>
                <View style={styles.itemCopy}>
                  <Text style={styles.itemTitle}>{group.name}</Text>
                  <Text style={styles.itemMeta}>
                    {[
                      group.capacity ? `${group.capacity} seats` : null,
                      group.vehicleInfo,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'No capacity set'}
                  </Text>
                </View>
                {canEdit ? (
                  <Pressable onPress={() => void deleteGroup(group)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={18} color={colors.badInk} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </Card>

      {stopModal ? (
        <StopModal
          eventId={String(eventId)}
          nextOrder={itinerary.length}
          onClose={() => setStopModal(false)}
          onSaved={() => {
            setStopModal(false);
            invalidate();
          }}
        />
      ) : null}

      {groupModal ? (
        <GroupModal
          eventId={String(eventId)}
          onClose={() => setGroupModal(false)}
          onSaved={() => {
            setGroupModal(false);
            invalidate();
          }}
        />
      ) : null}
    </Screen>
  );
}

function TourDetailsForm({
  eventId,
  tour,
  canEdit,
  onSaved,
}: {
  eventId: string;
  tour: any | null;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [destination, setDestination] = useState(tour?.destination ?? '');
  const [description, setDescription] = useState(tour?.description ?? '');
  const [consentRequired, setConsentRequired] = useState(Boolean(tour?.consentRequired));
  const [supervisorName, setSupervisorName] = useState(tour?.supervisor?.name ?? '');
  const [supervisorContact, setSupervisorContact] = useState(tour?.supervisor?.contact ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (destination.trim().length < 2) {
      setError('Destination must be at least 2 characters.');
      return;
    }
    if (supervisorContact.trim() && !supervisorName.trim()) {
      setError('Enter the supervisor name for this contact.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await toursApi.save(eventId, {
        destination: destination.trim(),
        consentRequired,
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(supervisorName.trim() ? { supervisorName: supervisorName.trim() } : {}),
        ...(supervisorContact.trim() ? { supervisorContact: supervisorContact.trim() } : {}),
      });
      toast.ok('Tour details saved.');
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not save tour details.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.sectionTitleRow}>
        <Ionicons name="location-outline" size={18} color={colors.brandStrong} />
        <Text style={styles.sectionTitle}>Tour details</Text>
      </View>
      <TextField
        label="Destination *"
        value={destination}
        editable={canEdit}
        onChangeText={setDestination}
        placeholder="e.g. Cox's Bazar"
      />
      <TextField
        label="Description"
        value={description}
        editable={canEdit}
        onChangeText={setDescription}
        multiline
        placeholder="Overview of the tour"
      />
      <View style={styles.switchRow}>
        <View style={styles.switchCopy}>
          <Text style={styles.switchLabel}>Consent required</Text>
          <Text style={styles.switchHelp}>Participants must provide guardian consent.</Text>
        </View>
        <Switch
          value={consentRequired}
          onValueChange={setConsentRequired}
          disabled={!canEdit}
          trackColor={{ false: colors.line2, true: colors.brand }}
          thumbColor="#FFFFFF"
        />
      </View>
      <TextField
        label="Supervisor name"
        value={supervisorName}
        editable={canEdit}
        onChangeText={setSupervisorName}
        placeholder="e.g. Dr. Ayesha Rahman"
      />
      <TextField
        label="Supervisor contact"
        value={supervisorContact}
        editable={canEdit}
        onChangeText={setSupervisorContact}
        placeholder="Phone number"
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {canEdit ? (
        <Button
          label="Save tour details"
          icon="checkmark-outline"
          loading={saving}
          disabled={saving}
          fullWidth
          onPress={() => void save()}
        />
      ) : null}
    </Card>
  );
}

function StopModal({
  eventId,
  nextOrder,
  onClose,
  onSaved,
}: {
  eventId: string;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [activity, setActivity] = useState('');
  const [location, setLocation] = useState('');
  const [startAt, setStartAt] = useState<Date | null>(null);
  const [orderIndex, setOrderIndex] = useState(String(nextOrder));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (!activity.trim()) {
      setError('Describe the activity.');
      return;
    }
    const order = Number(orderIndex);
    if (!Number.isFinite(order) || order < 0 || !Number.isInteger(order)) {
      setError('Order must be a whole number of 0 or more.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await toursApi.addItineraryItem(eventId, {
        activity: activity.trim(),
        ...(location.trim() ? { location: location.trim() } : {}),
        ...(startAt ? { startAt: startAt.toISOString() } : {}),
        orderIndex: order,
      });
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not add the stop.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="map-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>Add itinerary stop</Text>
          <Text style={styles.modalSub}>Lower order numbers appear first.</Text>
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
        <TextField label="Activity *" value={activity} onChangeText={setActivity} />
        <TextField label="Location" value={location} onChangeText={setLocation} />
        <DateTimeField label="Start time (optional)" value={startAt} onChange={setStartAt} />
        <TextField
          label="Order"
          value={orderIndex}
          onChangeText={setOrderIndex}
          keyboardType="numeric"
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label="Add stop"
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

function GroupModal({
  eventId,
  onClose,
  onSaved,
}: {
  eventId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (!name.trim()) {
      setError('Enter a group name.');
      return;
    }
    const capacityText = capacity.trim();
    const capacityNumber = capacityText ? Number(capacityText) : undefined;
    if (
      capacityText &&
      (!Number.isFinite(capacityNumber) || !Number.isInteger(capacityNumber) || (capacityNumber ?? 0) < 0)
    ) {
      setError('Capacity must be a whole number of 0 or more.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await toursApi.addGroup(eventId, {
        name: name.trim(),
        ...(capacityNumber !== undefined ? { capacity: capacityNumber } : {}),
        ...(vehicleInfo.trim() ? { vehicleInfo: vehicleInfo.trim() } : {}),
      });
      onSaved();
    } catch (err) {
      setError(describeError(err, 'Could not add the travel group.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="bus-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>Add travel group</Text>
          <Text style={styles.modalSub}>Create a group for each bus or cohort.</Text>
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
        <TextField label="Group name *" value={name} onChangeText={setName} placeholder="Bus 1" />
        <TextField
          label="Capacity"
          value={capacity}
          onChangeText={setCapacity}
          keyboardType="numeric"
          placeholder="40"
        />
        <TextField
          label="Vehicle info"
          value={vehicleInfo}
          onChangeText={setVehicleInfo}
          placeholder="e.g. AC Bus · Plate DHA-1234"
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label="Add group"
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
  card: { gap: spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  list: { gap: spacing.sm },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
  },
  itemCopy: { flex: 1, minWidth: 0, gap: 2 },
  itemTitle: { fontFamily: fonts.bold, fontSize: 13, fontWeight: '700', color: colors.ink },
  itemMeta: { fontSize: 11.5, color: colors.ink3 },
  muted: { fontSize: 12, color: colors.ink3 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchCopy: { flex: 1, minWidth: 0, gap: 2 },
  switchLabel: { fontSize: 12.5, fontWeight: '700', color: colors.ink2 },
  switchHelp: { fontSize: 11, lineHeight: 15.5, color: colors.ink3 },
  errorText: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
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
});
