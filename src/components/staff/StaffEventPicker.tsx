import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi } from '@/api/endpoints';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { colors, fonts, spacing } from '@/theme';
import { formatDateTime, statusTone, titleCase } from '@/lib/format';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import type { EventSummary } from '@/types/api';

interface StaffEventPickerProps {
  title: string;
  subtitle: string;
  icon?: keyof typeof Ionicons.glyphMap;
  anyPermissions?: string[];
  onSelect: (event: EventSummary) => void;
}

export function StaffEventPicker({
  title,
  subtitle,
  icon = 'calendar-outline',
  anyPermissions = [],
  onSelect,
}: StaffEventPickerProps) {
  const router = useRouter();
  const { canAnyForEvent } = useAuth();
  const { isTwoPane } = useFoldableLayout();
  const eventsQuery = useQuery({
    queryKey: ['events', 'managed', 'staff'],
    queryFn: () => eventsApi.managedEvents({ limit: 100, sort: '-createdAt' }),
  });

  const events = useMemo(() => {
    const all = eventsQuery.data?.data ?? [];
    return anyPermissions.length
      ? all.filter((event) => canAnyForEvent(anyPermissions, event.id, event.departmentId))
      : all;
  }, [eventsQuery.data, anyPermissions, canAnyForEvent]);

  return (
    <Screen
      refreshing={eventsQuery.isRefetching}
      onRefresh={() => void eventsQuery.refetch()}
    >
      <View style={styles.topRow}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>{title}</Text>
          <Text style={styles.topSub}>{subtitle}</Text>
        </View>
      </View>

      {eventsQuery.isLoading ? (
        <Card>
          <LoadingState label="Loading events in your scope…" />
        </Card>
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
            icon={icon}
            title="No events in your scope"
            message="You do not have staff access to any events yet."
          />
        </Card>
      ) : (
        <View style={[styles.list, isTwoPane && styles.listWide]}>
          {events.map((event) => (
            <Pressable
              key={event.id}
              onPress={() => onSelect(event)}
              style={({ pressed }) => [
                styles.card,
                isTwoPane && styles.cardWide,
                pressed && { transform: [{ scale: 0.985 }] },
              ]}
            >
              <View style={styles.cardIcon}>
                <Ionicons name={icon} size={20} color={colors.brandStrong} />
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {event.title}
                </Text>
                <View style={styles.metaRow}>
                  <Ionicons name="calendar-outline" size={13} color={colors.ink3} />
                  <Text style={styles.metaText} numberOfLines={1}>
                    {formatDateTime(event.startAt)}
                  </Text>
                </View>
                <View style={styles.badgeRow}>
                  <Badge label={titleCase(event.status)} tone={statusTone(event.status)} />
                  {event.department?.code ? (
                    <Badge label={event.department.code} tone="quiet" dot={false} />
                  ) : null}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={19} color={colors.ink4} />
            </Pressable>
          ))}
        </View>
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
  list: { gap: spacing.sm },
  listWide: { flexDirection: 'row', flexWrap: 'wrap' },
  cardWide: { flexBasis: '48%', flexGrow: 1, minWidth: 0 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 18,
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
  },
  cardBody: { flex: 1, minWidth: 0, gap: 4 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { flex: 1, fontSize: 11.5, color: colors.ink3 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 1 },
});
