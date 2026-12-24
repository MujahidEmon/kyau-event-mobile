import { useMemo, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import { eventsApi } from '@/api/endpoints';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PressableScale } from '@/components/ui/PressableScale';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonChips, SkeletonEventCards } from '@/components/ui/Skeleton';
import { EventCard } from '@/components/events/EventCard';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { useNow } from '@/hooks/use-now';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import type { EventSummary } from '@/types/api';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export default function EventsBrowseScreen() {
  const router = useRouter();
  const now = useNow();
  const { isTwoPane } = useFoldableLayout();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [visibleCount, setVisibleCount] = useState(20);

  const eventsQuery = useQuery({
    queryKey: ['events', 'public', 'browse'],
    queryFn: () =>
      eventsApi.publicEvents({
        limit: 100,
        sort: 'startAt',
        endsAfter: new Date().toISOString(),
      }),
  });

  const events = useMemo<EventSummary[]>(
    () => eventsQuery.data?.data ?? [],
    [eventsQuery.data],
  );

  const categories = useMemo(() => {
    const names = new Set<string>();
    events.forEach((event) => {
      if (event.category?.name) names.add(event.category.name);
    });
    return Array.from(names);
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

  const visibleEvents = useMemo(
    () => filteredEvents.slice(0, visibleCount),
    [filteredEvents, visibleCount],
  );
  const remainingCount = filteredEvents.length - visibleEvents.length;

  const sections = useMemo(() => {
    const weekEnd = now > 0 ? now + WEEK_MS : 0;
    const thisWeek: EventSummary[] = [];
    const comingUp: EventSummary[] = [];
    visibleEvents.forEach((event) => {
      const start = new Date(event.startAt).getTime();
      if (weekEnd > 0 && !Number.isNaN(start) && start <= weekEnd) thisWeek.push(event);
      else comingUp.push(event);
    });
    const result: { key: string; title: string; eyebrow: string; data: EventSummary[] }[] = [];
    if (thisWeek.length) {
      result.push({ key: 'week', title: 'This week', eyebrow: 'HAPPENING SOON', data: thisWeek });
    }
    if (comingUp.length) {
      result.push({
        key: 'later',
        title: 'Coming up',
        eyebrow: thisWeek.length ? 'KEEP EXPLORING' : 'UPCOMING',
        data: comingUp,
      });
    }
    return result;
  }, [visibleEvents, now]);

  const hasFilters = Boolean(search.trim()) || category !== 'All';
  const clearFilters = () => {
    setSearch('');
    setCategory('All');
  };

  return (
    <Screen
      withTabBar
      refreshing={eventsQuery.isRefetching}
      onRefresh={() => void eventsQuery.refetch()}
    >
      <View style={styles.pageHeader}>
        <View style={styles.headerText}>
          <Text style={styles.pageTitle}>Events</Text>
        </View>
        <Badge
          label={`${filteredEvents.length} event${filteredEvents.length === 1 ? '' : 's'}`}
          tone="brand"
          dot={false}
        />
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
        <View style={styles.section}>
          <SkeletonChips count={4} />
          <SkeletonEventCards count={3} />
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
            title={hasFilters ? 'No events match' : 'No events yet'}
            message={
              hasFilters
                ? 'Try another category or search term.'
                : 'Published campus events will appear here as soon as they open.'
            }
            actionLabel={hasFilters ? 'Clear filters' : undefined}
            onAction={hasFilters ? clearFilters : undefined}
          />
        </Card>
      ) : (
        <Animated.View entering={FadeIn.duration(220)} style={styles.feed}>
          {sections.map((section) => (
            <View key={section.key} style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWrap}>
                  <Text style={styles.sectionEyebrow}>{section.eyebrow}</Text>
                  <Text style={styles.sectionTitle}>{section.title}</Text>
                </View>
                <Badge label={`${section.data.length}`} tone="quiet" dot={false} />
              </View>
              <View style={[styles.eventList, isTwoPane && styles.eventListWide]}>
                {section.data.map((event) => (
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
            </View>
          ))}
          {remainingCount > 0 ? (
            <Button
              label={`Show ${Math.min(20, remainingCount)} more events`}
              variant="secondary"
              size="sm"
              fullWidth
              onPress={() => setVisibleCount((count) => count + 20)}
            />
          ) : null}
        </Animated.View>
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
  categoryChipText: { fontSize: 12, fontWeight: '700', color: colors.ink2 },
  categoryChipTextActive: { color: '#FFFFFF' },
  section: { gap: spacing.md },
  feed: { gap: spacing.lg },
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
  eventList: { gap: spacing.lg },
  eventListWide: { flexDirection: 'row', flexWrap: 'wrap' },
  eventCellWide: { flexBasis: '48%', flexGrow: 1, minWidth: 0 },
});
