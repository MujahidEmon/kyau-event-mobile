import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { eventsApi } from '@/api/endpoints';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { colors, fonts, glass, spacing } from '@/theme';
import { hasPermission } from '@/permissions';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';

const ASSIGNMENT_LABELS: Record<string, string> = {
  EVENT_ORGANIZER: 'Event organizer',
  ORGANIZER: 'Organizer',
  REGISTRATION_MANAGER: 'Registration manager',
  PAYMENT_VERIFIER: 'Payment verifier',
  FINANCE_MANAGER: 'Finance manager',
  ATTENDANCE_SCANNER: 'Attendance scanner',
  SCANNER: 'Scanner',
  COMMITTEE_LEAD: 'Committee lead',
  COMMITTEE_MEMBER: 'Committee member',
  VOLUNTEER_COORDINATOR: 'Volunteer coordinator',
  VOLUNTEER: 'Volunteer',
  CERTIFICATE_MANAGER: 'Certificate manager',
  FOOD_MANAGER: 'Food manager',
  EVENT_STAFF: 'Event staff',
};

function roleLabel(assignment: any): string {
  if (assignment.customRole?.name) return assignment.customRole.name;
  return (
    ASSIGNMENT_LABELS[assignment.assignmentType] ??
    titleCase(assignment.assignmentType ?? 'Event role')
  );
}

export default function MyRolesScreen() {
  const router = useRouter();
  const assignmentsQuery = useQuery({
    queryKey: ['my-assignments'],
    queryFn: () => eventsApi.myAssignments(),
  });

  const assignments = useMemo<any[]>(
    () => assignmentsQuery.data?.data ?? [],
    [assignmentsQuery.data],
  );

  return (
    <Screen
      withTabBar
      refreshing={assignmentsQuery.isRefetching}
      onRefresh={() => void assignmentsQuery.refetch()}
    >
      <View style={styles.pageHeader}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>YOUR DUTIES</Text>
          <Text style={styles.pageTitle}>My event roles</Text>
          <Text style={styles.pageSub}>Roles and responsibilities assigned to you</Text>
        </View>
        <Badge label={`${assignments.length}`} tone="brand" dot={false} />
      </View>

      {assignmentsQuery.isLoading ? (
        <SkeletonList rows={3} avatar lines={3} />
      ) : assignmentsQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load your event roles."
            onRetry={() => void assignmentsQuery.refetch()}
          />
        </Card>
      ) : assignments.length === 0 ? (
        <Card>
          <EmptyState
            icon="id-card-outline"
            title="No event roles assigned"
            message="When an organizer assigns you to an event team, your duties and tools will appear here."
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {assignments.map((assignment: any, index: number) => {
            const perms: string[] = assignment.effectivePermissions ?? [];
            const event = assignment.event;
            const eventId = assignment.eventId ?? event?.id;
            const can = (key: string) => hasPermission(perms, key);
            const canManageTeam = can('event:assign_staff');
            const canCoordinate = can('volunteer:manage');
            const actions: { label: string; icon: keyof typeof Ionicons.glyphMap; route: string }[] =
              [];
            if (eventId && canManageTeam) {
              actions.push({
                label: 'Team & roles',
                icon: 'people-outline',
                route: `/manage/event/${eventId}/assignments`,
              });
            } else if (eventId && canCoordinate) {
              actions.push({
                label: 'Volunteer team',
                icon: 'people-outline',
                route: `/manage/event/${eventId}/assignments`,
              });
            }
            if (eventId && can('event:update')) {
              actions.push({
                label: 'Manage event',
                icon: 'settings-outline',
                route: `/manage/event/${eventId}`,
              });
            }
            if (eventId && (can('attendance:checkin') || can('attendance:manual_checkin'))) {
              actions.push({
                label: 'Scanner',
                icon: 'scan-outline',
                route: `/manage/checkin?eventId=${eventId}`,
              });
            }
            if (
              eventId &&
              (can('registration:read_assigned') || can('registration:approve'))
            ) {
              actions.push({
                label: 'Registrations',
                icon: 'people-circle-outline',
                route: `/manage/registrations?eventId=${eventId}`,
              });
            }
            if (
              eventId &&
              (can('payment:read_assigned') || can('payment:verify'))
            ) {
              actions.push({
                label: 'Payments',
                icon: 'card-outline',
                route: `/manage/payments?eventId=${eventId}`,
              });
            }
            if (eventId && can('report:read_assigned')) {
              actions.push({
                label: 'Reports',
                icon: 'bar-chart-outline',
                route: `/manage/reports?eventId=${eventId}`,
              });
            }
            if (eventId && (can('certificate:issue') || can('certificate:revoke'))) {
              actions.push({
                label: 'Certificates',
                icon: 'ribbon-outline',
                route: `/manage/certificates?eventId=${eventId}`,
              });
            }
            if (can('committee:read_assigned') || can('committee:manage')) {
              actions.push({
                label: 'Committees',
                icon: 'list-outline',
                route: '/committees',
              });
            }

            return (
              <Animated.View
                key={assignment.id}
                entering={FadeInDown.delay(Math.min(index * 55, 280)).duration(320)}
              >
                <Card style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={styles.cardIcon}>
                      <Ionicons name="ribbon-outline" size={19} color={colors.brandStrong} />
                    </View>
                    <View style={styles.cardCopy}>
                      <Text style={styles.eventTitle} numberOfLines={2}>
                        {event?.title ?? 'Event'}
                      </Text>
                      <Text style={styles.eventMeta} numberOfLines={1}>
                        {event?.startAt ? formatDateTime(event.startAt) : 'Date to be announced'}
                        {event?.venue ? ` · ${event.venue}` : ''}
                      </Text>
                    </View>
                    {event?.status ? (
                      <Badge
                        label={titleCase(event.status)}
                        tone={statusTone(event.status)}
                      />
                    ) : null}
                  </View>

                  <View style={styles.roleRow}>
                    <Badge label={roleLabel(assignment)} tone="brand" />
                    {event?.department?.code ? (
                      <Badge label={event.department.code} tone="info" dot={false} />
                    ) : null}
                  </View>

                  {event?.description ? (
                    <Text style={styles.description} numberOfLines={2}>
                      {event.description}
                    </Text>
                  ) : null}

                  {actions.length > 0 ? (
                    <View style={styles.actions}>
                      {actions.map((action) => (
                        <Button
                          key={action.label}
                          label={action.label}
                          icon={action.icon}
                          variant="secondary"
                          size="sm"
                          onPress={() => router.push(action.route as never)}
                          style={styles.actionButton}
                        />
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.noTools}>
                      This role has no extra tools right now. Event updates will appear in Alerts.
                    </Text>
                  )}
                </Card>
              </Animated.View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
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
  pageSub: { fontSize: 12, color: colors.ink3 },
  list: { gap: spacing.md },
  card: { gap: spacing.md },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  cardCopy: { flex: 1, minWidth: 0, gap: 2 },
  eventTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '800',
    color: colors.ink,
  },
  eventMeta: { fontSize: 11.5, color: colors.ink3 },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  description: { fontSize: 12, lineHeight: 17.5, color: colors.ink2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actionButton: { flexGrow: 1, flexBasis: '47%' },
  noTools: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink3 },
});
