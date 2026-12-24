import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { venuesApi } from '@/api/endpoints';
import { colors, radii } from '@/theme';
import { bookingDays, venueBookingNotes, type VenueBooking } from '@/lib/venue-booking';

interface VenueBookingNoteProps {
  venueId: string;
  startAt: Date | null;
  endAt: Date | null;
  /** The event being edited; its own booking is not a clash. */
  eventId?: string | null;
}

/** Short note under the venue field when the room is taken on the chosen date. */
export function VenueBookingNote({ venueId, startAt, endAt, eventId }: VenueBookingNoteProps) {
  const days = startAt && endAt ? bookingDays(startAt, endAt) : null;
  const params = days ? { from: days.from.toISOString(), to: days.to.toISOString() } : undefined;
  const query = useQuery({
    queryKey: ['venues', venueId, 'schedule', params],
    queryFn: () => venuesApi.schedule(venueId, params),
    enabled: Boolean(venueId) && Boolean(params),
  });
  if (!venueId || !startAt || !endAt) return null;
  if (query.isError) {
    return <Text style={styles.muted}>Could not check whether this venue is booked.</Text>;
  }

  const notes = venueBookingNotes(
    (query.data?.bookings ?? []) as VenueBooking[],
    startAt,
    endAt,
    eventId,
  );
  if (notes.length === 0) return null;
  const clash = notes.some((note) => note.clash);
  const ink = clash ? colors.badInk : colors.warnInk;

  return (
    <View
      style={[styles.box, { backgroundColor: clash ? colors.badWash : colors.warnWash }]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name="alert-circle-outline" size={16} color={ink} />
      <View style={styles.copy}>
        {notes.map((note) => (
          <Text key={note.id} style={[styles.text, { color: ink }]}>
            {note.text}
          </Text>
        ))}
        {clash ? (
          <Text style={[styles.hint, { color: ink }]}>
            This is the same time as your event. Choose another venue or time.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: radii.md },
  copy: { flex: 1, gap: 3 },
  text: { fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 11.5 },
  muted: { fontSize: 11.5, color: colors.ink3 },
});
