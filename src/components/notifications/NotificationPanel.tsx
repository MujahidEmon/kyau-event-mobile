import { useEffect } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { notificationsApi } from '@/api/endpoints';
import { GlassModal } from '@/components/ui/GlassModal';
import { PressableScale } from '@/components/ui/PressableScale';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { formatDateTime } from '@/lib/format';
import { notificationRoute } from '@/notifications/route';
import type { NotificationItem } from '@/types/api';
import {
  FALLBACK_NOTIFICATION_STYLE,
  NOTIFICATION_TYPE_STYLE,
} from './notificationAppearance';

function tapFeedback() {
  if (Platform.OS !== 'web') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }
}

function NotificationRow({
  item,
  onPress,
}: {
  item: NotificationItem;
  onPress: () => void;
}) {
  const isUnread = !item.readAt;
  const progress = useSharedValue(isUnread ? 1 : 0);
  const appearance = NOTIFICATION_TYPE_STYLE[item.type] ?? FALLBACK_NOTIFICATION_STYLE;

  useEffect(() => {
    progress.set(
      withTiming(isUnread ? 1 : 0, {
        duration: 220,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [isUnread, progress]);

  const backgroundStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.get(),
      [0, 1],
      [glass.surface, glass.brandTint],
    ),
    borderColor: interpolateColor(
      progress.get(),
      [0, 1],
      [glass.border, glass.brandBorder],
    ),
  }));

  const dotStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ scale: 0.6 + progress.get() * 0.4 }],
  }));

  return (
    <PressableScale
      pressedScale={0.985}
      onPress={() => {
        if (Platform.OS !== 'web' && isUnread) {
          void Haptics.selectionAsync().catch(() => {});
        }
        onPress();
      }}
      style={styles.item}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${isUnread ? 'Unread' : 'Read'}`}
    >
      <Animated.View pointerEvents="none" style={[styles.itemBg, backgroundStyle]} />
      <View style={[styles.itemIcon, { backgroundColor: appearance.bg }]}>
        <Ionicons name={appearance.icon} size={18} color={appearance.ink} />
      </View>
      <View style={styles.itemBody}>
        <View style={styles.itemTitleRow}>
          <Text style={styles.itemTitle} numberOfLines={1}>
            {item.title}
          </Text>
          <Animated.View style={[styles.unreadDot, dotStyle]} />
        </View>
        <Text style={styles.itemBodyText} numberOfLines={3}>
          {item.body}
        </Text>
        <Text style={styles.itemTime}>{formatDateTime(item.createdAt)}</Text>
      </View>
    </PressableScale>
  );
}

export function NotificationPanel({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { height } = useWindowDimensions();

  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'panel'],
    queryFn: () => notificationsApi.list({ limit: 30 }),
    enabled: visible,
  });

  const items: NotificationItem[] = notificationsQuery.data?.data ?? [];
  const unread = notificationsQuery.data?.meta?.unread ?? 0;
  const listMaxHeight = Math.max(240, height * 0.56);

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

  const openItem = (item: NotificationItem) => {
    void markOne(item);
    const route = notificationRoute(item.type, item.data);
    if (!route) return;
    onClose();
    router.push(route as never);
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
    <GlassModal visible={visible} onClose={onClose} variant="sheet">
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <Ionicons name="notifications-outline" size={19} color={colors.brandStrong} />
        </View>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.subtitle}>
            {unread > 0
              ? `${unread} unread update${unread === 1 ? '' : 's'}`
              : 'You are all caught up'}
          </Text>
        </View>
        <PressableScale
          pressedScale={0.9}
          onPress={() => {
            tapFeedback();
            onClose();
          }}
          style={styles.closeButton}
          accessibilityRole="button"
          accessibilityLabel="Close notifications"
        >
          <Ionicons name="close" size={18} color={colors.ink2} />
        </PressableScale>
      </View>

      {items.length > 0 ? (
        <View style={styles.toolbar}>
          <Text style={styles.toolbarLabel}>LATEST</Text>
          {unread > 0 ? (
            <PressableScale
              pressedScale={0.95}
              onPress={() => {
                tapFeedback();
                void markAll();
              }}
              style={styles.markAllButton}
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read"
            >
              <Ionicons name="checkmark-done-outline" size={14} color={colors.brandStrong} />
              <Text style={styles.markAllText}>Mark all read</Text>
            </PressableScale>
          ) : null}
        </View>
      ) : null}

      {notificationsQuery.isLoading ? (
        <SkeletonList rows={4} />
      ) : notificationsQuery.isError ? (
        <View style={styles.stateBox}>
          <View style={styles.stateIcon}>
            <Ionicons name="cloud-offline-outline" size={22} color={colors.brandStrong} />
          </View>
          <Text style={styles.stateTitle}>Couldn’t load notifications</Text>
          <Text style={styles.stateText}>Check your connection and try again.</Text>
          <PressableScale
            pressedScale={0.95}
            onPress={() => {
              tapFeedback();
              void notificationsQuery.refetch();
            }}
            style={styles.retryButton}
            accessibilityRole="button"
            accessibilityLabel="Retry loading notifications"
          >
            <Text style={styles.retryText}>Retry</Text>
          </PressableScale>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.stateBox}>
          <View style={styles.stateIcon}>
            <Ionicons name="notifications-off-outline" size={22} color={colors.brandStrong} />
          </View>
          <Text style={styles.stateTitle}>You’re all caught up</Text>
          <Text style={styles.stateText}>
            Event, payment and ticket updates will appear here.
          </Text>
        </View>
      ) : (
        <ScrollView
          style={{ maxHeight: listMaxHeight }}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        >
          {items.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              onPress={() => openItem(item)}
            />
          ))}
        </ScrollView>
      )}
    </GlassModal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  headerCopy: { flex: 1, minWidth: 0, gap: 2 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    color: colors.ink,
  },
  subtitle: { fontSize: 11.5, lineHeight: 16, color: colors.ink3 },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceSoft,
    borderWidth: 1,
    borderColor: glass.borderMuted,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  toolbarLabel: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: colors.brandStrong,
  },
  markAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  markAllText: { fontSize: 11, fontWeight: '800', color: colors.brandStrong },
  stateBox: {
    minHeight: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  stateIcon: {
    width: 48,
    height: 48,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.brandTint,
    borderWidth: 1,
    borderColor: glass.brandBorder,
  },
  stateTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.ink,
  },
  stateText: {
    maxWidth: 250,
    textAlign: 'center',
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.ink3,
  },
  retryButton: {
    marginTop: spacing.xs,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.brandInk,
  },
  retryText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  list: { gap: spacing.sm, paddingBottom: spacing.xs },
  item: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.xl,
    overflow: 'hidden',
  },
  itemBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radii.xl,
    borderWidth: 1,
  },
  itemIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBody: { flex: 1, minWidth: 0, gap: 3 },
  itemTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '800',
    color: colors.ink,
  },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  itemBodyText: { fontSize: 11.5, lineHeight: 16.5, color: colors.ink2 },
  itemTime: { fontSize: 10, color: colors.ink4, marginTop: 1 },
});
