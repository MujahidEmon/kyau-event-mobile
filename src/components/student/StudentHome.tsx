import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useAuth } from '@/auth/context';
import { eventsApi, notificationsApi, registrationsApi } from '@/api/endpoints';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { PressableScale } from '@/components/ui/PressableScale';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonEventCards, SkeletonHeroCard } from '@/components/ui/Skeleton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { NotificationPanel } from '@/components/notifications/NotificationPanel';
import {
  EventCard,
  coverGradient,
  eventDateParts,
  isRegistrationOpen,
} from '@/components/events/EventCard';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import {
  formatCurrency,
  formatDateTime,
  titleCase,
} from '@/lib/format';
import { useNow } from '@/hooks/use-now';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import {
  clearRegistrationDraft,
  listRegistrationDrafts,
} from '@/lib/registration-drafts';
import { syncOfflineTickets } from '@/lib/offline-tickets';
import type { EventSummary, RegistrationSummary } from '@/types/api';

const LOGO = require('@/assets/images/logo.png');

export function UpcomingPass({
  registration,
  onPress,
}: {
  registration: RegistrationSummary;
  onPress: () => void;
}) {
  const event = registration.event;
  const date = eventDateParts(event?.startAt);
  const confirmed = registration.status === 'CONFIRMED';
  const paymentReview =
    registration.paymentStatus === 'SUBMITTED' ||
    registration.paymentStatus === 'UNDER_REVIEW';
  const statusLabel = confirmed
    ? 'Pass ready'
    : paymentReview
      ? 'Payment in review'
      : titleCase(registration.status);

  return (
    <PressableScale pressedScale={0.985} onPress={onPress} style={styles.passWrap}>
      <LinearGradient
        colors={['#0D5C31', '#083F20', '#052A16']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.passCard}
      >
        <View pointerEvents="none" style={styles.passOrb} />
        <View style={styles.passTop}>
          <View style={styles.passLive}>
            <View style={styles.passDot} />
            <Text style={styles.passEyebrow}>UP NEXT FOR YOU</Text>
          </View>
          <View style={styles.passStatus}>
            <Text style={styles.passStatusText}>{statusLabel}</Text>
          </View>
        </View>

        <View style={styles.passMain}>
          <View style={styles.passDateTile}>
            <Text style={styles.passDateDay}>{date.day}</Text>
            <Text style={styles.passDateMonth}>{date.month}</Text>
          </View>
          <View style={styles.passBody}>
            <Text style={styles.passTitle} numberOfLines={2}>
              {event?.title ?? 'Your event'}
            </Text>
            <View style={styles.passMetaRow}>
              <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.76)" />
              <Text style={styles.passMetaText} numberOfLines={1}>
                {event?.startAt ? formatDateTime(event.startAt) : 'Date to be announced'}
              </Text>
            </View>
            {event?.venue || event?.venueRef?.name ? (
              <View style={styles.passMetaRow}>
                <Ionicons name="location-outline" size={13} color="rgba(255,255,255,0.76)" />
                <Text style={styles.passMetaText} numberOfLines={1}>
                  {event.venueRef?.name ?? event.venue}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.passFooter}>
          <View>
            <Text style={styles.passRefLabel}>REGISTRATION REF</Text>
            <Text style={styles.passRefValue}>
              #{registration.id.slice(0, 8).toUpperCase()}
            </Text>
          </View>
          <View style={styles.passCta}>
            <Text style={styles.passCtaText}>Open pass</Text>
            <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
          </View>
        </View>
      </LinearGradient>
    </PressableScale>
  );
}

