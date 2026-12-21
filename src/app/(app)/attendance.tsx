import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { attendanceApi } from '@/api/endpoints';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { colors, fonts, spacing } from '@/theme';
import { formatDateTime, titleCase } from '@/lib/format';

export default function AttendanceHistoryScreen() {
  const router = useRouter();
  const attendanceQuery = useQuery({
    queryKey: ['attendance', 'me'],
    queryFn: () => attendanceApi.mine({ limit: 50 }),
  });

  const records = attendanceQuery.data?.data ?? [];

  return (
    <Screen
      refreshing={attendanceQuery.isRefetching}
      onRefresh={() => void attendanceQuery.refetch()}
    >
      <View style={styles.topRow}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.topText}>
          <Text style={styles.topTitle}>My attendance</Text>
          <Text style={styles.topSub}>Events you checked in to</Text>
        </View>
      </View>

      {attendanceQuery.isLoading ? (
        <Card>
          <LoadingState label="Loading attendance history…" />
        </Card>
      ) : attendanceQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load your attendance history."
            onRetry={() => void attendanceQuery.refetch()}
          />
        </Card>
      ) : records.length === 0 ? (
        <Card>
          <EmptyState
            icon="checkmark-done-outline"
            title="No check-ins yet"
            message="When your ticket is scanned at an event, your attendance will appear here."
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {records.map((record) => (
            <Card key={record.id} style={styles.item}>
              <View style={styles.itemIcon}>
                <Ionicons name="checkmark-done-outline" size={19} color={colors.brandStrong} />
              </View>
              <View style={styles.itemBody}>
                <Text style={styles.itemTitle} numberOfLines={2}>
                  {record.event?.title ?? 'Event'}
                </Text>
                <View style={styles.metaRow}>
                  <Ionicons name="time-outline" size={13} color={colors.ink3} />
                  <Text style={styles.metaText}>{formatDateTime(record.checkedInAt)}</Text>
                </View>
                {record.event?.venue ? (
                  <View style={styles.metaRow}>
                    <Ionicons name="location-outline" size={13} color={colors.ink3} />
                    <Text style={styles.metaText} numberOfLines={1}>
                      {record.event.venue}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.badgeRow}>
                  <Badge
                    label={record.method === 'QR' ? 'QR check-in' : titleCase(record.method)}
                    tone="ok"
                  />
                </View>
              </View>
            </Card>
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
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  itemIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBody: { flex: 1, minWidth: 0, gap: 4 },
  itemTitle: { fontFamily: fonts.bold, fontSize: 13.5, fontWeight: '700', color: colors.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { flex: 1, fontSize: 11.5, color: colors.ink3 },
  badgeRow: { flexDirection: 'row', gap: 6, marginTop: 2 },
});
