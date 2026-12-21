import { useEffect, useMemo, useState, type ComponentRef, type RefObject } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { fonts, radii, shadows } from '@/theme';
import { chunkPages, visibleQuickActions, type QuickAction } from '@/navigation/config';
import { useAuth } from '@/auth/context';
import { PressableScale } from '@/components/ui/PressableScale';

interface QuickMenuProps {
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
  blurTargetRef: RefObject<ComponentRef<typeof View> | null>;
  bottomOffset: number;
}

const NAV_ACCENT = '#0BC49A';

// Circle centers in px above the top of the tab bar, matched to the reference arc.
const POSITIONS = [
  { left: '14%', bottom: -6 },
  { left: '26%', bottom: 74 },
  { left: '50%', bottom: 103 },
  { left: '74%', bottom: 74 },
  { left: '86%', bottom: -6 },
] as const;

const SPRING_PAGE = { damping: 18, stiffness: 190, mass: 0.75 };
const SPRING_DOT = { damping: 16, stiffness: 230, mass: 0.55 };

export function QuickMenu({
  open,
  onClose,
  onClosed,
  blurTargetRef,
  bottomOffset,
}: QuickMenuProps) {
  const { canAny } = useAuth();
  const actions = useMemo(() => visibleQuickActions(canAny), [canAny]);
  const pages = useMemo(() => chunkPages(actions, 5), [actions]);
  const { width: windowWidth } = useWindowDimensions();
  const [pageIndex, setPageIndex] = useState(0);
  const progress = useSharedValue(0);
  const pagePos = useSharedValue(0);

  useEffect(() => {
    if (open) {
      progress.set(
        withSpring(1, {
          damping: 20,
          stiffness: 190,
          mass: 0.75,
        }),
      );
      return;
    }
    progress.set(
      withTiming(0, {
        duration: 190,
        easing: Easing.in(Easing.cubic),
      }),
    );
    const timer = setTimeout(onClosed, 220);
    return () => clearTimeout(timer);
  }, [open, onClosed, progress]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
  }));

  const pagerStyle = useAnimatedStyle(() => {
    const value = progress.get();
    return {
      opacity: value,
      transform: [
        {
          translateY: interpolate(value, [0, 1], [16, 0], Extrapolation.CLAMP),
        },
        {
          scale: interpolate(value, [0, 0.7, 1], [0.82, 1.04, 1], Extrapolation.CLAMP),
        },
      ],
    };
  });

  const arcWidth = Math.min(windowWidth, 420);

  const run = (action: QuickAction) => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onClose();
    router.push(action.route as never);
  };

  const changePage = (dir: number) => {
    if (pages.length <= 1) return;
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    const next = (pageIndex + dir + pages.length) % pages.length;
    if (dir > 0 && pageIndex === pages.length - 1) {
      pagePos.set(-1);
    } else if (dir < 0 && pageIndex === 0) {
      pagePos.set(pages.length);
    }
    setPageIndex(next);
    pagePos.set(withSpring(next, SPRING_PAGE));
  };

  return (
    <View style={styles.layer} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
        <BlurView
          blurTarget={blurTargetRef}
          blurMethod="dimezisBlurView"
          intensity={55}
          tint="dark"
          style={StyleSheet.absoluteFill}
        />
        <Pressable
          style={styles.scrim}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close quick menu"
        />
      </Animated.View>

      <View
        pointerEvents="box-none"
        style={[
          styles.arc,
          {
            bottom: bottomOffset,
            width: arcWidth,
            marginLeft: -arcWidth / 2,
          },
        ]}
      >
        {pages.map((page, pageIdx) => (
          <QuickPage
            key={pageIdx}
            index={pageIdx}
            page={page}
            active={pageIdx === pageIndex}
            progress={progress}
            pagePos={pagePos}
            onAction={run}
          />
        ))}
      </View>

      <Animated.View
        style={[styles.pager, { bottom: bottomOffset + 42 }, pagerStyle]}
      >
        <PressableScale
          pressedScale={0.8}
          onPress={() => changePage(-1)}
          style={[styles.pagerBtn, pages.length <= 1 && styles.pagerBtnMuted]}
          accessibilityRole="button"
          accessibilityLabel="Previous quick actions"
          accessibilityState={{ disabled: pages.length <= 1 }}
        >
          <Ionicons name="chevron-back" size={17} color="#FFFFFF" />
        </PressableScale>
        <View style={styles.dots}>
          {pages.map((_, index) => (
            <PagerDot key={index} active={index === pageIndex} />
          ))}
        </View>
        <PressableScale
          pressedScale={0.8}
          onPress={() => changePage(1)}
          style={[styles.pagerBtn, pages.length <= 1 && styles.pagerBtnMuted]}
          accessibilityRole="button"
          accessibilityLabel="Next quick actions"
          accessibilityState={{ disabled: pages.length <= 1 }}
        >
          <Ionicons name="chevron-forward" size={17} color="#FFFFFF" />
        </PressableScale>
      </Animated.View>
    </View>
  );
}

