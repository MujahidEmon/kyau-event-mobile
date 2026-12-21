import { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { venuesApi } from '@/api/endpoints';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PressableScale } from '@/components/ui/PressableScale';
import { Screen } from '@/components/ui/Screen';
import {
  AccessDeniedState,
  EmptyState,
  ErrorState,
} from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { statusTone, titleCase } from '@/lib/format';

interface VenueItem {
  id: string;
  name: string;
  location?: string | null;
  description?: string | null;
  capacity?: number | null;
  status?: string;
  booked?: boolean;
  department?: { code?: string; name?: string } | null;
}

export default function VenueDirectoryScreen() {
  const { can } = useAuth();
  const canRead = can('venue:read');
  const [search, setSearch] = useState('');

  const venuesQuery = useQuery({
    queryKey: ['venues', 'catalogue'],
    queryFn: () => venuesApi.list({ limit: 100 }),
    enabled: canRead,
  });

  const venues = useMemo<VenueItem[]>(
    () => (venuesQuery.data?.data ?? []) as VenueItem[],
    [venuesQuery.data],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return venues;
    return venues.filter((venue) =>
      [
        venue.name,
        venue.location,
        venue.description,
        venue.department?.code,
        venue.department?.name,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle)),
    );
  }, [venues, search]);

  if (!canRead) {
    return (
      <Screen withTabBar>
        <Card>
          <AccessDeniedState
            title="Venue directory is not available"
            message="Your account does not have permission to browse campus venues."
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      withTabBar
      refreshing={venuesQuery.isRefetching}
      onRefresh={() => void venuesQuery.refetch()}
    >
      <View style={styles.pageHeader}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>CAMPUS SPACES</Text>
          <Text style={styles.pageTitle}>Venue directory</Text>
          <Text style={styles.pageSub}>Rooms and halls across the university</Text>
        </View>
        <Badge
          label={`${filtered.length} space${filtered.length === 1 ? '' : 's'}`}
          tone="brand"
          dot={false}
        />
      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={19} color={colors.brandStrong} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search rooms, buildings, departments"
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

      {venuesQuery.isLoading ? (
        <SkeletonList rows={5} />
      ) : venuesQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load the venue directory."
            onRetry={() => void venuesQuery.refetch()}
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon="business-outline"
            title={search ? 'No venues match' : 'No venues listed yet'}
            message={
              search
                ? 'Try a different room, building or department.'
                : 'Campus rooms will appear here once they are added.'
            }
            actionLabel={search ? 'Clear search' : undefined}
            onAction={search ? () => setSearch('') : undefined}
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {filtered.map((venue, index) => (
            <Animated.View
              key={venue.id}
              entering={FadeInDown.delay(Math.min(index * 45, 280)).duration(320)}
            >
              <Card style={styles.venueCard}>
                <View style={styles.venueTop}>
                  <View style={styles.venueIcon}>
                    <Ionicons name="business-outline" size={20} color={colors.brandStrong} />
                  </View>
                  <View style={styles.venueCopy}>
                    <Text style={styles.venueName} numberOfLines={2}>
                      {venue.name}
                    </Text>
                    <Text style={styles.venueLocation} numberOfLines={1}>
                      {venue.location ?? 'Location not set'}
                    </Text>
                  </View>
                  <Badge
                    label={venue.booked ? 'Booked now' : titleCase(venue.status ?? 'ACTIVE')}
                    tone={venue.booked ? 'warn' : statusTone(venue.status ?? 'ACTIVE')}
                  />
                </View>
                {venue.description ? (
                  <Text style={styles.venueDescription} numberOfLines={2}>
                    {venue.description}
                  </Text>
                ) : null}
                <View style={styles.venueMetaRow}>
                  <View style={styles.venueMeta}>
                    <Ionicons name="people-outline" size={14} color={colors.ink3} />
                    <Text style={styles.venueMetaText}>
                      {venue.capacity ? `${venue.capacity} seats` : 'Capacity not set'}
                    </Text>
                  </View>
                  <View style={styles.venueMeta}>
                    <Ionicons name="school-outline" size={14} color={colors.ink3} />
                    <Text style={styles.venueMetaText} numberOfLines={1}>
                      {venue.department?.code
                        ? `${venue.department.code} · ${venue.department.name ?? 'Department'}`
                        : 'University-wide'}
                    </Text>
                  </View>
                </View>
              </Card>
            </Animated.View>
          ))}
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
  list: { gap: spacing.md },
  venueCard: { gap: spacing.md },
  venueTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  venueIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  venueCopy: { flex: 1, minWidth: 0, gap: 2 },
  venueName: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    fontWeight: '800',
    color: colors.ink,
  },
  venueLocation: { fontSize: 11.5, color: colors.ink3 },
  venueDescription: { fontSize: 12, lineHeight: 17.5, color: colors.ink2 },
  venueMetaRow: { gap: 6 },
  venueMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  venueMetaText: { flex: 1, fontSize: 11.5, color: colors.ink3 },
});
