import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { committeesApi } from '@/api/endpoints';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDate, titleCase } from '@/lib/format';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';

export default function CommitteesScreen() {
  const router = useRouter();
  const { isTwoPane } = useFoldableLayout();
  const committeesQuery = useQuery({
    queryKey: ['committees', 'me'],
    queryFn: () => committeesApi.mine({ limit: 50 }),
  });

  const committees = committeesQuery.data?.data ?? [];

  return (
    <Screen
      refreshing={committeesQuery.isRefetching}
      onRefresh={() => void committeesQuery.refetch()}
    >
      <View style={styles.topRow}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>My committees</Text>
          <Text style={styles.topSub}>Committees and tasks assigned to you</Text>
        </View>
      </View>

      {committeesQuery.isLoading ? (
        <Card>
          <LoadingState label="Loading your committees…" />
        </Card>
      ) : committeesQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load your committees."
            onRetry={() => void committeesQuery.refetch()}
          />
        </Card>
      ) : committees.length === 0 ? (
        <Card>
          <EmptyState
            icon="people-circle-outline"
            title="No committee assignments"
            message="When you are added to an event committee, it will appear here with its tasks."
          />
        </Card>
      ) : (
        <View style={[styles.list, isTwoPane && styles.listWide]}>
          {committees.map((committee: any) => (
            <Pressable
              key={committee.id}
              onPress={() => router.push(`/committee/${committee.id}` as never)}
              style={({ pressed }) => [
                styles.card,
                isTwoPane && styles.cardWide,
                pressed && { transform: [{ scale: 0.985 }] },
              ]}
            >
              <View style={styles.iconWrap}>
                <Ionicons name="people-circle-outline" size={21} color={colors.brandStrong} />
              </View>
              <View style={styles.body}>
                <Text style={styles.title} numberOfLines={2}>
                  {committee.name || titleCase(committee.type)}
                </Text>
                <Text style={styles.type}>{titleCase(committee.type)}</Text>
                <View style={styles.metaRow}>
                  <Ionicons name="calendar-outline" size={13} color={colors.ink3} />
                  <Text style={styles.metaText} numberOfLines={1}>
                    {committee.event?.title ?? 'Event'}
                    {committee.event?.startAt ? ` · ${formatDate(committee.event.startAt)}` : ''}
                  </Text>
                </View>
                <View style={styles.badges}>
                  <Badge
                    label={titleCase(committee.myRole ?? 'MEMBER')}
                    tone={committee.myRole === 'LEAD' ? 'brand' : 'quiet'}
                  />
                  <Badge
                    label={`${committee.taskCount ?? 0} task${committee.taskCount === 1 ? '' : 's'}`}
                    tone="info"
                    dot={false}
                  />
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
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontFamily: fonts.bold, fontSize: 14, fontWeight: '700', color: colors.ink },
  type: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', color: colors.brandStrong },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  metaText: { flex: 1, fontSize: 11.5, color: colors.ink3 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 3 },
});
