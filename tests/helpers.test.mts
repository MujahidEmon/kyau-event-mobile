import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildPaymentPayload,
  isValidTransactionId,
  paymentNoteText,
  resolvePaymentMethod,
} from '../src/lib/payment.ts';
import { createScanGuard } from '../src/lib/scan-guard.ts';
import { mergePages, nextPageParam } from '../src/lib/pages.ts';
import { parseTestAccounts } from '../src/config/test-accounts.ts';
import { notificationRoute } from '../src/notifications/route.ts';
import { bookingDays, venueBookingNotes } from '../src/lib/venue-booking.ts';

test('a venue booked on the event date is named, and marked when the time clashes', () => {
  const at = (day: number, hour: number) => new Date(2027, 0, day, hour);
  const booking = (id: string, from: Date, to: Date, extra = {}) => ({
    id,
    eventId: `event-${id}`,
    startAt: from.toISOString(),
    endAt: to.toISOString(),
    bookedBy: { name: 'Dr Karim', department: 'CSE' },
    ...extra,
  });
  const bookings = [
    booking('same-time', at(5, 10), at(5, 13)),
    booking('back-to-back', at(5, 14), at(5, 16), { bookedBy: { name: 'Admin', department: null } }),
    booking('no-name', at(5, 17), at(5, 18), { bookedBy: undefined }),
    booking('own', at(5, 11), at(5, 12)),
    booking('next-day', at(6, 10), at(6, 13)),
    booking('until-midnight', at(4, 20), at(5, 0)),
  ];
  const notes = venueBookingNotes(bookings, at(5, 12), at(5, 14), 'event-own');
  assert.deepEqual(notes, [
    { id: 'same-time', text: 'Venue booked by Dr Karim - CSE (5 Jan 2027, 10:00 AM to 1:00 PM)', clash: true },
    { id: 'back-to-back', text: 'Venue booked by Admin - University (5 Jan 2027, 2:00 PM to 4:00 PM)', clash: false },
    { id: 'no-name', text: 'Venue booked (5 Jan 2027, 5:00 PM to 6:00 PM)', clash: false },
  ]);
  const days = bookingDays(at(5, 12), at(6, 14));
  assert.deepEqual([days.from.getDate(), days.from.getHours(), days.to.getDate(), days.to.getHours()], [5, 0, 6, 23]);
});

test('payment method falls back to one the event accepts', () => {
  const config = {
    methods: [
      { id: '1', method: 'BKASH', isEnabled: false },
      { id: '2', method: 'NAGAD', isEnabled: true },
    ],
  };
  assert.equal(resolvePaymentMethod(config, 'BKASH'), 'NAGAD');
  assert.equal(resolvePaymentMethod(config, 'NAGAD'), 'NAGAD');
  assert.equal(resolvePaymentMethod(null), 'BKASH');
  assert.equal(resolvePaymentMethod({ methods: [] }, 'BANK'), 'BANK');
});

test('transaction ID follows the backend rule', () => {
  assert.equal(isValidTransactionId(' 8n7a-2bxyz '), true);
  assert.equal(isValidTransactionId('a-b-c'), false);
  assert.equal(isValidTransactionId('----'), false);
  assert.equal(isValidTransactionId('A'.repeat(65)), false);
});

test('payment payload always carries the transaction ID', () => {
  assert.deepEqual(
    buildPaymentPayload(
      { method: 'BKASH', reference: ' 8N7A2B ', paymentInfo: ' ', proof: { mediaId: 'm1' } },
      '200.00',
    ),
    {
      method: 'BKASH',
      amount: 200,
      reference: '8N7A2B',
      paymentInfo: 'TrxID 8N7A2B',
      proofMediaId: 'm1',
    },
  );
  const short = { method: 'BKASH', reference: '8N7A2B', paymentInfo: 'ok', proof: null };
  assert.equal(buildPaymentPayload(short, 200).paymentInfo, 'TrxID 8N7A2B\nok');
});

test('payment note shows the transaction ID but not generated placeholders', () => {
  assert.equal(paymentNoteText({ note: 'from 017', referenceRaw: 'ABCD1' }), 'TrxID ABCD1\nfrom 017');
  assert.equal(paymentNoteText({ note: 'TrxID ABCD1', referenceRaw: 'ABCD1' }), 'TrxID ABCD1');
  assert.equal(
    paymentNoteText({ note: 'cash', referenceNormalized: 'MANUAL0123456789AB' }),
    'cash',
  );
  assert.equal(paymentNoteText(null), null);
});

test('a ticket held in view is submitted once', () => {
  const guard = createScanGuard(2500);
  assert.equal(guard.accept('A', 0), true);
  guard.resume(1600);
  for (let now = 1700; now < 12_000; now += 200) assert.equal(guard.accept('A', now), false);
  assert.equal(guard.accept('B', 12_000), true);
  assert.equal(guard.accept('A', 12_100), true);
});

test('a ticket can be scanned again after leaving view or a network failure', () => {
  const guard = createScanGuard(2500);
  guard.accept('A', 0);
  assert.equal(guard.accept('A', 2600), true);
  guard.reset();
  assert.equal(guard.accept('A', 2700), true);
});

test('pages continue to the end and drop repeated rows', () => {
  assert.equal(nextPageParam({ meta: { page: 1, totalPages: 3 } }), 2);
  assert.equal(nextPageParam({ meta: { page: 3, totalPages: 3 } }), undefined);
  assert.equal(nextPageParam({}), undefined);
  assert.deepEqual(
    mergePages([{ data: [{ id: 'a' }, { id: 'b' }] }, { data: [{ id: 'b' }, { id: 'c' }] }]).map(
      (row) => row.id,
    ),
    ['a', 'b', 'c'],
  );
});

test('notifications open the matching screen', () => {
  assert.equal(notificationRoute('PAYMENT_STATUS', { registrationId: 'r', eventId: 'e' }), '/registration/r');
  assert.equal(notificationRoute('CERTIFICATE_ISSUED', { registrationId: 'r' }), '/certificates');
  assert.equal(notificationRoute('EVENT_APPROVAL_REQUEST', { eventId: 'e' }), '/manage/event/e');
  assert.equal(notificationRoute('EVENT_ANNOUNCEMENT', { eventId: 'e' }), '/event/e');
  assert.equal(notificationRoute('EVENT_UPDATE', null), null);
});

test('test accounts are read from the setting, and hidden without it', () => {
  assert.deepEqual(parseTestAccounts(undefined), []);
  assert.deepEqual(parseTestAccounts('Admin|a@example.com|2026@x; Student | 0001 | pw1 ;Broken|b;'), [
    { role: 'Admin', login: 'a@example.com', password: '2026@x' },
    { role: 'Student', login: '0001', password: 'pw1' },
  ]);
});
