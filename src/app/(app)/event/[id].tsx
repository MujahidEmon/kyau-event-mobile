import { Image, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, registrationsApi, toursApi } from '@/api/endpoints';
import { MediaImage } from '@/components/ui/MediaImage';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { ErrorState } from '@/components/ui/States';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatCurrency, formatDateTime, statusTone, titleCase } from '@/lib/format';
import { useNow } from '@/hooks/use-now';
import { isManagementOnlyAccount, isOrganizerAssignment } from '@/permissions';

const LOGO = require('@/assets/images/logo.png');

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <Ionicons name={icon} size={16} color={colors.brandStrong} />
      </View>
      <View style={styles.infoText}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { me, can, canForEvent } = useAuth();
  const now = useNow();

  const eventQuery = useQuery({
    queryKey: ['event', id],
    queryFn: () => eventsApi.detail(String(id)),
    enabled: Boolean(id),
  });
  const myRegistrationsQuery = useQuery({
    queryKey: ['registrations', 'me'],
    queryFn: () => registrationsApi.mine({ limit: 50 }),
    enabled: Boolean(id) && can('registration:read_self'),
  });
  const myAssignmentsQuery = useQuery({
    queryKey: ['my-assignments'],
    queryFn: () => eventsApi.myAssignments(),
    enabled: Boolean(me?.id),
  });
  const eventLoaded = Boolean(eventQuery.data);
  const isTourCategory =
    eventQuery.data?.category?.slug === 'department-tour' ||
    eventQuery.data?.category?.name === 'Department Tour';
  const announcementsQuery = useQuery({
    queryKey: ['event-announcements', id],
    queryFn: () => eventsApi.announcements(String(id)),
    enabled: Boolean(id) && eventLoaded,
    retry: false,
  });
  const sessionsQuery = useQuery({
    queryKey: ['event-sessions', id],
    queryFn: () => eventsApi.sessions(String(id)),
    enabled: Boolean(id) && eventLoaded,
    retry: false,
  });
  const speakersQuery = useQuery({
    queryKey: ['event-speakers', id],
    queryFn: () => eventsApi.speakers(String(id)),
    enabled: Boolean(id) && eventLoaded,
    retry: false,
  });
  const tourQuery = useQuery({
    queryKey: ['event-tour', id],
    queryFn: () => toursApi.get(String(id)),
    enabled: Boolean(id) && isTourCategory,
    retry: false,
  });

  if (eventQuery.isLoading) {
    return (
      <Screen>
        <SkeletonDetail />
      </Screen>
    );
  }

  if (eventQuery.isError || !eventQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Event unavailable"
          message="This event could not be loaded or is not visible to your account."
          onRetry={() => void eventQuery.refetch()}
        />
        <Button label="Go back" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const event = eventQuery.data;
  const paid = Boolean(event.paymentConfig?.isPaid);
  const certificateEnabled = Boolean(event.certificateConfig?.enabled);
  const managementOnly = isManagementOnlyAccount(me);
  const managesEvent =
    canForEvent('event:update', event.id, event.departmentId) ||
    canForEvent('event:assign_staff', event.id, event.departmentId);
  const assignments = myAssignmentsQuery.data?.data ?? [];
  const isEventOrganizer =
    Boolean(me?.id && event.createdById === me.id) ||
    assignments.some((assignment: any) => isOrganizerAssignment(assignment, event.id));
  const participantViewer = can('registration:create_self');
  const canRegister =
    participantViewer &&
    !isEventOrganizer &&
    (!['FACULTY', 'ORGANIZER', 'FACULTY_STAFF'].some((name) =>
      (me?.roles ?? []).some((role: any) => role.name === name),
    ) ||
      event.facultyRegistrationEnabled !== false);
  const existingRegistration =
    (myRegistrationsQuery.data?.data ?? []).find(
      (registration) =>
        registration.eventId === event.id &&
        !['CANCELLED', 'REJECTED', 'WITHDRAWN'].includes(registration.status),
    ) ?? null;
  const showPaymentInstructions =
    paid && participantViewer && !isEventOrganizer && !existingRegistration;
  const seatsLeft =
    event.capacity !== null && event.capacity !== undefined
      ? Math.max(event.capacity - (event.registeredCount ?? 0), 0)
      : null;
  const registrationOpen =
    now > 0 &&
    event.status === 'PUBLISHED' &&
    (!event.registrationOpenAt || new Date(event.registrationOpenAt).getTime() <= now) &&
    (!event.registrationCloseAt || new Date(event.registrationCloseAt).getTime() >= now) &&
    (seatsLeft === null || seatsLeft > 0);
  const announcements = announcementsQuery.data?.data ?? [];
  const sessions = sessionsQuery.data?.data ?? [];
  const speakers = speakersQuery.data?.data ?? [];
  const tour = tourQuery.data ?? null;
  const hasCover = Boolean(event.coverMediaId);

  return (
    <Screen>
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <Text style={styles.topLabel} numberOfLines={1}>
          {event.category?.name ?? 'Event details'}
        </Text>
        <Badge label={titleCase(event.status)} tone={statusTone(event.status)} />
      </View>

      <LinearGradient
        colors={['#0D5C31', '#0F8943', '#072B16']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.cover}
      >
        {hasCover ? (
          <>
            <MediaImage mediaId={event.coverMediaId} />
            <LinearGradient
              colors={['rgba(4,12,8,0.04)', 'rgba(4,12,8,0.26)', 'rgba(4,12,8,0.76)']}
              locations={[0, 0.5, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.4, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </>
        ) : (
          <>
            <LinearGradient
              colors={['rgba(255,255,255,0.12)', 'rgba(4,12,8,0.42)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View pointerEvents="none" style={styles.coverOrb} />
            <Image source={LOGO} style={styles.coverLogo} resizeMode="contain" />
          </>
        )}
        <View style={styles.coverBadge}>
          <Ionicons name="calendar-outline" size={13} color="#FFFFFF" />
          <Text style={styles.coverBadgeText}>{formatDateTime(event.startAt)}</Text>
        </View>
      </LinearGradient>

      <View style={styles.titleBlock}>
        <Text style={styles.title}>{event.title}</Text>
        <View style={styles.badgeRow}>
          <Badge label={paid ? formatCurrency(event.paymentConfig?.feeAmount, event.paymentConfig?.currency ?? 'BDT') : 'Free'} tone={paid ? 'accent' : 'ok'} dot={false} />
          {event.requiresApproval ? <Badge label="Approval required" tone="quiet" dot={false} /> : null}
          {certificateEnabled ? <Badge label="Certificate included" tone="brand" dot={false} /> : null}
          {seatsLeft !== null ? <Badge label={`${seatsLeft} seats left`} tone="brand" /> : null}
        </View>
        {event.description ? <Text style={styles.description}>{event.description}</Text> : null}
      </View>

      <Card style={styles.infoCard}>
        <InfoRow icon="calendar-outline" label="Starts" value={formatDateTime(event.startAt)} />
        <InfoRow icon="time-outline" label="Ends" value={formatDateTime(event.endAt)} />
        <InfoRow
          icon="location-outline"
          label="Venue"
          value={
            event.venueRef?.name
              ? `${event.venueRef.name}${event.venueRef.location ? ` · ${event.venueRef.location}` : ''}`
              : event.venue ?? 'To be announced'
          }
        />
        <InfoRow
          icon="people-outline"
          label="Organizer"
          value={
            event.department
              ? `${event.department.name} (${event.department.code})`
              : 'KYAU Events'
          }
        />
        {event.registrationCloseAt ? (
          <InfoRow
            icon="hourglass-outline"
            label="Registration closes"
            value={formatDateTime(event.registrationCloseAt)}
          />
        ) : null}
        {seatsLeft !== null ? (
          <InfoRow
            icon="people-circle-outline"
            label="Capacity"
            value={`${event.registeredCount ?? 0} / ${event.capacity} registered`}
          />
        ) : null}
      </Card>

      {certificateEnabled && participantViewer && !isEventOrganizer ? (
        <Card tone="brand" style={styles.certificateCard}>
          <View style={styles.certificateRow}>
            <View style={styles.certificateIcon}>
              <Ionicons name="ribbon-outline" size={20} color={colors.brandStrong} />
            </View>
            <View style={styles.certificateCopy}>
              <Text style={styles.certificateTitle}>
                {event.certificateConfig?.title || 'Certificate included'}
              </Text>
              <Text style={styles.certificateText}>
                Attend this event and check in to receive your PDF certificate by email after
                the event is completed.
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      {announcements.length > 0 ? (
        <Card style={styles.contentCard}>
          <View style={styles.contentHeader}>
            <Ionicons name="megaphone-outline" size={18} color={colors.brandStrong} />
            <Text style={styles.contentTitle}>Announcements</Text>
          </View>
          {announcements.map((item: any) => (
            <View key={item.id} style={styles.contentItem}>
              <Text style={styles.contentItemTitle}>{item.title}</Text>
              <Text style={styles.contentItemBody}>{item.body}</Text>
              <Text style={styles.contentItemMeta}>{formatDateTime(item.createdAt)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      {sessions.length > 0 ? (
        <Card style={styles.contentCard}>
          <View style={styles.contentHeader}>
            <Ionicons name="time-outline" size={18} color={colors.brandStrong} />
            <Text style={styles.contentTitle}>Schedule</Text>
          </View>
          {sessions.map((session: any) => (
            <View key={session.id} style={styles.contentItem}>
              <Text style={styles.contentItemTitle}>{session.title}</Text>
              <Text style={styles.contentItemMeta}>
                {formatDateTime(session.startAt)} → {formatDateTime(session.endAt)}
                {session.venue ? ` · ${session.venue}` : ''}
              </Text>
              {session.description ? (
                <Text style={styles.contentItemBody}>{session.description}</Text>
              ) : null}
              {session.speakers?.length ? (
                <Text style={styles.contentItemMeta}>
                  Speakers: {session.speakers.map((speaker: any) => speaker.name).join(', ')}
                </Text>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}

      {speakers.length > 0 ? (
        <Card style={styles.contentCard}>
          <View style={styles.contentHeader}>
            <Ionicons name="mic-outline" size={18} color={colors.brandStrong} />
            <Text style={styles.contentTitle}>Speakers</Text>
          </View>
          {speakers.map((speaker: any) => (
            <View key={speaker.id} style={styles.contentItem}>
              <Text style={styles.contentItemTitle}>{speaker.name}</Text>
              {speaker.designation || speaker.organization ? (
                <Text style={styles.contentItemMeta}>
                  {[speaker.designation, speaker.organization].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
              {speaker.bio ? <Text style={styles.contentItemBody}>{speaker.bio}</Text> : null}
            </View>
          ))}
        </Card>
      ) : null}

      {tour ? (
        <Card style={styles.contentCard}>
          <View style={styles.contentHeader}>
            <Ionicons name="map-outline" size={18} color={colors.brandStrong} />
            <Text style={styles.contentTitle}>Tour · {tour.destination}</Text>
          </View>
          {tour.description ? (
            <Text style={styles.contentItemBody}>{tour.description}</Text>
          ) : null}
          {tour.supervisor?.name ? (
            <Text style={styles.contentItemMeta}>
              Supervisor: {tour.supervisor.name}
              {tour.supervisor.contact ? ` · ${tour.supervisor.contact}` : ''}
            </Text>
          ) : null}
          {tour.itinerary?.length ? (
            <View style={styles.contentItem}>
              <Text style={styles.contentSubTitle}>Itinerary</Text>
              {tour.itinerary.map((item: any) => (
                <Text key={item.id} style={styles.contentItemBody}>
                  • {item.activity}
                  {item.location ? ` — ${item.location}` : ''}
                  {item.startAt ? ` · ${formatDateTime(item.startAt)}` : ''}
                </Text>
              ))}
            </View>
          ) : null}
          {tour.groups?.length ? (
            <View style={styles.contentItem}>
              <Text style={styles.contentSubTitle}>Travel groups</Text>
              {tour.groups.map((group: any) => (
                <Text key={group.id} style={styles.contentItemBody}>
                  • {group.name}
                  {group.capacity ? ` · ${group.capacity} seats` : ''}
                  {group.vehicleInfo ? ` · ${group.vehicleInfo}` : ''}
                </Text>
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}

      {showPaymentInstructions ? (
        <Card tone="brand" style={styles.paymentCard}>
          <View style={styles.paymentTitleRow}>
            <Ionicons name="wallet-outline" size={18} color={colors.brandStrong} />
            <Text style={styles.paymentTitle}>Payment instructions</Text>
          </View>
          <Text style={styles.paymentAmount}>
            {formatCurrency(event.paymentConfig?.feeAmount, event.paymentConfig?.currency ?? 'BDT')}
          </Text>
          <Text style={styles.paymentText}>
            {event.paymentConfig?.instructions?.trim() ||
              'Pay the registration fee using the instructions shared by the organizer, then submit your payment details during registration.'}
          </Text>
          <View style={styles.paymentNote}>
            <Ionicons name="shield-checkmark-outline" size={15} color={colors.infoInk} />
            <Text style={styles.paymentNoteText}>
              Your registration is completed after your payment is verified by the organizer.
            </Text>
          </View>
        </Card>
      ) : null}

      {managesEvent ? (
        <Card tone="surface2" style={styles.roleCard}>
          <View style={styles.roleNoteRow}>
            <Ionicons name="briefcase-outline" size={18} color={colors.brandStrong} />
            <Text style={styles.roleNoteText}>
              {isEventOrganizer
                ? 'You organize this event. Organizers cannot register for their own events.'
                : 'You have management access to this event. You can also register if the event allows your faculty account to participate.'}
            </Text>
          </View>
          <Button
            label="Open in Manage"
            icon="settings-outline"
            variant="secondary"
            fullWidth
            onPress={() => router.push(`/manage/event/${event.id}` as never)}
          />
        </Card>
      ) : null}

      {!isEventOrganizer ? (
        managementOnly ? (
          <Card tone="surface2">
            <Text style={styles.staffNote}>
              Management account — event registration is available to participant accounts only.
            </Text>
          </Card>
        ) : existingRegistration ? (
          <Card tone="brand" style={styles.roleCard}>
            <View style={styles.roleNoteRow}>
              <Ionicons name="ticket-outline" size={18} color={colors.brandStrong} />
              <View style={styles.registeredCopy}>
                <Text style={styles.roleNoteText}>You are registered for this event.</Text>
                <View style={styles.registeredBadges}>
                  <Badge
                    label={titleCase(existingRegistration.status)}
                    tone={statusTone(existingRegistration.status)}
                  />
                  <Badge
                    label={titleCase(existingRegistration.paymentStatus)}
                    tone={statusTone(existingRegistration.paymentStatus)}
                    dot={false}
                  />
                </View>
              </View>
            </View>
            <Button
              label="View registration"
              icon="arrow-forward-circle-outline"
              fullWidth
              onPress={() => router.push(`/registration/${existingRegistration.id}` as never)}
            />
          </Card>
        ) : canRegister ? (
          <Button
            label={
              registrationOpen
                ? paid
                  ? `Register · ${formatCurrency(event.paymentConfig?.feeAmount, event.paymentConfig?.currency ?? 'BDT')}`
                  : 'Register'
                : seatsLeft === 0
                  ? 'Event is full'
                  : 'Registration closed'
            }
            icon={registrationOpen ? 'add-circle-outline' : 'lock-closed-outline'}
            fullWidth
            disabled={!registrationOpen}
            onPress={() => router.push(`/register/${event.id}` as never)}
          />
        ) : (
          <Card tone="surface2">
            <Text style={styles.staffNote}>
              Registration is not available for this account. Staff management tools are available
              from the Manage tab.
            </Text>
          </Card>
        )
      ) : null}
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
  topLabel: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.ink2 },
  cover: {
    height: 200,
    borderRadius: radii.xxl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverOrb: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 999,
    right: -80,
    top: -90,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  coverLogo: { width: 160, height: 126, opacity: 0.9 },
  coverBadge: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(8, 44, 24, 0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
  },
  coverBadgeText: { fontSize: 11, fontWeight: '600', color: '#FFFFFF' },
  titleBlock: { gap: spacing.sm },
  title: {
    fontFamily: fonts.bold,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.ink,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  description: { fontSize: 13, lineHeight: 20, color: colors.ink2 },
  infoCard: { gap: spacing.md },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  infoIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: { flex: 1, minWidth: 0, gap: 1 },
  infoLabel: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4, color: colors.ink3 },
  infoValue: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.ink },
  certificateCard: { padding: spacing.md },
  certificateRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  certificateIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certificateCopy: { flex: 1, minWidth: 0, gap: 3 },
  certificateTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: '700',
    color: colors.brandInk,
  },
  certificateText: { fontSize: 12, lineHeight: 18, color: colors.ink2 },
  contentCard: { gap: spacing.sm },
  contentHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  contentTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  contentSubTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.brandStrong,
    marginBottom: 2,
  },
  contentItem: {
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: 3,
  },
  contentItemTitle: { fontFamily: fonts.bold, fontSize: 13, fontWeight: '700', color: colors.ink },
  contentItemMeta: { fontSize: 11.5, color: colors.ink3 },
  contentItemBody: { fontSize: 12.5, lineHeight: 18.5, color: colors.ink2 },
  paymentCard: { gap: spacing.sm },
  paymentTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  paymentTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    fontWeight: '700',
    color: colors.brandInk,
  },
  paymentAmount: {
    fontFamily: fonts.bold,
    fontSize: 20,
    fontWeight: '800',
    color: colors.ink,
  },
  paymentText: { fontSize: 12.5, lineHeight: 19, color: colors.ink2 },
  paymentNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.infoWashSolid,
    borderRadius: radii.md,
    padding: spacing.md,
    marginTop: 2,
  },
  paymentNoteText: { flex: 1, fontSize: 11.5, lineHeight: 17, color: colors.infoInk },
  staffNote: { fontSize: 12, lineHeight: 18, color: colors.ink3, textAlign: 'center' },
  roleCard: { gap: spacing.md },
  roleNoteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  roleNoteText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: colors.ink2 },
  registeredCopy: { flex: 1, gap: spacing.sm },
  registeredBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
