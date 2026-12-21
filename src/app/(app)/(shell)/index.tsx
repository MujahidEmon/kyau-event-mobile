import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/auth/context';
import { eventsApi, notificationsApi, registrationsApi } from '@/api/endpoints';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonEventCards, SkeletonStatGrid } from '@/components/ui/Skeleton';
import { EventCard } from '@/components/events/EventCard';
import { StudentHome } from '@/components/student/StudentHome';
import { AdminHome } from '@/components/admin/AdminHome';
import { SuperAdminHome } from '@/components/admin/SuperAdminHome';
import { DepartmentHome } from '@/components/staff/DepartmentHome';
import { isFacultyAccount, isHodAccount, isStaffUser, isSuperAdminUser } from '@/permissions';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDate, initials, statusTone, titleCase } from '@/lib/format';
import { useNow } from '@/hooks/use-now';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  clearRegistrationDraft,
  listRegistrationDrafts,
} from '@/lib/registration-drafts';
import type { EventSummary, RegistrationSummary } from '@/types/api';

function StatCard({
  icon,
  label,
  value,
  hint,
  tint,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string | number;
  hint?: string;
  tint?: string;
}) {
  return (
    <Card style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: tint ?? colors.brandWash }]}>
        <Ionicons name={icon} size={16} color={colors.brandStrong} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
      {hint ? (
        <Text style={styles.statHint} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </Card>
  );
}

