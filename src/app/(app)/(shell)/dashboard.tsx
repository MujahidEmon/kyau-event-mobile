import { useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useAuth } from '@/auth/context';
import {
  attendanceApi,
  notificationsApi,
  registrationsApi,
} from '@/api/endpoints';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PressableScale } from '@/components/ui/PressableScale';
import { Screen } from '@/components/ui/Screen';
import {
  AccessDeniedState,
  EmptyState,
  ErrorState,
} from '@/components/ui/States';
import { SkeletonDashboard } from '@/components/ui/Skeleton';
import { UpcomingPass } from '@/components/student/StudentHome';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import {
  formatDateTime,
  initials,
  statusTone,
  titleCase,
} from '@/lib/format';
import { useNow } from '@/hooks/use-now';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import type { NotificationItem, RegistrationSummary } from '@/types/api';

const TERMINAL = ['CANCELLED', 'REJECTED', 'WITHDRAWN'];

function SummaryTile({
  icon,
  label,
  value,
  hint,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  hint: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      pressedScale={0.975}
      onPress={onPress}
      style={styles.statTile}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}. ${hint}`}
    >
      <View style={styles.statTop}>
        <View style={styles.statIcon}>
          <Ionicons name={icon} size={17} color={colors.brandStrong} />
        </View>
        <Ionicons name="chevron-forward" size={15} color={colors.ink4} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statHint} numberOfLines={1}>
        {hint}
      </Text>
    </PressableScale>
  );
}

function QuickActionTile({
  icon,
  label,
  hint,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      pressedScale={0.975}
      onPress={onPress}
      style={styles.actionTile}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.actionIcon}>
        <Ionicons name={icon} size={18} color={colors.brandStrong} />
      </View>
      <View style={styles.actionCopy}>
        <Text style={styles.actionTitle}>{label}</Text>
        <Text style={styles.actionHint} numberOfLines={1}>
          {hint}
        </Text>
      </View>
      <Ionicons name="arrow-forward" size={15} color={colors.ink4} />
    </PressableScale>
  );
}

export default function StudentDashboardScreen() {
  const router = useRouter();
  const { me, canAny } = useAuth();
  const now = useNow();
  const { isTwoPane } = useFoldableLayout();
  const canParticipate = canAny([
    'registration:read_self',
    'registration:create_self',
    'payment:submit_self',
  ]);

  const registrationsQuery = useQuery({
    queryKey: ['registrations', 'me'],
    queryFn: () => registrationsApi.mine({ limit: 50 }),
    enabled: canParticipate,
  });
  const attendanceQuery = useQuery({
    queryKey: ['attendance', 'me'],
    queryFn: () => attendanceApi.mine({ limit: 50 }),
    enabled: canParticipate,
  });
  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => notificationsApi.list({ limit: 50 }),
    enabled: canParticipate,
  });

  const registrations = useMemo<RegistrationSummary[]>(
    () => registrationsQuery.data?.data ?? [],
    [registrationsQuery.data],
  );
  const notifications = useMemo<NotificationItem[]>(
    () => notificationsQuery.data?.data ?? [],
    [notificationsQuery.data],
  );
  const attendance = attendanceQuery.data?.data ?? [];

  const activeRegistrations = useMemo(
    () => registrations.filter((registration) => !TERMINAL.includes(registration.status)),
    [registrations],
  );

  const nextRegistration = useMemo(() => {
    const upcoming = activeRegistrations.filter((registration) => {
      if (!registration.event?.startAt) return false;
      return now <= 0 || new Date(registration.event.startAt).getTime() >= now;
    });
    upcoming.sort(
      (a, b) =>
        new Date(a.event!.startAt).getTime() - new Date(b.event!.startAt).getTime(),
    );
    return upcoming[0] ?? null;
  }, [activeRegistrations, now]);

  const ticketsReady = activeRegistrations.filter(
    (registration) => registration.status === 'CONFIRMED',
  ).length;
  const pendingCount = activeRegistrations.filter(
    (registration) =>
      registration.status === 'PENDING' ||
      ['UNPAID', 'SUBMITTED', 'UNDER_REVIEW', 'RESUBMISSION_REQUIRED'].includes(
        registration.paymentStatus,
      ),
  ).length;
  const attendedCount = attendance.length;

  const recentRegistrations = useMemo(() => {
    return [...registrations]
      .sort((a, b) => {
        const aTime = new Date(a.registeredAt ?? a.createdAt ?? 0).getTime();
        const bTime = new Date(b.registeredAt ?? b.createdAt ?? 0).getTime();
        return bTime - aTime;
      })
      .slice(0, 3);
  }, [registrations]);

  const recentUpdates = notifications.slice(0, 2);
  const unread = notificationsQuery.data?.meta?.unread ?? 0;

  const firstName = me?.fullName?.split(' ')[0] ?? 'there';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const refreshing =
    registrationsQuery.isRefetching ||
    attendanceQuery.isRefetching ||
    notificationsQuery.isRefetching;

  const refresh = () => {
    void registrationsQuery.refetch();
    void attendanceQuery.refetch();
    void notificationsQuery.refetch();
  };

  if (!canParticipate) {
    return (
      <Screen withTabBar>
        <Card>
          <AccessDeniedState
            title="Student dashboard is not available"
            message="This dashboard summarises a participant's registrations, tickets and check-ins."
          />
        </Card>
      </Screen>
    );
  }

  if (registrationsQuery.isLoading) {
    return (
      <Screen withTabBar>
        <SkeletonDashboard />
      </Screen>
    );
  }

  if (registrationsQuery.isError) {
    return (
      <Screen withTabBar onRefresh={refresh} refreshing={refreshing}>
        <View style={styles.pageHeader}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>STUDENT HUB</Text>
            <Text style={styles.pageTitle}>Dashboard</Text>
            <Text style={styles.pageSub}>Your quick campus event snapshot.</Text>
          </View>
        </View>
        <Card>
          <ErrorState
            message="Could not load your dashboard."
            onRetry={() => void registrationsQuery.refetch()}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen withTabBar refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.pageHeader}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>STUDENT HUB</Text>
          <Text style={styles.pageTitle}>Dashboard</Text>
          <Text style={styles.pageSub}>
            {greeting}, {firstName} — your campus snapshot.
          </Text>
        </View>
        <View style={styles.headerActions}>
          <PressableScale
            pressedScale={0.92}
            onPress={() => router.push('/alerts')}
            style={styles.glassButton}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={20} color={colors.ink} />
            {unread > 0 ? <View style={styles.unreadDot} /> : null}
          </PressableScale>
          <PressableScale
            pressedScale={0.92}
            onPress={() => router.push('/profile')}
            style={styles.avatar}
            accessibilityRole="button"
            accessibilityLabel="Profile"
          >
            <Text style={styles.avatarText}>{initials(me?.fullName)}</Text>
          </PressableScale>
        </View>
      </View>

      <Animated.View entering={FadeInDown.duration(320)} style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>UP NEXT</Text>
            <Text style={styles.sectionTitle}>Your next event</Text>
          </View>
          {nextRegistration ? (
            <Button
              label="My tickets"
              variant="ghost"
              size="sm"
              onPress={() => router.push('/tickets')}
            />
          ) : null}
        </View>
        {nextRegistration ? (
          <UpcomingPass
            registration={nextRegistration}
            onPress={() =>
              router.push(`/registration/${nextRegistration.id}` as never)
            }
          />
        ) : (
          <Card tone="brand" style={styles.emptyNext}>
            <View style={styles.emptyNextIcon}>
              <Ionicons name="sparkles-outline" size={21} color={colors.brandStrong} />
            </View>
            <View style={styles.emptyNextCopy}>
              <Text style={styles.emptyNextTitle}>Nothing on your calendar yet</Text>
              <Text style={styles.emptyNextText}>
                Find something happening on campus and grab your spot.
              </Text>
            </View>
            <Button
              label="Browse events"
              icon="calendar-outline"
              size="sm"
              onPress={() => router.push('/events')}
            />
          </Card>
        )}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(60).duration(340)} style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>AT A GLANCE</Text>
            <Text style={styles.sectionTitle}>Your summary</Text>
          </View>
        </View>
        <View style={styles.statGrid}>
          <SummaryTile
            icon="calendar-outline"
            label="Upcoming"
            value={
              activeRegistrations.filter((registration) => {
                if (!registration.event?.startAt) return false;
                return (
                  now <= 0 ||
                  new Date(registration.event.startAt).getTime() >= now
                );
              }).length
            }
            hint={nextRegistration ? 'Next event is on' : 'Browse new events'}
            onPress={() =>
              nextRegistration
                ? router.push(`/registration/${nextRegistration.id}` as never)
                : router.push('/events')
            }
          />
          <SummaryTile
            icon="qr-code-outline"
            label="Tickets ready"
            value={ticketsReady}
            hint={ticketsReady ? 'Show at the entrance' : 'No tickets yet'}
            onPress={() => router.push('/tickets')}
          />
          <SummaryTile
            icon="time-outline"
            label="Pending"
            value={pendingCount}
            hint={pendingCount ? 'Payment or approval' : 'All caught up'}
            onPress={() => router.push('/tickets')}
          />
          <SummaryTile
            icon="checkmark-done-outline"
            label="Check-ins"
            value={attendedCount}
            hint={attendedCount ? 'Events attended' : 'Nothing yet'}
            onPress={() => router.push('/attendance')}
          />
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(110).duration(340)} style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>SHORTCUTS</Text>
            <Text style={styles.sectionTitle}>Quick actions</Text>
          </View>
        </View>
        <View style={[styles.actionGrid, isTwoPane && styles.actionGridWide]}>
          <QuickActionTile
            icon="calendar-outline"
            label="Browse events"
            hint="Everything on campus"
            onPress={() => router.push('/events')}
          />
          <QuickActionTile
            icon="qr-code-outline"
            label="My tickets"
            hint="Passes and QR codes"
            onPress={() => router.push('/tickets')}
          />
          <QuickActionTile
            icon="checkmark-done-outline"
            label="Attendance"
            hint="Your check-in history"
            onPress={() => router.push('/attendance')}
          />
          <QuickActionTile
            icon="notifications-outline"
            label="Alerts"
            hint={unread ? `${unread} unread update${unread === 1 ? '' : 's'}` : 'You are caught up'}
            onPress={() => router.push('/alerts')}
          />
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(160).duration(340)} style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>ACTIVITY</Text>
            <Text style={styles.sectionTitle}>Your events</Text>
          </View>
          {registrations.length > 0 ? (
            <Button
              label="All tickets"
              variant="ghost"
              size="sm"
              onPress={() => router.push('/tickets')}
            />
          ) : null}
        </View>
        {recentRegistrations.length === 0 ? (
          <Card>
            <EmptyState
              icon="ticket-outline"
              title="No registrations yet"
              message="Events you join will appear here with their status and tickets."
              actionLabel="Browse events"
              onAction={() => router.push('/events')}
            />
          </Card>
        ) : (
          <Card padded={false} style={styles.listCard}>
            {recentRegistrations.map((registration, index) => (
              <View key={registration.id}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <PressableScale
                  pressedScale={0.985}
                  onPress={() =>
                    router.push(`/registration/${registration.id}` as never)
                  }
                  style={styles.eventRow}
                  accessibilityRole="button"
                  accessibilityLabel={registration.event?.title ?? 'Event registration'}
                >
                  <View style={styles.eventRowIcon}>
                    <Ionicons name="ticket-outline" size={18} color={colors.brandStrong} />
                  </View>
                  <View style={styles.eventRowBody}>
                    <Text style={styles.eventRowTitle} numberOfLines={1}>
                      {registration.event?.title ?? 'Event registration'}
                    </Text>
                    <Text style={styles.eventRowSub} numberOfLines={1}>
                      {registration.event?.startAt
                        ? formatDateTime(registration.event.startAt)
                        : `Ref ${registration.id.slice(0, 8).toUpperCase()}`}
                    </Text>
                    <View style={styles.eventRowBadges}>
                      <Badge
                        label={titleCase(registration.status)}
                        tone={statusTone(registration.status)}
                      />
                      <Badge
                        label={titleCase(registration.paymentStatus)}
                        tone={statusTone(registration.paymentStatus)}
                        dot={false}
                      />
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.ink4} />
                </PressableScale>
              </View>
            ))}
          </Card>
        )}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(200).duration(340)} style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>LATEST</Text>
            <Text style={styles.sectionTitle}>Recent updates</Text>
          </View>
          <Button
            label="View all"
            variant="ghost"
            size="sm"
            onPress={() => router.push('/alerts')}
          />
        </View>
        {recentUpdates.length === 0 ? (
          <Card style={styles.allClear}>
            <Ionicons name="checkmark-circle-outline" size={19} color={colors.brandStrong} />
            <Text style={styles.allClearText}>
              No new updates — you’re all caught up.
            </Text>
          </Card>
        ) : (
          <Card padded={false} style={styles.listCard}>
            {recentUpdates.map((item, index) => {
              const unreadItem = !item.readAt;
              return (
                <View key={item.id}>
                  {index > 0 ? <View style={styles.divider} /> : null}
                  <PressableScale
                    pressedScale={0.985}
                    onPress={() => router.push('/alerts')}
                    style={[styles.updateRow, unreadItem && styles.updateRowUnread]}
                    accessibilityRole="button"
                    accessibilityLabel={item.title}
                  >
                    <View style={styles.eventRowIcon}>
                      <Ionicons
                        name="notifications-outline"
                        size={18}
                        color={colors.brandStrong}
                      />
                    </View>
                    <View style={styles.eventRowBody}>
                      <View style={styles.updateTitleRow}>
                        <Text style={styles.eventRowTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        {unreadItem ? <View style={styles.updateDot} /> : null}
                      </View>
                      <Text style={styles.eventRowSub} numberOfLines={2}>
                        {item.body}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.ink4} />
                  </PressableScale>
                </View>
              );
            })}
          </Card>
        )}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingLeft: 48,
  },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: colors.brandStrong,
  },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 25,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.ink,
  },
  pageSub: { fontSize: 12, lineHeight: 17, color: colors.ink3 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: 4 },
  glassButton: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
    position: 'relative',
  },
  unreadDot: {
    position: 'absolute',
    top: 9,
    right: 10,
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
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(8,63,32,0.9)',
    borderWidth: 1,
    borderColor: glass.border,
  },
  avatarText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  section: { gap: spacing.md },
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

  emptyNext: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  emptyNextIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  emptyNextCopy: { flex: 1, minWidth: 150, gap: 2 },
  emptyNextTitle: { fontSize: 13.5, fontWeight: '800', color: colors.ink },
  emptyNextText: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink2 },

  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  statTile: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
    gap: 2,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#083F20',
        shadowOpacity: 0.08,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
      },
      default: {},
    }),
  },
  statTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: 23,
    lineHeight: 27,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  statLabel: { fontSize: 11.5, fontWeight: '800', color: colors.ink2 },
  statHint: { fontSize: 10, color: colors.ink3 },

  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  actionGridWide: { flexDirection: 'row' },
  actionTile: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: glass.surface,
    borderWidth: 1,
    borderColor: glass.border,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  actionCopy: { flex: 1, minWidth: 0, gap: 1 },
  actionTitle: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
  actionHint: { fontSize: 10, color: colors.ink3 },

  listCard: { gap: 0 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.line,
    marginHorizontal: spacing.lg,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  eventRowIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  eventRowBody: { flex: 1, minWidth: 0, gap: 3 },
  eventRowTitle: { fontSize: 13, fontWeight: '800', color: colors.ink },
  eventRowSub: { fontSize: 11, lineHeight: 15.5, color: colors.ink3 },
  eventRowBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 },

  updateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  updateRowUnread: { backgroundColor: glass.brandTint },
  updateTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  updateDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  allClear: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  allClearText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.ink2 },
});
