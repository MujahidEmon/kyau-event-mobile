import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { attendanceApi, eventsApi, ticketsApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { ReportPdfButton } from '@/components/reports/ReportPdfButton';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChipSelect } from '@/components/ui/ChipSelect';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { GlassModal } from '@/components/ui/GlassModal';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime, titleCase } from '@/lib/format';

export default function EventAttendanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { canAny, canForEvent } = useAuth();

  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [correcting, setCorrecting] = useState<any | null>(null);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });
  const departmentId = eventQuery.data?.departmentId ?? null;
  const canReadRoster = canForEvent('attendance:read_assigned', eventId, departmentId);
  const canManual = canForEvent('attendance:manual_checkin', eventId, departmentId);
  const canCorrect = canForEvent('attendance:correct', eventId, departmentId);
  const canScan =
    canForEvent('attendance:checkin', eventId, departmentId) ||
    canForEvent('attendance:manual_checkin', eventId, departmentId);

  const rosterQuery = useQuery({
    queryKey: ['attendance-roster', eventId, search, method],
    queryFn: () =>
      attendanceApi.eventAttendance(String(eventId), {
        limit: 100,
        ...(search.trim() ? { q: search.trim() } : {}),
        ...(method ? { method } : {}),
      }),
    enabled: Boolean(eventId) && canReadRoster,
    retry: false,
  });

  const coarseAllowed = canAny([
    'attendance:read_assigned',
    'attendance:checkin',
    'attendance:manual_checkin',
    'attendance:correct',
  ]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['attendance-roster', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['attendance', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  if (!coarseAllowed) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Attendance is not available to you"
            message="Attendance tools require attendance access for this event."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  const records = rosterQuery.data?.data ?? [];
  const namesIncluded = rosterQuery.data?.meta?.namesIncluded !== false;

  return (
    <Screen
      refreshing={rosterQuery.isRefetching || eventQuery.isRefetching}
      onRefresh={() => {
        void eventQuery.refetch();
        void rosterQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Attendance</Text>
        </View>
        {canScan ? (
          <Button
            label="Scanner"
            size="sm"
            icon="scan-outline"
            variant="secondary"
            onPress={() => router.push(`/manage/checkin?eventId=${eventId}` as never)}
          />
        ) : null}
      </View>

      {eventQuery.isLoading ? (
        <SkeletonList rows={3} />
      ) : (
        <>
          {canManual ? (
            <Button
              label="Manual check-in"
              icon="checkmark-circle-outline"
              fullWidth
              onPress={() => setManualOpen(true)}
            />
          ) : null}

          <ReportPdfButton
            kind="attendance"
            eventId={String(eventId)}
            departmentId={departmentId}
            label="Download attendance PDF"
          />

          {!canReadRoster ? (
            <Card tone="surface2">
              <Text style={styles.muted}>
                Your role can scan tickets, but viewing the attendance roster requires
                attendance:read_assigned.
              </Text>
            </Card>
          ) : (
            <>
              <TextField
                placeholder="Search participant name"
                icon="search-outline"
                value={search}
                onChangeText={setSearch}
                autoCorrect={false}
                returnKeyType="search"
              />
              <ChipSelect
                options={[
                  { value: '', label: 'All methods' },
                  { value: 'QR', label: 'QR' },
                  { value: 'MANUAL', label: 'Manual' },
                ]}
                value={method}
                onChange={setMethod}
              />

              {!namesIncluded ? (
                <Card tone="surface2" style={styles.infoCard}>
                  <Ionicons name="eye-off-outline" size={17} color={colors.ink3} />
                  <Text style={styles.infoText}>
                    Participant names are hidden for your role; registration IDs are shown instead.
                  </Text>
                </Card>
              ) : null}

              {rosterQuery.isLoading ? (
                <SkeletonList rows={4} />
              ) : rosterQuery.isError ? (
                <Card>
                  <ErrorState
                    message="Could not load the attendance roster."
                    onRetry={() => void rosterQuery.refetch()}
                  />
                </Card>
              ) : records.length === 0 ? (
                <Card>
                  <EmptyState
                    icon="qr-code-outline"
                    title="No check-ins yet"
                    message="Scanned and manually checked-in participants will appear here."
                  />
                </Card>
              ) : (
                <View style={styles.list}>
                  {records.map((record: any) => {
                    const registrationId = record.registration?.id ?? record.registrationId;
                    const name =
                      record.registration?.user?.fullName ??
                      (canCorrect ? 'Participant' : 'Name hidden');
                    return (
                      <Card key={record.id} style={styles.card}>
                        <View style={styles.cardTop}>
                          <View style={styles.avatar}>
                            <Ionicons
                              name="person-outline"
                              size={18}
                              color={colors.brandStrong}
                            />
                          </View>
                          <View style={styles.cardCopy}>
                            <Text style={styles.name} numberOfLines={1}>
                              {name}
                            </Text>
                            <Text style={styles.sub} numberOfLines={1}>
                              {registrationId ? `REG · ${String(registrationId).slice(0, 8).toUpperCase()}` : 'Registration'}
                            </Text>
                          </View>
                          <Badge
                            label={titleCase(record.method ?? 'QR')}
                            tone={record.method === 'MANUAL' ? 'warn' : 'brand'}
                            dot={false}
                          />
                        </View>
                        <View style={styles.metaRow}>
                          <Ionicons name="time-outline" size={14} color={colors.ink3} />
                          <Text style={styles.metaText}>
                            Checked in {formatDateTime(record.checkedInAt)}
                            {record.checkedInBy?.fullName
                              ? ` · by ${record.checkedInBy.fullName}`
                              : ''}
                          </Text>
                        </View>
                        {canCorrect ? (
                          <Button
                            label="Correct attendance"
                            size="sm"
                            variant="secondary"
                            icon="create-outline"
                            onPress={() => setCorrecting(record)}
                          />
                        ) : null}
                      </Card>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </>
      )}

      {manualOpen ? (
        <ManualCheckinModal
          eventId={String(eventId)}
          onClose={() => setManualOpen(false)}
          onDone={() => {
            setManualOpen(false);
            invalidate();
          }}
        />
      ) : null}

      {correcting ? (
        <CorrectionModal
          record={correcting}
          onClose={() => setCorrecting(null)}
          onDone={() => {
            setCorrecting(null);
            toast.ok('Attendance corrected.');
            invalidate();
          }}
        />
      ) : null}
    </Screen>
  );
}

function ManualCheckinModal({
  eventId,
  onClose,
  onDone,
}: {
  eventId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<any | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const lookupQuery = useQuery({
    queryKey: ['attendance-lookup', eventId, query],
    queryFn: () => attendanceApi.lookup(eventId, { limit: 25, ...(query.trim() ? { q: query.trim() } : {}) }),
    retry: false,
  });
  const participants = lookupQuery.data ?? [];

  const submit = async () => {
    if (saving) return;
    if (!selected) {
      setError('Choose a participant to check in.');
      return;
    }
    if (reason.trim().length < 5) {
      setError('Enter a reason of at least 5 characters.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await ticketsApi.manualCheckIn(eventId, selected.registrationId, reason.trim());
      onDone();
    } catch (err) {
      setError(describeError(err, 'Could not check in the participant.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="person-add-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>Manual check-in</Text>
          <Text style={styles.modalSub}>Find a registered participant and record the reason.</Text>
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
          label="Search participant"
          placeholder="Name or student ID"
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setSelected(null);
          }}
          icon="search-outline"
        />
        {lookupQuery.isLoading ? (
          <Text style={styles.muted}>Searching…</Text>
        ) : lookupQuery.isError ? (
          <Text style={styles.errorText}>Could not load participants.</Text>
        ) : participants.length === 0 ? (
          <Text style={styles.muted}>No matching participants.</Text>
        ) : (
          <View style={styles.participantList}>
            {participants.map((participant: any) => {
              const active = selected?.registrationId === participant.registrationId;
              return (
                <Pressable
                  key={participant.registrationId}
                  onPress={() => {
                    setSelected(participant);
                    setError(null);
                  }}
                  style={[styles.participantRow, active && styles.participantRowActive]}
                  disabled={participant.checkedIn}
                >
                  <View style={styles.participantCopy}>
                    <Text style={styles.participantName} numberOfLines={1}>
                      {participant.participantName}
                    </Text>
                    <Text style={styles.participantSub} numberOfLines={1}>
                      {participant.studentId ?? 'No student ID'} · {titleCase(participant.status)}
                    </Text>
                  </View>
                  {participant.checkedIn ? (
                    <Badge label="Checked in" tone="ok" dot={false} />
                  ) : active ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.brand} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}
        <TextField
          label="Reason *"
          placeholder="e.g. Ticket QR could not be scanned"
          value={reason}
          onChangeText={setReason}
          multiline
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label="Check in participant"
          icon="checkmark-circle-outline"
          loading={saving}
          disabled={saving || !selected}
          fullWidth
          onPress={() => void submit()}
        />
      </ScrollView>
    </GlassModal>
  );
}

function CorrectionModal({
  record,
  onClose,
  onDone,
}: {
  record: any;
  onClose: () => void;
  onDone: () => void;
}) {
  const [correctionType, setCorrectionType] = useState<'UNDO' | 'EDIT'>('UNDO');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState(record.method ?? 'QR');
  const [checkedInAt, setCheckedInAt] = useState<Date | null>(
    record.checkedInAt ? new Date(record.checkedInAt) : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (saving) return;
    if (reason.trim().length < 5) {
      setError('Enter a reason of at least 5 characters.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await attendanceApi.correct(record.id, {
        correctionType,
        reason: reason.trim(),
        ...(correctionType === 'EDIT'
          ? {
              method: method as 'QR' | 'MANUAL',
              ...(checkedInAt ? { checkedInAt: checkedInAt.toISOString() } : {}),
            }
          : {}),
      });
      onDone();
    } catch (err) {
      setError(describeError(err, 'Could not correct attendance.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassModal visible onClose={onClose} variant="sheet" closeOnBackdrop={!saving}>
      <View style={styles.modalHeader}>
        <View style={styles.modalIcon}>
          <Ionicons name="create-outline" size={20} color={colors.brandStrong} />
        </View>
        <View style={styles.modalHeaderText}>
          <Text style={styles.modalTitle}>Correct attendance</Text>
          <Text style={styles.modalSub}>
            {record.registration?.user?.fullName ?? 'Participant'} · corrections are audited.
          </Text>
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
          label="Correction type"
          value={correctionType}
          onChange={(value) => setCorrectionType(value as 'UNDO' | 'EDIT')}
          options={[
            { value: 'UNDO', label: 'Undo check-in' },
            { value: 'EDIT', label: 'Edit record' },
          ]}
          hint={
            correctionType === 'UNDO'
              ? 'Removes the check-in record and frees the ticket for a new check-in.'
              : 'Update the check-in method and/or time within the event window.'
          }
        />
        {correctionType === 'EDIT' ? (
          <>
            <ChipSelect
              label="Method"
              value={method}
              onChange={setMethod}
              options={[
                { value: 'QR', label: 'QR' },
                { value: 'MANUAL', label: 'Manual' },
              ]}
            />
            <DateTimeField
              label="Check-in time"
              value={checkedInAt}
              onChange={setCheckedInAt}
            />
          </>
        ) : null}
        <TextField
          label="Reason *"
          placeholder="Explain why this correction is being made"
          value={reason}
          onChangeText={setReason}
          multiline
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Button
          label={correctionType === 'UNDO' ? 'Undo check-in' : 'Save correction'}
          variant={correctionType === 'UNDO' ? 'danger' : 'primary'}
          icon="checkmark-outline"
          loading={saving}
          disabled={saving}
          fullWidth
          onPress={() => void submit()}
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
  list: { gap: spacing.sm },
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
  cardCopy: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  sub: { fontSize: 11, color: colors.ink3 },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  metaText: { flex: 1, fontSize: 11.5, lineHeight: 17, color: colors.ink3 },
  muted: { fontSize: 12, lineHeight: 18, color: colors.ink3 },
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
  participantList: { gap: spacing.xs, maxHeight: 230 },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  participantRowActive: { borderColor: colors.brand, backgroundColor: colors.brandWash },
  participantCopy: { flex: 1, minWidth: 0, gap: 1 },
  participantName: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  participantSub: { fontSize: 10.5, color: colors.ink3 },
});