function StaffHomeScreen() {
  const { me, canAny } = useAuth();
  const confirm = useConfirm();
  const router = useRouter();
  const queryClient = useQueryClient();
  const staff = isStaffUser(me);
  const canParticipate = canAny([
    'registration:read_self',
    'registration:create_self',
    'payment:submit_self',
  ]);
  const now = useNow();
  const { isTwoPane } = useFoldableLayout();
  const [search, setSearch] = useState('');

  const draftsQuery = useQuery({
    queryKey: ['registration-drafts', me?.id],
    queryFn: () => listRegistrationDrafts(me?.id),
    enabled: Boolean(me?.id) && canParticipate,
  });
  const activeDraft = canParticipate ? ((draftsQuery.data ?? [])[0] ?? null) : null;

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

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => eventsApi.dashboard(),
  });

  const eventsQuery = useQuery({
    queryKey: ['events', staff ? 'managed' : 'public'],
    queryFn: () =>
      staff
        ? eventsApi.managedEvents({ limit: 20, sort: 'startAt' })
        : eventsApi.publicEvents({
            limit: 20,
            sort: 'startAt',
            endsAfter: new Date().toISOString(),
          }),
  });

  const registrationsQuery = useQuery({
    queryKey: ['registrations', 'me'],
    queryFn: () => registrationsApi.mine({ limit: 20 }),
    enabled: canAny(['registration:read_self', 'registration:create_self', 'payment:submit_self']),
  });

  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => notificationsApi.list({ read: 'false', limit: 1 }),
  });

  const registrations: RegistrationSummary[] = registrationsQuery.data?.data ?? [];
  const events = useMemo<EventSummary[]>(() => eventsQuery.data?.data ?? [], [eventsQuery.data]);
  const unread = unreadQuery.data?.meta?.unread ?? 0;

  const filteredEvents = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return events;
    return events.filter((event) =>
      [event.title, event.description, event.venue, event.venueRef?.name, event.category?.name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle)),
    );
  }, [events, search]);

  const confirmedCount = registrations.filter((reg) => reg.status === 'CONFIRMED').length;
  const pendingPayments = registrations.filter((reg) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'RESUBMISSION_REQUIRED'].includes(reg.paymentStatus),
  ).length;

  const firstName = me?.fullName?.split(' ')[0] ?? 'there';
  const roleLabel = me?.roles?.[0]?.name ? titleCase(me.roles[0].name) : 'Member';

  const refreshing =
    dashboardQuery.isRefetching || eventsQuery.isRefetching || registrationsQuery.isRefetching;

  const refresh = () => {
    void dashboardQuery.refetch();
    void eventsQuery.refetch();
    if (registrationsQuery.isEnabled) void registrationsQuery.refetch();
    void unreadQuery.refetch();
  };

  return (
    <Screen withTabBar refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(me?.fullName)}</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={styles.greeting}>Hi, {firstName}</Text>
          <Text style={styles.roleLine} numberOfLines={1}>
            {roleLabel}
            {me?.department?.code ? ` · ${me.department.code}` : ''}
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/alerts')}
          style={styles.bellButton}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
        >
          <Ionicons name="notifications-outline" size={21} color={colors.ink} />
          {unread > 0 ? <View style={styles.bellDot} /> : null}
        </Pressable>
      </View>

      {activeDraft ? (
        <Card tone="brand" style={styles.draftCard}>
          <View style={styles.draftRow}>
            <View style={styles.draftIcon}>
              <Ionicons name="document-text-outline" size={19} color={colors.brandStrong} />
            </View>
            <View style={styles.draftText}>
              <Text style={styles.draftTitle}>Complete your registration</Text>
              <Text style={styles.draftSub} numberOfLines={2}>
                Your progress for “{activeDraft.eventTitle}” was saved.
              </Text>
            </View>
          </View>
          <View style={styles.draftActions}>
            <Button
              label="Resume"
              icon="arrow-forward-circle-outline"
              size="sm"
              onPress={() => router.push(`/register/${activeDraft.eventId}` as never)}
            />
            <Button
              label="Discard"
              variant="ghost"
              size="sm"
              onPress={() => void discardDraft(activeDraft.eventId, activeDraft.eventTitle)}
            />
          </View>
        </Card>
      ) : null}

      {dashboardQuery.isLoading ? (
        <SkeletonStatGrid count={4} />
      ) : dashboardQuery.data && dashboardQuery.data.scope !== 'NONE' ? (
        <View style={styles.statsGrid}>
          <StatCard
            icon="calendar-outline"
            label="Events"
            value={dashboardQuery.data.events?.total ?? 0}
            hint={`${dashboardQuery.data.events?.byStatus?.PUBLISHED ?? 0} published`}
          />
          <StatCard
            icon="people-outline"
            label="Registrations"
            value={dashboardQuery.data.registrations?.total ?? 0}
            hint={`${dashboardQuery.data.registrations?.byStatus?.CONFIRMED ?? 0} confirmed`}
            tint={colors.infoWash}
          />
          <StatCard
            icon="card-outline"
            label="Pending review"
            value={dashboardQuery.data.payments?.byStatus?.SUBMITTED ?? 0}
            hint="Payment submissions"
            tint={colors.accentWash}
          />
          <StatCard
            icon="checkmark-done-outline"
            label="Attendance"
            value={`${dashboardQuery.data.attendance?.percentage ?? 0}%`}
            hint={`${dashboardQuery.data.attendance?.attended ?? 0} checked in`}
          />
        </View>
      ) : (
        <View style={styles.statsGrid}>
          <StatCard
            icon="calendar-outline"
            label="Events available"
            value={filteredEvents.length}
            hint={staff ? 'Managed events' : 'Upcoming events'}
          />
          {canParticipate ? (
            <>
              <StatCard
                icon="qr-code-outline"
                label="My registrations"
                value={registrations.length}
                hint={confirmedCount ? `${confirmedCount} confirmed` : 'No confirmations yet'}
                tint={colors.infoWash}
              />
              <StatCard
                icon="time-outline"
                label="Pending payments"
                value={pendingPayments}
                hint={pendingPayments ? 'Awaiting verification' : 'All clear'}
                tint={colors.accentWash}
              />
            </>
          ) : null}
          <StatCard
            icon="notifications-outline"
            label="Unread alerts"
            value={unread}
            hint={unread ? 'Tap to review' : 'You are up to date'}
          />
        </View>
      )}

      <TextField
        placeholder="Search events, venues, categories"
        icon="search-outline"
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        returnKeyType="search"
      />

      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleWrap}>
          <Text style={styles.sectionTitle}>{staff ? 'Your events' : 'Upcoming events'}</Text>
          <Text style={styles.sectionSub}>
            {staff ? 'Events you manage or organize' : 'Published events open to you'}
          </Text>
        </View>
        {eventsQuery.data?.meta?.total ? (
          <Badge label={`${eventsQuery.data.meta.total} events`} tone="quiet" dot={false} />
        ) : null}
      </View>

      {eventsQuery.isLoading ? (
        <SkeletonEventCards count={2} />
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
            title={search ? 'No events match your search' : 'No events yet'}
            message={
              search
                ? 'Try a different title, venue or category.'
                : 'Published events will appear here as soon as they open.'
            }
            actionLabel={search ? 'Clear search' : undefined}
            onAction={search ? () => setSearch('') : undefined}
          />
        </Card>
      ) : (
        <View style={[styles.eventList, isTwoPane && styles.eventListWide]}>
          {filteredEvents.map((event, index) => (
            <Animated.View
              key={event.id}
              entering={FadeInDown.delay(Math.min(index * 55, 330)).duration(340)}
              style={isTwoPane ? styles.eventCellWide : undefined}
            >
              <EventCard
                event={event}
                now={now}
                onPress={() => router.push(`/event/${event.id}` as never)}
                actionLabel={staff ? 'Open' : 'Details'}
              />
            </Animated.View>
          ))}
        </View>
      )}

      {registrations.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Text style={styles.sectionTitle}>My registrations</Text>
              <Text style={styles.sectionSub}>Latest status of your registrations</Text>
            </View>
            <Button
              label="All tickets"
              variant="ghost"
              size="sm"
              onPress={() => router.push('/tickets')}
            />
          </View>
          <View style={styles.regList}>
            {registrations.slice(0, 3).map((registration) => (
              <Card key={registration.id} style={styles.regCard}>
                <View style={styles.regIcon}>
                  <Ionicons name="ticket-outline" size={17} color={colors.brandStrong} />
                </View>
                <View style={styles.regBody}>
                  <Text style={styles.regTitle} numberOfLines={1}>
                    {registration.event?.title ?? 'Event registration'}
                  </Text>
                  <Text style={styles.regSub} numberOfLines={1}>
                    {registration.event?.startAt
                      ? formatDate(registration.event.startAt)
                      : `Ref ${registration.id.slice(0, 8).toUpperCase()}`}
                  </Text>
                  <View style={styles.regBadges}>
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
                <Pressable
                  onPress={() => router.push('/tickets')}
                  style={styles.chevronButton}
                  accessibilityLabel="Open registration"
                >
                  <Ionicons name="chevron-forward" size={18} color={colors.ink4} />
                </Pressable>
              </Card>
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

export default function HomeScreen() {
  const { me } = useAuth();
  const roleNames = me?.roles?.map((role) => role.name) ?? [];
  if (isSuperAdminUser(me) || roleNames.includes('SUPER_ADMIN')) {
    return <SuperAdminHome />;
  }
  if (roleNames.includes('ADMIN')) {
    return <AdminHome />;
  }
  if (isHodAccount(me)) {
    return <DepartmentHome mode="hod" />;
  }
  if (isFacultyAccount(me)) {
    return <DepartmentHome mode="faculty" />;
  }
  return isStaffUser(me) ? <StaffHomeScreen /> : <StudentHome />;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    fontWeight: '800',
    color: colors.brandStrong,
  },
  headerText: { flex: 1, minWidth: 0 },
  greeting: {
    fontFamily: fonts.bold,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  roleLine: { fontSize: 11.5, color: colors.ink3, marginTop: 2 },
  bellButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  bellDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  draftCard: { gap: spacing.md },
  draftRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  draftIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftText: { flex: 1, minWidth: 0, gap: 2 },
  draftTitle: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  draftSub: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3 },
  draftActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  statCard: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: spacing.md,
    gap: 2,
  },
  statIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  statLabel: { fontSize: 11.5, fontWeight: '700', color: colors.ink2 },
  statHint: { fontSize: 10.5, color: colors.ink3, marginTop: 1 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleWrap: { flex: 1, minWidth: 0 },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
    color: colors.ink,
  },
  sectionSub: { fontSize: 11.5, color: colors.ink3, marginTop: 2 },
  section: { gap: spacing.md },
  eventList: { gap: spacing.md },
  eventListWide: { flexDirection: 'row', flexWrap: 'wrap' },
  eventCellWide: { flexBasis: '48%', flexGrow: 1, minWidth: 0 },
  regList: { gap: spacing.sm },
  regCard: {
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radii.lg,
  },
  regIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  regBody: { flex: 1, minWidth: 0, gap: 3 },
  regTitle: { fontSize: 13, fontWeight: '700', color: colors.ink },
  regSub: { fontSize: 11, color: colors.ink3 },
  regBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 },
  chevronButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