function QuickPage({
  index,
  page,
  active,
  progress,
  pagePos,
  onAction,
}: {
  index: number;
  page: QuickAction[];
  active: boolean;
  progress: SharedValue<number>;
  pagePos: SharedValue<number>;
  onAction: (action: QuickAction) => void;
}) {
  const pageStyle = useAnimatedStyle(() => {
    const delta = index - pagePos.get();
    const distance = Math.abs(delta);
    return {
      opacity:
        progress.get() *
        interpolate(distance, [0, 0.25, 1], [1, 0.35, 0], Extrapolation.CLAMP),
      transform: [
        { translateX: delta * 54 },
        {
          scale: interpolate(distance, [0, 1], [1, 0.86], Extrapolation.CLAMP),
        },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents={active ? 'box-none' : 'none'}
      style={[StyleSheet.absoluteFill, pageStyle]}
    >
      {page.map((action, itemIndex) => (
        <QuickActionItem
          key={action.key}
          action={action}
          index={itemIndex}
          progress={progress}
          onAction={onAction}
        />
      ))}
    </Animated.View>
  );
}

function QuickActionItem({
  action,
  index,
  progress,
  onAction,
}: {
  action: QuickAction;
  index: number;
  progress: SharedValue<number>;
  onAction: (action: QuickAction) => void;
}) {
  const entryStyle = useAnimatedStyle(() => {
    const start = index * 0.06;
    const local = interpolate(
      progress.get(),
      [start, Math.min(1, start + 0.55)],
      [0, 1],
      Extrapolation.CLAMP,
    );
    return {
      opacity: local,
      transform: [
        {
          translateY: interpolate(local, [0, 1], [28, 0], Extrapolation.CLAMP),
        },
        {
          scale: interpolate(
            local,
            [0, 0.72, 1],
            [0.35, 1.07, 1],
            Extrapolation.CLAMP,
          ),
        },
      ],
    };
  });

  const position = POSITIONS[index] ?? POSITIONS[POSITIONS.length - 1];

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.actionWrap, position, entryStyle]}
    >
      <PressableScale
        pressedScale={0.9}
        onPress={() => onAction(action)}
        style={styles.action}
        accessibilityRole="button"
        accessibilityLabel={action.label}
      >
        <View style={styles.circle}>
          <Ionicons name={action.icon} size={25} color={action.color} />
        </View>
        <View style={styles.labelPill}>
          <Text style={styles.label} numberOfLines={2}>
            {action.label}
          </Text>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

function PagerDot({ active }: { active: boolean }) {
  const activeAnim = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    activeAnim.set(withSpring(active ? 1 : 0, SPRING_DOT));
  }, [active, activeAnim]);

  const dotStyle = useAnimatedStyle(() => {
    const value = activeAnim.get();
    return {
      width: interpolate(value, [0, 1], [5, 16], Extrapolation.CLAMP),
      backgroundColor: interpolateColor(
        value,
        [0, 1],
        ['rgba(255,255,255,0.34)', NAV_ACCENT],
      ),
    };
  });

  return <Animated.View style={[styles.dot, dotStyle]} />;
}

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
    backgroundColor: 'rgba(16, 24, 20, 0.42)',
  },
  arc: {
    position: 'absolute',
    left: '50%',
    height: 240,
    pointerEvents: 'box-none',
  },
  actionWrap: {
    position: 'absolute',
    width: 112,
    height: 100,
    marginLeft: -56,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  action: {
    alignItems: 'center',
  },
  circle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#06140D',
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 7 },
    elevation: 9,
  },
  labelPill: {
    marginTop: 4,
    minHeight: 24,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#1A252B',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 108,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    fontWeight: '600',
    lineHeight: 13.5,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  pager: {
    position: 'absolute',
    left: '50%',
    width: 138,
    height: 34,
    marginLeft: -69,
    paddingHorizontal: 5,
    borderRadius: radii.pill,
    backgroundColor: '#1A262D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...shadows.card,
  },
  pagerBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagerBtnMuted: { opacity: 0.35 },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    height: 5,
    borderRadius: 3,
  },
});
