import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi } from '@/api/endpoints';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { MediaImage } from '@/components/ui/MediaImage';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';
import type { EventSummary } from '@/types/api';

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'DRAFT', label: 'Draft' },
  { key: 'PUBLISHED', label: 'Published' },
  { key: 'COMPLETED', label: 'Completed' },
];

export default function ManageEventsScreen() {
  const router = useRouter();
  const { can, canAny } = useAuth();
  const canAccessEvents = canAny([
    'event:read_dept',
    'event:read_any',
    'event:read_assigned',
    'event:create',
  ]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(20);

  const eventsQuery = useQuery({
    queryKey: ['events', 'managed', 'manage-list'],
    queryFn: () => eventsApi.managedEvents({ limit: 100, sort: '-createdAt' }),
  });

  const events = useMemo(() => {
    const rows = eventsQuery.data?.data ?? [];
    const needle = search.trim().toLowerCase();
    return rows.filter((event) => {
      if (statusFilter !== 'ALL' && event.status !== statusFilter) return false;
      if (!needle) return true;
      return [event.title, event.description, event.category?.name, event.department?.code]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [eventsQuery.data, statusFilter, search]);

  const visibleEvents = events.slice(0, visibleCount);
  const remainingCount = events.length - visibleEvents.length;
  const canCreate = can('event:create');

  if (!canAccessEvents) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Event management is not available to you"
            message="Managing events requires event access for your department or an assigned event."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      refreshing={eventsQuery.isRefetching}
      onRefresh={() => void eventsQuery.refetch()}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Events</Text>
        </View>
        {canCreate ? (
          <Button
            label="New"
            size="sm"
            icon="add-outline"
            onPress={() => router.push('/manage/events/new' as never)}
          />
        ) : null}
      </View>

      <TextField
        placeholder="Search events"
        icon="search-outline"
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        returnKeyType="search"
      />

      <View style={styles.chips}>
        {STATUS_FILTERS.map((item) => {
          const active = statusFilter === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setStatusFilter(item.key)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {eventsQuery.isLoading ? (
        <SkeletonList rows={4} />
      ) : eventsQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load events in your scope."
            onRetry={() => void eventsQuery.refetch()}
          />
        </Card>
      ) : events.length === 0 ? (
        <Card>
          <EmptyState
            icon="calendar-outline"
            title={search || statusFilter !== 'ALL' ? 'No events match' : 'No events yet'}
            message={
              search || statusFilter !== 'ALL'
                ? 'Try another filter or search term.'
                : canCreate
                  ? 'Create your first event to get started.'
                  : 'Events you can manage will appear here.'
            }
            actionLabel={canCreate && !search && statusFilter === 'ALL' ? 'Create event' : undefined}
            onAction={
              canCreate && !search && statusFilter === 'ALL'
                ? () => router.push('/manage/events/new' as never)
                : undefined
            }
          />
        </Card>
      ) : (
        <>
          <View style={styles.list}>
            {visibleEvents.map((event: EventSummary) => (
            <Pressable
              key={event.id}
              onPress={() => router.push(`/manage/event/${event.id}` as never)}
              style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.985 }] }]}
            >
              <View style={styles.cardIcon}>
                <MediaImage
                  mediaId={event.coverMediaId}
                  fallback={
                    <Ionicons name="calendar-outline" size={20} color={colors.brandStrong} />
                  }
                />
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {event.title}
                </Text>
                <Text style={styles.cardMeta} numberOfLines={1}>
                  {formatDateTime(event.startAt)}
                  {event.department?.code ? ` · ${event.department.code}` : ''}
                </Text>
                <View style={styles.badges}>
                  <Badge label={titleCase(event.status)} tone={statusTone(event.status)} />
                  {event.category?.name ? (
                    <Badge label={event.category.name} tone="quiet" dot={false} />
                  ) : null}
                  {event.paymentConfig?.isPaid ? (
                    <Badge label="Paid" tone="accent" dot={false} />
                  ) : null}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={19} color={colors.ink4} />
            </Pressable>
            ))}
          </View>
          {remainingCount > 0 ? (
            <Button
              label={`Show ${Math.min(20, remainingCount)} more events`}
              variant="secondary"
              size="sm"
              fullWidth
              onPress={() => setVisibleCount((count) => count + 20)}
            />
          ) : null}
        </>
      )}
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
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  chipText: { fontSize: 11.5, fontWeight: '600', color: colors.ink2 },
  chipTextActive: { color: '#FFFFFF' },
  list: { gap: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  cardIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cardBody: { flex: 1, minWidth: 0, gap: 3 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  cardMeta: { fontSize: 11.5, color: colors.ink3 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 },
});
