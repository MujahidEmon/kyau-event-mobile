import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { venuesApi } from '@/api/endpoints';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';

export default function VenueScheduleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const venueId = Array.isArray(id) ? id[0] : id;
  const scheduleQuery = useQuery({
    queryKey: ['venue-schedule', venueId],
    queryFn: () => venuesApi.schedule(String(venueId)),
    enabled: Boolean(venueId),
  });

  if (scheduleQuery.isLoading) {
    return (
      <Screen>
        <SkeletonDetail />
      </Screen>
    );
  }

  if (scheduleQuery.isError || !scheduleQuery.data) {
    return (
      <Screen>
        <Card>
          <ErrorState
            message="Could not load this venue's schedule."
            onRetry={() => void scheduleQuery.refetch()}
          />
        </Card>
      </Screen>
    );
  }

  const venue = scheduleQuery.data.venue;
  const bookings = scheduleQuery.data.bookings ?? [];

  return (
    <Screen
      refreshing={scheduleQuery.isRefetching}
      onRefresh={() => void scheduleQuery.refetch()}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Venue schedule</Text>
        </View>
        <Badge
          label={venue.booked ? 'Booked now' : titleCase(venue.status ?? 'ACTIVE')}
          tone={venue.booked ? 'warn' : statusTone(venue.status ?? 'ACTIVE')}
        />
      </View>

      <Card style={styles.card}>
        <View style={styles.venueHeader}>
          <View style={styles.icon}>
            <Ionicons name="business-outline" size={22} color={colors.brandStrong} />
          </View>
          <View style={styles.venueCopy}>
            <Text style={styles.venueName}>{venue.name}</Text>
            <Text style={styles.venueSub}>
              {venue.location ?? 'Location not set'}
              {venue.department?.code ? ` · ${venue.department.code}` : ' · University-wide'}
            </Text>
          </View>
        </View>
        <View style={styles.metaGrid}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Capacity</Text>
            <Text style={styles.metaValue}>{venue.capacity ?? '—'}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Upcoming bookings</Text>
            <Text style={styles.metaValue}>{bookings.length}</Text>
          </View>
        </View>
        {venue.description ? <Text style={styles.description}>{venue.description}</Text> : null}
      </Card>

      <Card style={styles.card}>
        <View style={styles.sectionTitleRow}>
          <Ionicons name="calendar-outline" size={18} color={colors.brandStrong} />
          <Text style={styles.sectionTitle}>Upcoming approved bookings</Text>
        </View>
        {bookings.length === 0 ? (
          <EmptyState
            icon="calendar-clear-outline"
            title="No upcoming bookings"
            message="Approved allocations for this venue will appear here."
          />
        ) : (
          <View style={styles.list}>
            {bookings.map((booking: any) => (
              <View key={booking.id} style={styles.booking}>
                <Text style={styles.bookingTitle}>
                  {booking.event?.title ?? booking.purpose ?? 'Booked event'}
                </Text>
                <Text style={styles.bookingMeta}>
                  {formatDateTime(booking.startAt)} → {formatDateTime(booking.endAt)}
                </Text>
                {booking.purpose && booking.event?.title ? (
                  <Text style={styles.bookingMeta}>Purpose: {booking.purpose}</Text>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  card: { gap: spacing.md },
  venueHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  venueCopy: { flex: 1, minWidth: 0, gap: 2 },
  venueName: { fontFamily: fonts.bold, fontSize: 17, fontWeight: '800', color: colors.ink },
  venueSub: { fontSize: 11.5, color: colors.ink3 },
  metaGrid: { flexDirection: 'row', gap: spacing.sm },
  metaItem: {
    flex: 1,
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: 2,
  },
  metaLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.ink3,
  },
  metaValue: { fontSize: 13, fontWeight: '700', color: colors.ink },
  description: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink2 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  list: { gap: spacing.sm },
  booking: {
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: 3,
  },
  bookingTitle: { fontFamily: fonts.bold, fontSize: 13, fontWeight: '700', color: colors.ink },
  bookingMeta: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3 },
});
