import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Dimensions,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { colors, fonts, radii, shadows } from '@/theme';
import { chunkPages, visibleQuickActions } from '@/navigation/config';
import { useAuth } from '@/auth/context';

interface QuickMenuProps {
  onClose: () => void;
}

const POSITIONS = [
  { left: '12%' as const, bottom: 52 },
  { left: '26%' as const, bottom: 152 },
  { left: '50%' as const, bottom: 202 },
  { left: '74%' as const, bottom: 152 },
  { left: '88%' as const, bottom: 52 },
];

export function QuickMenu({ onClose }: QuickMenuProps) {
  const { canAny } = useAuth();
  const actions = useMemo(() => visibleQuickActions(canAny), [canAny]);
  const pages = useMemo(() => chunkPages(actions, 5), [actions]);
  const [pageIndex, setPageIndex] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.spring(progress, {
      toValue: 1,
      damping: 18,
      stiffness: 170,
      mass: 0.8,
      useNativeDriver: true,
    }).start();
  }, [progress]);

  const page = pages[pageIndex] ?? [];

  const run = (route: string) => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onClose();
    router.push(route as never);
  };

  const changePage = (dir: number) => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    setPageIndex((current) => (current + dir + pages.length) % pages.length);
  };

  return (
    <View style={styles.layer} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close quick menu" />
      </Animated.View>

      <View style={styles.arc} pointerEvents="box-none">
        {page.map((action, index) => {
          const position = POSITIONS[index] ?? POSITIONS[POSITIONS.length - 1];
          const delay = index * 45;
          const animatedStyle = {
            opacity: progress,
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [26 + delay * 0.1, 0],
                }),
              },
              {
                scale: progress.interpolate({
                  inputRange: [0, 0.7, 1],
                  outputRange: [0.45, 1.06, 1],
                }),
              },
            ],
          };

          return (
            <Animated.View
              key={action.key}
              style={[styles.actionWrap, position, animatedStyle]}
            >
              <Pressable
                style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
                onPress={() => run(action.route)}
                accessibilityRole="button"
                accessibilityLabel={action.label}
              >
                <View style={styles.circle}>
                  <Ionicons name={action.icon} size={23} color={action.color} />
                </View>
                <View style={styles.labelPill}>
                  <Text style={styles.label} numberOfLines={1}>
                    {action.label}
                  </Text>
                </View>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>

      {pages.length > 1 ? (
        <Animated.View style={[styles.pager, { opacity: progress }]}>
          <Pressable
            style={styles.pagerBtn}
            onPress={() => changePage(-1)}
            accessibilityRole="button"
            accessibilityLabel="Previous quick actions"
          >
            <Ionicons name="chevron-back" size={16} color="rgba(255,255,255,0.8)" />
          </Pressable>
          <View style={styles.dots}>
            {pages.map((_, index) => (
              <View
                key={index}
                style={[styles.dot, index === pageIndex && styles.dotActive]}
              />
            ))}
          </View>
          <Pressable
            style={styles.pagerBtn}
            onPress={() => changePage(1)}
            accessibilityRole="button"
            accessibilityLabel="Next quick actions"
          >
            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.8)" />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const ARC_WIDTH = Math.min(360, Dimensions.get('window').width);

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    elevation: 9,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(8, 17, 13, 0.58)',
  },
  arc: {
    position: 'absolute',
    left: '50%',
    bottom: 0,
    width: ARC_WIDTH,
    height: 360,
    marginLeft: -ARC_WIDTH / 2,
    pointerEvents: 'box-none',
  },
  actionWrap: {
    position: 'absolute',
    alignItems: 'center',
    transform: [{ translateX: -36 }],
    width: 72,
  },
  action: {
    alignItems: 'center',
    gap: 6,
  },
  actionPressed: { transform: [{ scale: 0.94 }] },
  circle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 7,
  },
  labelPill: {
    height: 23,
    paddingHorizontal: 9,
    borderRadius: radii.pill,
    backgroundColor: '#10241A',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 9.5,
    fontWeight: '600',
    color: colors.white,
  },
  pager: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 110,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(13, 27, 20, 0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    ...shadows.card,
  },
  pagerBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  dotActive: { width: 14, backgroundColor: '#34D399' },
});
