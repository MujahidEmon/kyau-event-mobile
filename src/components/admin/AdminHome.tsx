import { useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { eventsApi, notificationsApi } from '@/api/endpoints';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PressableScale } from '@/components/ui/PressableScale';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList, SkeletonStatGrid } from '@/components/ui/Skeleton';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { formatDateTime, initials, statusTone, titleCase } from '@/lib/format';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import type { EventSummary } from '@/types/api';

const EDITABLE_STATUSES = [
  'DRAFT',
  'REJECTED',
  'PENDING_HOD_APPROVAL',
  'PENDING_SUPER_ADMIN_APPROVAL',
  'APPROVED',
  'PUBLISHED',
];

function StatTile({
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

function ToolTile({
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
      style={styles.toolTile}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.toolIcon}>
        <Ionicons name={icon} size={18} color={colors.brandStrong} />
      </View>
      <View style={styles.toolCopy}>
        <Text style={styles.toolTitle} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.toolHint} numberOfLines={2}>
          {hint}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.ink4} />
    </PressableScale>
  );
}

export function AdminHome() {
  const router = useRouter();
  const { me, can } = useAuth();
  const { isTwoPane } = useFoldableLayout();

  const eventsQuery = useQuery({
    queryKey: ['events', 'managed', 'admin'],
    queryFn: () => eventsApi.managedEvents({ limit: 100, sort: '-createdAt' }),
  });
  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => notificationsApi.list({ read: 'false', limit: 1 }),
  });

  const allManaged = useMemo<EventSummary[]>(
    () => eventsQuery.data?.data ?? [],
    [eventsQuery.data],
  );
  const myEvents = useMemo(
    () =>
      allManaged
        .filter((event) => !event.createdById || event.createdById === me?.id)
        .sort((a, b) => {
          const aTime = new Date(a.createdAt ?? a.startAt).getTime();
          const bTime = new Date(b.createdAt ?? b.startAt).getTime();
          return bTime - aTime;
        }),
    [allManaged, me?.id],
  );

  const drafts = myEvents.filter((event) => event.status === 'DRAFT').length;
  const inReview = myEvents.filter((event) =>
    event.status.startsWith('PENDING_'),
  ).length;
  const published = myEvents.filter((event) => event.status === 'PUBLISHED').length;
  const unread = unreadQuery.data?.meta?.unread ?? 0;

  const firstName = me?.fullName?.split(' ')[0] ?? 'Admin';
  const greeting =
    new Date().getHours() < 12
      ? 'Good morning'
      : new Date().getHours() < 17
        ? 'Good afternoon'
        : 'Good evening';

  const tools = [
    {
      key: 'events',
      label: 'All events',
      hint: 'Create, edit and publish events',
      icon: 'calendar-outline' as const,
      route: '/manage/events',
      visible:
        can('event:create') ||
        can('event:update') ||
        can('event:read_dept') ||
        can('event:read_any') ||
        can('event:read_assigned'),
    },
    {
      key: 'registrations',
      label: 'Registrations',
      hint: 'Approve and manage attendees',
      icon: 'people-outline' as const,
      route: '/manage/registrations',
      visible:
        can('registration:read_dept') ||
        can('registration:read_assigned') ||
        can('registration:approve'),
    },
    {
      key: 'payments',
      label: 'Payments',
      hint: 'Verify manual payments',
      icon: 'card-outline' as const,
      route: '/manage/payments',
      visible:
        can('payment:read_assigned') ||
        can('payment:configure') ||
        can('payment:verify'),
    },
    {
      key: 'scanner',
      label: 'Scanner',
      hint: 'Check in attendees with QR',
      icon: 'scan-outline' as const,
      route: '/manage/checkin',
      visible: can('attendance:checkin') || can('attendance:manual_checkin'),
    },
    {
      key: 'reports',
      label: 'Reports',
      hint: 'Event performance and exports',
      icon: 'bar-chart-outline' as const,
      route: '/manage/reports',
      visible:
        can('report:read_assigned') ||
        can('report:read_dept') ||
        can('report:read_any'),
    },
    {
      key: 'certificates',
      label: 'Certificates',
      hint: 'Issue and manage certificates',
      icon: 'ribbon-outline' as const,
      route: '/manage/certificates',
      visible:
        can('certificate:issue') ||
        can('certificate:revoke') ||
        can('event:update'),
    },
    {
      key: 'committees',
      label: 'Committees',
      hint: 'Committee assignments and tasks',
      icon: 'people-circle-outline' as const,
      route: '/committees',
      visible:
        can('committee:read_assigned') ||
        can('committee:manage') ||
        can('committee:update_own_task'),
    },
    {
      key: 'venues',
      label: 'Venues',
      hint: 'Room catalogue and allocations',
      icon: 'business-outline' as const,
      route: '/manage/venues',
      visible:
        can('venue:manage') ||
        can('venue:approve') ||
        can('venue:request') ||
        can('venue:read_allocations'),
    },
    {
      key: 'admin',
      label: 'Admin settings',
      hint: 'Users, departments and categories',
      icon: 'settings-outline' as const,
      route: '/manage/admin',
      visible:
        can('user:read_dept') ||
        can('user:read_any') ||
        can('department:read') ||
        can('category:update'),
    },
  ].filter((tool) => tool.visible);

  const refresh = () => {
    void eventsQuery.refetch();
    void unreadQuery.refetch();
  };

  return (
    <Screen
      withTabBar
      refreshing={eventsQuery.isRefetching}
      onRefresh={refresh}
    >
      <View style={styles.pageHeader}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>ADMIN WORKSPACE</Text>
          <Text style={styles.pageTitle}>Event management</Text>
          <Text style={styles.pageSub}>
            {greeting}, {firstName} · Create events, manage yours and assign roles.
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

      <Animated.View entering={FadeInDown.duration(320)}>
        <LinearGradient
          colors={['#0D5C31', '#083F20', '#052A16']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View pointerEvents="none" style={styles.heroOrb} />
          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <Ionicons name="add-circle-outline" size={22} color="#FFFFFF" />
            </View>
            <View style={styles.heroCopy}>
              <Text style={styles.heroEyebrow}>START SOMETHING</Text>
              <Text style={styles.heroTitle}>Create a university event</Text>
              <Text style={styles.heroText}>
                Draft an event, then assign organizers, registration managers, payment
                verifiers and scanners.
              </Text>
            </View>
          </View>
          <View style={styles.heroActions}>
            <Button
              label="Create event"
              icon="add-outline"
              onPress={() => router.push('/manage/events/new' as never)}
              style={styles.heroButton}
            />
            <Button
              label="All events"
              variant="secondary"
              icon="folder-open-outline"
              onPress={() => router.push('/manage/events' as never)}
              style={styles.heroButton}
            />
          </View>
        </LinearGradient>
      </Animated.View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>AT A GLANCE</Text>
            <Text style={styles.sectionTitle}>Your workspace</Text>
          </View>
        </View>
        {eventsQuery.isLoading ? (
          <SkeletonStatGrid count={4} />
        ) : (
          <View style={styles.statGrid}>
            <StatTile
              icon="calendar-outline"
              label="My events"
              value={myEvents.length}
              hint="Created by you"
              onPress={() => router.push('/manage/events' as never)}
            />
            <StatTile
              icon="document-text-outline"
              label="Drafts"
              value={drafts}
              hint={drafts ? 'Needs attention' : 'Nothing in draft'}
              onPress={() => router.push('/manage/events' as never)}
            />
            <StatTile
              icon="hourglass-outline"
              label="In review"
              value={inReview}
              hint={inReview ? 'Waiting approval' : 'None pending'}
              onPress={() => router.push('/manage/events' as never)}
            />
            <StatTile
              icon="radio-button-on-outline"
              label="Live"
              value={published}
              hint={published ? 'Published events' : 'Nothing live yet'}
              onPress={() => router.push('/manage/events' as never)}
            />
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionEyebrow}>YOUR EVENTS</Text>
            <Text style={styles.sectionTitle}>Manage your events</Text>
          </View>
          {myEvents.length > 0 ? (
            <Button
              label="View all"
              variant="ghost"
              size="sm"
              onPress={() => router.push('/manage/events' as never)}
            />
          ) : null}
        </View>

        {eventsQuery.isLoading ? (
          <SkeletonList rows={2} avatar lines={3} />
        ) : eventsQuery.isError ? (
          <Card>
            <ErrorState
              message="Could not load your events."
              onRetry={() => void eventsQuery.refetch()}
            />
          </Card>
        ) : myEvents.length === 0 ? (
          <Card>
            <EmptyState
              icon="calendar-outline"
              title="No events yet"
              message="Create your first university event, then assign the team roles for it."
              actionLabel="Create event"
              onAction={() => router.push('/manage/events/new' as never)}
            />
          </Card>
        ) : (
          <View style={styles.eventList}>
            {myEvents.slice(0, 5).map((event) => {
              const editable = EDITABLE_STATUSES.includes(event.status);
              return (
                <Card key={event.id} style={styles.eventCard}>
                  <View style={styles.eventTop}>
                    <View style={styles.eventCopy}>
                      <Text style={styles.eventTitle} numberOfLines={2}>
                        {event.title}
                      </Text>
                      <Text style={styles.eventMeta} numberOfLines={1}>
                        {formatDateTime(event.startAt)}
                        {event.venueRef?.name || event.venue
                          ? ` · ${event.venueRef?.name ?? event.venue}`
                          : ''}
                      </Text>
                    </View>
                    <Badge
                      label={titleCase(event.status)}
                      tone={statusTone(event.status)}
                    />
                  </View>
                  <View style={styles.eventBadges}>
                    {event.category?.name ? (
                      <Badge label={event.category.name} tone="quiet" dot={false} />
                    ) : null}
                    {event.department?.code ? (
                      <Badge label={event.department.code} tone="info" dot={false} />
                    ) : (
                      <Badge label="University-wide" tone="brand" dot={false} />
                    )}
                    <Badge
                      label={titleCase(event.visibility ?? 'PRIVATE')}
                      tone="quiet"
                      dot={false}
                    />
                  </View>
                  <View style={styles.eventActions}>
                    <Button
                      label="Manage"
                      variant="secondary"
                      size="sm"
                      icon="settings-outline"
                      onPress={() =>
                        router.push(`/manage/event/${event.id}` as never)
                      }
                      style={styles.eventActionButton}
                    />
                    {editable && can('event:assign_staff') ? (
                      <Button
                        label="Assign roles"
                        size="sm"
                        icon="people-outline"
                        onPress={() =>
                          router.push(`/manage/event/${event.id}/assignments` as never)
                        }
                        style={styles.eventActionButton}
                      />
                    ) : null}
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </View>

      {tools.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionEyebrow}>MANAGEMENT TOOLS</Text>
              <Text style={styles.sectionTitle}>Everything you manage</Text>
            </View>
          </View>
          <View style={[styles.toolGrid, isTwoPane && styles.toolGridWide]}>
            {tools.map((tool) => (
              <ToolTile
                key={tool.key}
                icon={tool.icon}
                label={tool.label}
                hint={tool.hint}
                onPress={() => router.push(tool.route as never)}
              />
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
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

  hero: {
    borderRadius: radii.xxl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: spacing.lg,
    gap: spacing.md,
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
  heroOrb: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 999,
    right: -70,
    top: -90,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  heroCopy: { flex: 1, minWidth: 0, gap: 3 },
  heroEyebrow: {
    fontFamily: fonts.bold,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: 'rgba(255,255,255,0.68)',
  },
  heroTitle: {
    fontFamily: fonts.bold,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  heroText: { fontSize: 11.5, lineHeight: 17, color: 'rgba(255,255,255,0.76)' },
  heroActions: { flexDirection: 'row', gap: spacing.sm },
  heroButton: { flex: 1 },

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

  eventList: { gap: spacing.md },
  eventCard: { gap: spacing.sm },
  eventTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  eventCopy: { flex: 1, minWidth: 0, gap: 3 },
  eventTitle: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '800',
    color: colors.ink,
  },
  eventMeta: { fontSize: 11.5, color: colors.ink3 },
  eventBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  eventActions: { flexDirection: 'row', gap: spacing.sm, marginTop: 2 },
  eventActionButton: { flex: 1 },

  toolGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  toolGridWide: { flexDirection: 'row' },
  toolTile: {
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
  toolIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  toolCopy: { flex: 1, minWidth: 0, gap: 1 },
  toolTitle: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
  toolHint: { fontSize: 10, lineHeight: 14, color: colors.ink3 },
});
