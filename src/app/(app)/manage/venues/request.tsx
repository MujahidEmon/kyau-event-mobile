import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, venuesApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, ErrorState } from '@/components/ui/States';
import { SkeletonForm } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { StaffEventPicker } from '@/components/staff/StaffEventPicker';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime } from '@/lib/format';

export default function VenueRequestScreen() {
  const { eventId } = useLocalSearchParams<{ eventId?: string }>();
  const id = Array.isArray(eventId) ? eventId[0] : eventId;
  const router = useRouter();
  const { can } = useAuth();

  if (!can('venue:request')) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Venue requests are not available to you"
            message="Requesting a room requires the venue:request permission for your department."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  if (!id) {
    return (
      <StaffEventPicker
        title="Request a venue"
        subtitle="Select the event that needs a room"
        icon="business-outline"
        anyPermissions={['venue:request']}
        onSelect={(event) =>
          router.push(`/manage/venues/request?eventId=${event.id}` as never)
        }
      />
    );
  }

  return <VenueRequestForm eventId={id} />;
}

function VenueRequestForm({ eventId }: { eventId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [selectedVenueId, setSelectedVenueId] = useState('');
  const [purpose, setPurpose] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(eventId),
  });
  const venuesQuery = useQuery({
    queryKey: ['venues', 'active'],
    queryFn: () => venuesApi.list({ limit: 100, status: 'ACTIVE' }),
  });

  const venues = venuesQuery.data?.data ?? [];
  const event = eventQuery.data;

  const submit = async () => {
    if (submitting) return;
    if (!selectedVenueId) {
      setError('Choose a venue for this event.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await venuesApi.requestAllocation(eventId, {
        venueId: selectedVenueId,
        ...(purpose.trim() ? { purpose: purpose.trim() } : {}),
      });
      toast.ok('Venue request submitted for approval.');
      void queryClient.invalidateQueries({ queryKey: ['venue-allocations'] });
      void queryClient.invalidateQueries({ queryKey: ['venues'] });
      router.replace('/manage/venues' as never);
    } catch (err) {
      const message = describeError(err, 'Could not submit the venue request.');
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (eventQuery.isLoading || venuesQuery.isLoading) {
    return (
      <Screen>
        <SkeletonForm />
      </Screen>
    );
  }

  if (eventQuery.isError || !event || venuesQuery.isError) {
    return (
      <Screen>
        <ErrorState
          title="Request unavailable"
          message="Could not load the event or venue catalogue."
          onRetry={() => {
            void eventQuery.refetch();
            void venuesQuery.refetch();
          }}
        />
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.topRow}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Request a venue</Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {event.title}
          </Text>
        </View>
      </View>

      <Card tone="surface2" style={styles.eventCard}>
        <Text style={styles.eventTitle}>{event.title}</Text>
        <Text style={styles.eventMeta}>
          {formatDateTime(event.startAt)} → {formatDateTime(event.endAt)}
        </Text>
        <Text style={styles.eventMeta}>
          {event.department ? `${event.department.code} · ${event.department.name}` : ''}
        </Text>
      </Card>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Choose a venue</Text>
        <Badge label={`${venues.length} rooms`} tone="quiet" dot={false} />
      </View>

      {venues.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>No active venues are available in the catalogue.</Text>
        </Card>
      ) : (
        <View style={styles.list}>
          {venues.map((venue: any) => {
            const selected = selectedVenueId === venue.id;
            return (
              <Pressable
                key={venue.id}
                onPress={() => {
                  setSelectedVenueId(venue.id);
                  setError(null);
                }}
                style={[styles.venueCard, selected && styles.venueCardSelected]}
              >
                <View style={styles.venueTop}>
                  <View style={styles.venueIcon}>
                    <Ionicons
                      name="business-outline"
                      size={19}
                      color={selected ? '#FFFFFF' : colors.brandStrong}
                    />
                  </View>
                  <View style={styles.venueBody}>
                    <Text style={styles.venueName} numberOfLines={2}>
                      {venue.name}
                    </Text>
                    <Text style={styles.venueMeta} numberOfLines={1}>
                      {venue.location ?? 'Location not set'}
                      {venue.capacity ? ` · ${venue.capacity} seats` : ''}
                    </Text>
                    <Text style={styles.venueMeta} numberOfLines={1}>
                      {venue.department ? `${venue.department.code} room` : 'University-wide'}
                    </Text>
                  </View>
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={selected ? colors.brand : colors.ink4}
                  />
                </View>
                {venue.nextBooking ? (
                  <Text style={styles.bookingNote}>
                    Next booking: {venue.nextBooking.eventTitle} ·{' '}
                    {formatDateTime(venue.nextBooking.startAt)}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}

      <TextField
        label="Purpose (optional)"
        placeholder="e.g. Main stage, registration desk"
        value={purpose}
        onChangeText={setPurpose}
        multiline
      />

      {error ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={16} color={colors.badInk} />
          <Text style={styles.errorBannerText}>{error}</Text>
        </View>
      ) : null}

      <Button
        label={submitting ? 'Submitting request…' : 'Submit venue request'}
        icon="send-outline"
        loading={submitting}
        disabled={submitting || !selectedVenueId}
        onPress={() => void submit()}
        fullWidth
      />
      <Text style={styles.footNote}>
        The request will be reviewed by a Super Admin. The room is booked only after approval.
      </Text>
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
  eventCard: { gap: 3 },
  eventTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '700', color: colors.ink },
  eventMeta: { fontSize: 11.5, color: colors.ink3 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '700', color: colors.ink },
  emptyText: { fontSize: 12.5, color: colors.ink3 },
  list: { gap: spacing.sm },
  venueCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1.5,
    borderColor: 'transparent',
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  venueCardSelected: { borderColor: colors.brand, backgroundColor: '#F4FBF7' },
  venueTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  venueIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  venueBody: { flex: 1, minWidth: 0, gap: 2 },
  venueName: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  venueMeta: { fontSize: 11.5, color: colors.ink3 },
  bookingNote: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.accentStrong,
    backgroundColor: colors.accentWash,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.badWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorBannerText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  footNote: { fontSize: 11.5, lineHeight: 17, color: colors.ink3, textAlign: 'center' },
});
