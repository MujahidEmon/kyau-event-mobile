import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { notificationsApi } from '@/api/endpoints';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { formatDateTime } from '@/lib/format';
import type { NotificationItem } from '@/types/api';

const TYPE_STYLE: Record<string, { icon: keyof typeof Ionicons.glyphMap; bg: string; ink: string }> = {
  PAYMENT_STATUS: { icon: 'card-outline', bg: colors.brandWash, ink: colors.brandStrong },
  REGISTRATION_STATUS: { icon: 'checkmark-circle-outline', bg: colors.brandWash, ink: colors.brandStrong },
  EVENT_ANNOUNCEMENT: { icon: 'megaphone-outline', bg: colors.accentWash, ink: colors.accentStrong },
  EVENT_UPDATE: { icon: 'calendar-outline', bg: colors.infoWash, ink: colors.infoInk },
  EVENT_APPROVAL_REQUEST: { icon: 'shield-checkmark-outline', bg: colors.accentWash, ink: colors.accentStrong },
  EVENT_APPROVAL_DECISION: { icon: 'shield-checkmark-outline', bg: colors.brandWash, ink: colors.brandStrong },
  CERTIFICATE_ISSUED: { icon: 'ribbon-outline', bg: colors.accentWash, ink: colors.accentStrong },
  EVENT_ASSIGNMENT: { icon: 'people-outline', bg: colors.infoWash, ink: colors.infoInk },
};

export default function AlertsScreen() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => notificationsApi.list({ limit: 50 }),
  });

  const items: NotificationItem[] = notificationsQuery.data?.data ?? [];
  const unread = notificationsQuery.data?.meta?.unread ?? 0;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markOne = async (item: NotificationItem) => {
    if (item.readAt) return;
    try {
      await notificationsApi.markRead(item.id);
      invalidate();
    } catch {
      toast.error('Could not mark notification as read.');
    }
  };

  const markAll = async () => {
    try {
      await notificationsApi.markAllRead();
      invalidate();
      toast.ok('All notifications marked as read.');
    } catch {
      toast.error('Could not update notifications.');
    }
  };

  return (
    <Screen
      withTabBar
      refreshing={notificationsQuery.isRefetching}
      onRefresh={() => void notificationsQuery.refetch()}
    >
      <View style={styles.pageHeader}>
        <View style={styles.headerText}>
          <Text style={styles.pageTitle}>Alerts</Text>
          <Text style={styles.pageSub}>
            {unread > 0 ? `${unread} unread notification${unread === 1 ? '' : 's'}` : 'You are all caught up'}
          </Text>
        </View>
        {unread > 0 ? (
          <Button label="Mark all read" variant="ghost" size="sm" onPress={() => void markAll()} />
        ) : null}
      </View>

      {notificationsQuery.isLoading ? (
        <SkeletonList rows={5} />
      ) : notificationsQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load your notifications."
            onRetry={() => void notificationsQuery.refetch()}
          />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon="notifications-off-outline"
            title="No notifications yet"
            message="Registration, payment, ticket and announcement updates will appear here."
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const appearance = TYPE_STYLE[item.type] ?? {
              icon: 'notifications-outline' as const,
              bg: colors.surface3,
              ink: colors.ink2,
            };
            const isUnread = !item.readAt;
            return (
              <Pressable
                key={item.id}
                onPress={() => void markOne(item)}
                style={({ pressed }) => [
                  styles.item,
                  isUnread && styles.itemUnread,
                  pressed && { opacity: 0.86 },
                ]}
              >
                <View style={[styles.itemIcon, { backgroundColor: appearance.bg }]}>
                  <Ionicons name={appearance.icon} size={19} color={appearance.ink} />
                </View>
                <View style={styles.itemBody}>
                  <View style={styles.itemTitleRow}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {isUnread ? <View style={styles.unreadDot} /> : null}
                  </View>
                  <Text style={styles.itemBodyText}>{item.body}</Text>
                  <View style={styles.itemFoot}>
                    <Text style={styles.itemTime}>{formatDateTime(item.createdAt)}</Text>
                    {isUnread ? <Badge label="New" tone="brand" /> : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <Card tone="surface2" style={styles.pushNote}>
        <Ionicons name="phone-portrait-outline" size={18} color={colors.brandStrong} />
        <Text style={styles.pushNoteText}>
          Push alerts are delivered when you sign in on the installed Android/iOS build.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: 48,
  },
  headerText: { flex: 1, minWidth: 0 },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  pageSub: { fontSize: 12, color: colors.ink3, marginTop: 2 },
  list: { gap: spacing.sm },
  item: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    shadowColor: colors.ink,
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  itemUnread: { backgroundColor: '#F6FCF8' },
  itemIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBody: { flex: 1, minWidth: 0, gap: 4 },
  itemTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.ink },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  itemBodyText: { fontSize: 12, lineHeight: 17.5, color: colors.ink2 },
  itemFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 2,
  },
  itemTime: { fontSize: 10.5, color: colors.ink4 },
  pushNote: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  pushNoteText: { flex: 1, fontSize: 11.5, lineHeight: 17, color: colors.ink3 },
});
