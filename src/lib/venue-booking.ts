import { formatDate, formatTime } from './format.ts';

export interface VenueBooking {
  id: string;
  eventId?: string | null;
  startAt: string;
  endAt: string;
  bookedBy?: { name: string; department?: string | null } | null;
}

/** The whole days an event touches, so a booking at another hour shows too. */
export function bookingDays(startAt: Date, endAt: Date): { from: Date; to: Date } {
  const from = new Date(startAt);
  from.setHours(0, 0, 0, 0);
  const to = new Date(endAt > startAt ? endAt : startAt);
  to.setHours(23, 59, 59, 999);
  return { from, to };
}

export interface VenueBookingNote {
  id: string;
  text: string;
  /** True when it overlaps the chosen event time. */
  clash: boolean;
}

/** "Venue booked by Dr Karim - CSE (5 Jan 2027, 10:00 AM to 1:00 PM)". */
export function venueBookingNotes(
  bookings: VenueBooking[],
  startAt: Date,
  endAt: Date,
  ownEventId?: string | null,
): VenueBookingNote[] {
  const { from, to } = bookingDays(startAt, endAt);
  return bookings
    .filter((booking) => !ownEventId || booking.eventId !== ownEventId)
    .map((booking) => ({ booking, start: new Date(booking.startAt), end: new Date(booking.endAt) }))
    .filter(({ start, end }) => start <= to && end > from)
    .map(({ booking, start, end }) => {
      const who = booking.bookedBy
        ? ` by ${booking.bookedBy.name} - ${booking.bookedBy.department ?? 'University'}`
        : '';
      const sameDay = formatDate(start) === formatDate(end);
      const until = sameDay ? formatTime(end) : `${formatDate(end)}, ${formatTime(end)}`;
      return {
        id: booking.id,
        text: `Venue booked${who} (${formatDate(start)}, ${formatTime(start)} to ${until})`,
        clash: start < endAt && end > startAt,
      };
    });
}