function FeaturedEventCard({
  event,
  now,
  onPress,
}: {
  event: EventSummary;
  now: number;
  onPress: () => void;
}) {
  const open = isRegistrationOpen(event, now);
  const date = eventDateParts(event.startAt);
  const paid = Boolean(event.paymentConfig?.isPaid);
  const fee = paid
    ? formatCurrency(event.paymentConfig?.feeAmount, event.paymentConfig?.currency ?? 'BDT')
    : 'Free';
  const seatsLeft =
    event.capacity !== null && event.capacity !== undefined
      ? Math.max(event.capacity - (event.registeredCount ?? 0), 0)
      : null;
  const venue = event.venueRef?.name ?? event.venue ?? 'Venue to be announced';

  return (
    <PressableScale pressedScale={0.985} onPress={onPress} style={styles.featuredWrap}>
      <LinearGradient
        colors={coverGradient(event)}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.featuredCard}
      >
        <LinearGradient
          colors={['rgba(4,12,8,0.02)', 'rgba(4,12,8,0.22)', 'rgba(4,12,8,0.76)']}
          locations={[0, 0.45, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.4, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Image source={LOGO} style={styles.featuredLogo} resizeMode="contain" />

        <View style={styles.featuredTop}>
          <View style={styles.featuredPill}>
            <Text style={styles.featuredPillText} numberOfLines={1}>
              {event.category?.name ?? 'Featured event'}
            </Text>
          </View>
          <View style={styles.featuredPill}>
            <View style={[styles.statusDot, { backgroundColor: open ? '#6FF2A6' : '#F3C1B5' }]} />
            <Text style={styles.featuredPillText}>
              {open
                ? 'Registration open'
                : seatsLeft === 0 && event.status === 'PUBLISHED'
                  ? 'Full'
                  : titleCase(event.status)}
            </Text>
          </View>
        </View>

        <View style={styles.featuredBottom}>
          <Text style={styles.featuredEyebrow}>FEATURED EVENT</Text>
          <View style={styles.featuredTitleRow}>
            <View style={styles.featuredDateTile}>
              <Text style={styles.featuredDateDay}>{date.day}</Text>
              <Text style={styles.featuredDateMonth}>{date.month}</Text>
            </View>
            <Text style={styles.featuredTitle} numberOfLines={2}>
              {event.title}
            </Text>
          </View>
          <View style={styles.featuredMetaRow}>
            <Ionicons name="time-outline" size={14} color="rgba(255,255,255,0.80)" />
            <Text style={styles.featuredMetaText} numberOfLines={1}>
              {formatDateTime(event.startAt)}
            </Text>
          </View>
          <View style={styles.featuredMetaRow}>
            <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.80)" />
            <Text style={styles.featuredMetaText} numberOfLines={1}>
              {venue}
              {event.department?.name ? ` · ${event.department.name}` : ''}
            </Text>
          </View>

          <View style={styles.featuredFooter}>
            <View style={styles.featuredChips}>
              <View style={styles.featuredGlassChip}>
                <Text style={styles.featuredGlassChipText}>{fee}</Text>
              </View>
              {seatsLeft !== null ? (
                <View style={styles.featuredGlassChip}>
                  <Text style={styles.featuredGlassChipText}>{seatsLeft} seats left</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.featuredArrow}>
              <Ionicons name="arrow-forward" size={19} color="#083F20" />
            </View>
          </View>
        </View>
      </LinearGradient>
    </PressableScale>
  );
}

export function StudentHome() {
  const { me, canAny } = useAuth();
  const confirm = useConfirm();
  const router = useRouter();
  const queryClient = useQueryClient();
  const now = useNow();
  const { isTwoPane } = useFoldableLayout();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [visibleEvents, setVisibleEvents] = useState(8);

  const canParticipate = canAny([
    'registration:read_self',
    'registration:create_self',
    'payment:submit_self',
  ]);

  const draftsQuery = useQuery({
    queryKey: ['registration-drafts', me?.id],
    queryFn: () => listRegistrationDrafts(me?.id),
    enabled: Boolean(me?.id) && canParticipate,
  });
  const activeDraft = canParticipate ? ((draftsQuery.data ?? [])[0] ?? null) : null;

  const eventsQuery = useQuery({
    queryKey: ['events', 'public', 'student'],
    queryFn: () =>
      eventsApi.publicEvents({
        limit: 40,
        sort: 'startAt',
        endsAfter: new Date().toISOString(),
      }),
  });

  const registrationsQuery = useQuery({
    queryKey: ['registrations', 'me'],
    queryFn: () => registrationsApi.mine({ limit: 50 }),
    enabled: canParticipate,
  });

  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => notificationsApi.list({ read: 'false', limit: 1 }),
  });
  const assignmentsQuery = useQuery({
    queryKey: ['my-assignments'],
    queryFn: () => eventsApi.myAssignments(),
    enabled: Boolean(me),
  });

  const events = useMemo<EventSummary[]>(() => eventsQuery.data?.data ?? [], [eventsQuery.data]);
  const registrations = useMemo<RegistrationSummary[]>(
    () => registrationsQuery.data?.data ?? [],
    [registrationsQuery.data],
  );
  const assignments = useMemo<any[]>(
    () => assignmentsQuery.data?.data ?? [],
    [assignmentsQuery.data],
  );
  const unread = unreadQuery.data?.meta?.unread ?? 0;

  useEffect(() => {
    if (registrationsQuery.data) void syncOfflineTickets(registrationsQuery.data.data);
  }, [registrationsQuery.data]);

  const categories = useMemo(() => {
    const names = new Set<string>();
    events.forEach((event) => {
      if (event.category?.name) names.add(event.category.name);
    });
    return Array.from(names).slice(0, 10);
  }, [events]);

  const filteredEvents = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return events.filter((event) => {
      if (category !== 'All' && event.category?.name !== category) return false;
      if (!needle) return true;
      return [
        event.title,
        event.description,
        event.venue,
        event.venueRef?.name,
        event.department?.name,
        event.category?.name,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [events, search, category]);

  const upcomingRegistration = useMemo(() => {
    const active = registrations.filter((registration) => {
      if (!registration.event?.startAt) return false;
      if (['CANCELLED', 'REJECTED', 'WITHDRAWN'].includes(registration.status)) return false;
      return now <= 0 || new Date(registration.event.startAt).getTime() >= now;
    });
    active.sort(
      (a, b) =>
        new Date(a.event!.startAt).getTime() - new Date(b.event!.startAt).getTime(),
    );
    return active[0] ?? null;
  }, [registrations, now]);

  const showDiscovery = !search.trim() && category === 'All';
  const featuredEvent = showDiscovery ? filteredEvents[0] ?? null : null;
  const listEvents = showDiscovery ? filteredEvents.slice(1) : filteredEvents;
  const displayedEvents = listEvents.slice(0, visibleEvents);
  const remainingEvents = listEvents.length - displayedEvents.length;

  const firstName = me?.fullName?.split(' ')[0] ?? 'there';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const discardDraft = async (eventId: string, eventTitle: string) => {
    const confirmed = await confirm({
      title: 'Discard draft',
      message: `Discard your saved registration for "${eventTitle}"?`,
      confirmLabel: 'Discard',
      cancelLabel: 'Keep draft',
      danger: true,
      icon: 'trash-outline',
    });
    if (!confirmed || !me?.id) return;
    await clearRegistrationDraft(me.id, eventId);
    void queryClient.invalidateQueries({ queryKey: ['registration-drafts', me.id] });
  };

  const refresh = () => {
    void eventsQuery.refetch();
    if (registrationsQuery.isEnabled) void registrationsQuery.refetch();
    void assignmentsQuery.refetch();
    void unreadQuery.refetch();
    if (draftsQuery.isEnabled) void draftsQuery.refetch();
  };

  const clearFilters = () => {
    setSearch('');
    setCategory('All');
  };

  return (
    <Screen
      withTabBar
      header={
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.greeting}>
              {greeting}, {firstName}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <PressableScale
              pressedScale={0.92}
              onPress={() => setNotificationsOpen(true)}
              style={styles.glassButton}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
            >
              <Ionicons name="notifications-outline" size={19} color="#FFFFFF" />
              {unread > 0 ? <View style={styles.unreadDot} /> : null}
            </PressableScale>
            <PressableScale
              pressedScale={0.92}
              onPress={() => router.push('/profile')}
              style={styles.avatar}
              accessibilityRole="button"
              accessibilityLabel="Profile"
            >
              <UserAvatar fullName={me?.fullName} mediaId={me?.avatarMediaId} />
            </PressableScale>
          </View>
        </View>
      }
      refreshing={eventsQuery.isRefetching || registrationsQuery.isRefetching}
      onRefresh={refresh}
    >
      {activeDraft || upcomingRegistration ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionEyebrow}>YOUR EVENTS</Text>
              <Text style={styles.sectionTitle}>Up next</Text>
            </View>
            {upcomingRegistration ? (
              <Button
                label="My tickets"
                variant="ghost"
                size="sm"
                onPress={() => router.push('/tickets')}
              />
            ) : null}
          </View>

          {activeDraft ? (
            <Card tone="brand" style={styles.draftCard}>
              <View style={styles.draftRow}>
                <View style={styles.draftIcon}>
                  <Ionicons
                    name="document-text-outline"
                    size={19}
                    color={colors.brandStrong}
                  />
                </View>
                <View style={styles.draftText}>
                  <Text style={styles.draftTitle}>Finish your registration</Text>
                  <Text style={styles.draftSub} numberOfLines={2}>
                    You started registering for “{activeDraft.eventTitle}”.
                  </Text>
                </View>
              </View>
              <View style={styles.draftActions}>
                <Button
                  label="Continue"
                  icon="arrow-forward-circle-outline"
                  size="sm"
                  onPress={() => router.push(`/register/${activeDraft.eventId}` as never)}
                />
                <Button
                  label="Discard"
                  variant="ghost"
                  size="sm"
                  onPress={() =>
                    void discardDraft(activeDraft.eventId, activeDraft.eventTitle)
                  }
                />
              </View>
            </Card>
          ) : null}

          {upcomingRegistration ? (
            <UpcomingPass
              registration={upcomingRegistration}
              onPress={() =>
                router.push(`/registration/${upcomingRegistration.id}` as never)
              }
            />
          ) : null}
        </View>
      ) : null}

      {assignments.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionEyebrow}>YOUR DUTIES</Text>
              <Text style={styles.sectionTitle}>Event roles</Text>
            </View>
          </View>
          <PressableScale
            pressedScale={0.985}
            onPress={() => router.push('/my-roles' as never)}
            style={styles.dutyCard}
            accessibilityRole="button"
            accessibilityLabel={`Open my ${assignments.length} event roles`}
          >
            <View style={styles.dutyIcon}>
              <Ionicons name="id-card-outline" size={19} color={colors.brandStrong} />
            </View>
            <View style={styles.dutyCopy}>
              <Text style={styles.dutyTitle}>
                {assignments.length} assigned event role{assignments.length === 1 ? '' : 's'}
              </Text>
              <Text style={styles.dutyText} numberOfLines={2}>
                Open your operational tools for scanning, registrations, payments, committees and
                other assigned duties.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={colors.ink4} />
          </PressableScale>
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>DISCOVER</Text>
            <Text style={styles.sectionTitle}>Find your next event</Text>
          </View>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={19} color={colors.brandStrong} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search events, clubs, venues"
            placeholderTextColor={colors.ink4}
            style={styles.searchInput}
            autoCorrect={false}
            returnKeyType="search"
          />
          {search ? (
            <PressableScale
              pressedScale={0.88}
              onPress={() => setSearch('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={19} color={colors.ink4} />
            </PressableScale>
          ) : null}
        </View>

        {categories.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
            contentContainerStyle={styles.chipRow}
          >
            {['All', ...categories].map((name) => {
              const active = category === name;
              return (
                <PressableScale
                  key={name}
                  pressedScale={0.94}
                  onPress={() => setCategory(name)}
                  style={[styles.categoryChip, active && styles.categoryChipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      active && styles.categoryChipTextActive,
                    ]}
                  >
                    {name}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        ) : null}

        {eventsQuery.isLoading ? (
          <View style={styles.loadingFeed}>
            <SkeletonHeroCard height={240} />
            <SkeletonEventCards count={2} />
          </View>
        ) : eventsQuery.isError ? (
          <Card>
            <ErrorState
              message="Could not load events."
              onRetry={() => void eventsQuery.refetch()}
            />
          </Card>
        ) : filteredEvents.length === 0 ? (
          <Card>
            <EmptyState
              icon="calendar-clear-outline"
              title={search || category !== 'All' ? 'No events match' : 'No events yet'}
              message={
                search || category !== 'All'
                  ? 'Try another category or search term.'
                  : 'Published campus events will appear here as soon as they open.'
              }
              actionLabel={search || category !== 'All' ? 'Clear filters' : undefined}
              onAction={search || category !== 'All' ? clearFilters : undefined}
            />
          </Card>
        ) : (
          <Animated.View entering={FadeIn.duration(220)} style={styles.discoveryFeed}>
            {featuredEvent ? (
              <View style={styles.subSection}>
                <View style={styles.subHeader}>
                  <Text style={styles.subEyebrow}>FEATURED</Text>
                  <Text style={styles.subTitle}>Don’t miss this one</Text>
                </View>
                <FeaturedEventCard
                  event={featuredEvent}
                  now={now}
                  onPress={() => router.push(`/event/${featuredEvent.id}` as never)}
                />
              </View>
            ) : null}

            {listEvents.length > 0 ? (
              <View style={styles.subSection}>
                <View style={styles.subHeader}>
                  <Text style={styles.subEyebrow}>
                    {showDiscovery ? 'UPCOMING' : 'RESULTS'}
                  </Text>
                  <Text style={styles.subTitle}>
                    {showDiscovery
                      ? 'More events on campus'
                      : `${filteredEvents.length} event${filteredEvents.length === 1 ? '' : 's'} found`}
                  </Text>
                </View>
                <View style={[styles.eventList, isTwoPane && styles.eventListWide]}>
                  {displayedEvents.map((event) => (
                    <View
                      key={event.id}
                      style={isTwoPane ? styles.eventCellWide : undefined}
                    >
                      <EventCard
                        event={event}
                        now={now}
                        onPress={() => router.push(`/event/${event.id}` as never)}
                        actionLabel="View event"
                      />
                    </View>
                  ))}
                </View>
                {remainingEvents > 0 ? (
                  <Button
                    label={`Show ${Math.min(8, remainingEvents)} more`}
                    variant="secondary"
                    size="sm"
                    fullWidth
                    onPress={() => setVisibleEvents((count) => count + 8)}
                  />
                ) : null}
              </View>
            ) : null}
          </Animated.View>
        )}
      </View>

      <NotificationPanel visible={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerCopy: { flex: 1, minWidth: 0, justifyContent: 'center' },
  greeting: {
    fontFamily: fonts.bold,
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  glassButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    position: 'relative',
  },
  unreadDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    overflow: 'hidden',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 52,
    paddingHorizontal: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
    ...Platform.select({
      ios: {
        shadowColor: '#083F20',
        shadowOpacity: 0.08,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      },
      default: {},
    }),
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: colors.ink,
  },
  chipScroll: { marginHorizontal: -spacing.lg },
  chipRow: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: 2 },
  categoryChip: {
    height: 36,
    paddingHorizontal: 15,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
  },
  categoryChipActive: {
    backgroundColor: colors.brandInk,
    borderColor: colors.brandInk,
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink2,
  },
  categoryChipTextActive: { color: '#FFFFFF' },
  draftCard: { gap: spacing.md },
  dutyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  dutyIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dutyCopy: { flex: 1, minWidth: 0, gap: 2 },
  dutyTitle: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  dutyText: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3 },
  draftRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  draftIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftText: { flex: 1, minWidth: 0, gap: 2 },
  draftTitle: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '800', color: colors.ink },
  draftSub: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink2 },
  draftActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },

  passWrap: {
    borderRadius: radii.xxl,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#052A16',
        shadowOpacity: 0.24,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
      },
      default: {},
    }),
  },
  passCard: {
    borderRadius: radii.xxl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: spacing.lg,
    gap: spacing.md,
    overflow: 'hidden',
  },
  passOrb: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 999,
    right: -70,
    top: -90,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  passTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  passLive: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  passDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#6FF2A6' },
  passEyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: 'rgba(255,255,255,0.76)',
  },
  passStatus: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
  },
  passStatusText: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  passMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  passDateTile: {
    width: 52,
    height: 56,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  passDateDay: {
    fontFamily: fonts.bold,
    fontSize: 19,
    lineHeight: 21,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  passDateMonth: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.76)',
  },
  passBody: { flex: 1, minWidth: 0, gap: 4 },
  passTitle: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  passMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  passMetaText: { flex: 1, fontSize: 11, color: 'rgba(255,255,255,0.78)' },
  passFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.16)',
  },
  passRefLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.52)',
  },
  passRefValue: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
  },
  passCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
  },
  passCtaText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },

  section: { gap: spacing.md },
  loadingFeed: { gap: spacing.lg },
  discoveryFeed: { gap: spacing.md },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleWrap: { flex: 1, minWidth: 0, gap: 1 },
  sectionEyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: colors.brandStrong,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.35,
    color: colors.ink,
  },

  featuredWrap: {
    borderRadius: radii.xxl,
    ...Platform.select({
      ios: {
        shadowColor: '#052A16',
        shadowOpacity: 0.2,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
      },
      default: {},
    }),
  },
  featuredCard: {
    minHeight: 318,
    borderRadius: radii.xxl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
    padding: spacing.lg,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  featuredLogo: {
    position: 'absolute',
    right: -20,
    top: -20,
    width: 190,
    height: 190,
    opacity: 0.12,
  },
  featuredTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  featuredPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '60%',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(5,18,11,0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  featuredPillText: {
    flexShrink: 1,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: '#FFFFFF',
  },
  statusDot: { width: 5, height: 5, borderRadius: 3 },
  featuredBottom: { gap: spacing.sm },
  featuredEyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: 'rgba(255,255,255,0.7)',
  },
  featuredTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  featuredDateTile: {
    width: 56,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
  },
  featuredDateDay: {
    fontFamily: fonts.bold,
    fontSize: 21,
    lineHeight: 23,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  featuredDateMonth: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.78)',
  },
  featuredTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  featuredMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  featuredMetaText: { flex: 1, fontSize: 11.5, color: 'rgba(255,255,255,0.82)' },
  featuredFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 4,
  },
  featuredChips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  featuredGlassChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  featuredGlassChipText: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  featuredArrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },

  eventList: { gap: spacing.lg },
  eventListWide: { flexDirection: 'row', flexWrap: 'wrap' },
  eventCellWide: { flexBasis: '48%', flexGrow: 1, minWidth: 0 },

  subSection: { gap: spacing.sm },
  subHeader: { gap: 1, marginTop: 2 },
  subEyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: colors.brandStrong,
  },
  subTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.25,
    color: colors.ink,
  },
});
