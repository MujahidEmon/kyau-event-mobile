import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentRef,
  type RefObject,
} from 'react';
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
import {
  GestureDetector,
  usePanGesture,
  type PanGestureActiveEvent,
} from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { fonts, radii, shadows } from '@/theme';
import { visibleQuickActions, type QuickAction } from '@/navigation/config';
import { useAuth } from '@/auth/context';

interface QuickMenuProps {
  open: boolean;
  onClose: () => void;
  blurTargetRef: RefObject<ComponentRef<typeof View> | null>;
  bottomOffset: number;
}

const MENU_DOT_ACTIVE = '#34D399';
const MENU_DOT_INACTIVE = 'rgba(255,255,255,0.28)';
const MENU_PILL_BG = '#10241A';
const MENU_PAGER_BG = 'rgba(13, 27, 20, 0.94)';

const ORBIT_RADIUS = 148;
const ORBIT_CENTER_HEIGHT = 31;
const SLOT_ANGLE = 37.5;
const START_ANGLE = 165;
const SPIN_STEP_PX = 72;
const MOMENTUM_SECONDS = 0.09;
const MAX_FLING_STEPS = 2;
const SPRING_SPIN = { damping: 18, stiffness: 170, mass: 0.85 };
const SPRING_DOT = { damping: 16, stiffness: 230, mass: 0.55 };

export const QuickMenu = memo(function QuickMenu({
  open,
  onClose,
  blurTargetRef,
  bottomOffset,
}: QuickMenuProps) {
  const { canAny, canAll } = useAuth();
  const actions = useMemo(() => visibleQuickActions(canAny, canAll), [canAny, canAll]);
  const count = actions.length;
  const { width: windowWidth } = useWindowDimensions();
  const [offsetIndex, setOffsetIndex] = useState(0);
  const [blurVisible, setBlurVisible] = useState(false);
  const progress = useSharedValue(0);
  const offset = useSharedValue(0);
  const spinTarget = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const gestureStart = useSharedValue(0);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setBlurVisible(true), 0);
    return () => clearTimeout(timer);
  }, [open]);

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
    const timer = setTimeout(() => setBlurVisible(false), 210);
    return () => clearTimeout(timer);
  }, [open, progress]);

  const syncSpinIndex = useCallback(
    (target: number) => {
      if (count <= 0) return;
      setOffsetIndex(((target % count) + count) % count);
      if (Platform.OS !== 'web') {
        void Haptics.selectionAsync().catch(() => {});
      }
    },
    [count],
  );

  const spinBy = useCallback(
    (dir: number) => {
      if (count <= 1) return;
      if (Platform.OS !== 'web') {
        void Haptics.selectionAsync().catch(() => {});
      }
      const target = spinTarget.get() + dir;
      spinTarget.set(target);
      offset.set(withSpring(target, SPRING_SPIN));
      setOffsetIndex(((target % count) + count) % count);
    },
    [count, offset, spinTarget],
  );

  const panConfig = useMemo(
    () => ({
      enabled: open && count > 1,
      cancelsTouchesInView: true,
      activeOffsetX: [-10, 10] as [number, number],
      failOffsetY: [-18, 18] as [number, number],
      onActivate: (event: PanGestureActiveEvent) => {
        'worklet';
        cancelAnimation(offset);
        const current = offset.get();
        gestureStart.set(current);
        dragStart.set(current + event.translationX / SPIN_STEP_PX);
        spinTarget.set(current);
      },
      onUpdate: (event: PanGestureActiveEvent) => {
        'worklet';
        if (count <= 0) return;
        const next = dragStart.get() - event.translationX / SPIN_STEP_PX;
        offset.set(next);
        spinTarget.set(next);
      },
      onDeactivate: (event: PanGestureActiveEvent) => {
        'worklet';
        if (count <= 0) return;
        const startOffset = gestureStart.get();
        const base = Math.round(startOffset);
        const current = offset.get();
        const moved = current - startOffset;
        const projected = Math.round(
          base + moved - (event.velocityX * MOMENTUM_SECONDS) / SPIN_STEP_PX,
        );
        let target = projected;
        if (target === base && Math.abs(moved) > 0.2) {
          target = base + (moved > 0 ? 1 : -1);
        }
        target = base + Math.max(-MAX_FLING_STEPS, Math.min(MAX_FLING_STEPS, target - base));
        spinTarget.set(target);
        offset.set(withSpring(target, SPRING_SPIN));
        scheduleOnRN(syncSpinIndex, target);
      },
    }),
    [count, dragStart, gestureStart, offset, open, spinTarget, syncSpinIndex],
  );

  const panGesture = usePanGesture(panConfig);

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
  const pageCount = Math.max(1, Math.ceil(count / 5));
  const activePage = Math.floor(offsetIndex / 5);
  const copyCount = count > 5 && count < 7 ? 2 : 1;
  const visibleIndices = useMemo(() => {
    const set = new Set<number>();
    if (count <= 0) return set;
    for (let slot = 0; slot < Math.min(5, count); slot += 1) {
      set.add((offsetIndex + slot) % count);
    }
    return set;
  }, [count, offsetIndex]);

  const run = useCallback(
    (action: QuickAction) => {
      if (Platform.OS !== 'web') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
      onClose();
      router.push(action.route as never);
    },
    [onClose],
  );

  const showBlur = open || blurVisible;

  return (
    <GestureDetector gesture={panGesture}>
      <View style={styles.layer} pointerEvents={open ? 'auto' : 'none'}>
        <Animated.View
          style={[StyleSheet.absoluteFill, backdropStyle]}
          pointerEvents={open ? 'auto' : 'none'}
        >
          {showBlur && Platform.OS === 'ios' ? (
            <BlurView
              blurTarget={blurTargetRef}
              intensity={48}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
          ) : null}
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
          {actions.map((action, index) => (
            <Fragment key={action.key}>
              <WheelItem
                action={action}
                index={index}
                copy={0}
                count={count}
                offset={offset}
                progress={progress}
                interactive={open && visibleIndices.has(index)}
                onAction={run}
              />
              {copyCount === 2 ? (
                <WheelItem
                  action={action}
                  index={index}
                  copy={1}
                  count={count}
                  offset={offset}
                  progress={progress}
                  interactive={false}
                  onAction={run}
                />
              ) : null}
            </Fragment>
          ))}
        </View>

        {count > 5 ? (
          <Animated.View
            style={[styles.pager, { bottom: bottomOffset + 42 }, pagerStyle]}
            pointerEvents={open ? 'auto' : 'none'}
          >
            <PressableScaleButton
              onPress={() => spinBy(-1)}
              muted={count <= 1}
              label="Previous quick actions"
            >
              <Ionicons name="chevron-back" size={17} color="rgba(255,255,255,0.85)" />
            </PressableScaleButton>
            <View style={styles.dots}>
              {Array.from({ length: pageCount }).map((_, index) => (
                <PagerDot key={index} active={index === activePage} />
              ))}
            </View>
            <PressableScaleButton
              onPress={() => spinBy(1)}
              muted={count <= 1}
              label="Next quick actions"
            >
              <Ionicons name="chevron-forward" size={17} color="rgba(255,255,255,0.85)" />
            </PressableScaleButton>
          </Animated.View>
        ) : null}
      </View>
    </GestureDetector>
  );
});

function PressableScaleButton({
  onPress,
  muted,
  label,
  children,
}: {
  onPress: () => void;
  muted: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={muted}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: muted }}
      style={({ pressed }) => [
        styles.pagerBtn,
        muted && styles.pagerBtnMuted,
        pressed && styles.pagerBtnPressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

const WheelItem = memo(function WheelItem({
  action,
  index,
  copy,
  count,
  offset,
  progress,
  interactive,
  onAction,
}: {
  action: QuickAction;
  index: number;
  copy: number;
  count: number;
  offset: SharedValue<number>;
  progress: SharedValue<number>;
  interactive: boolean;
  onAction: (action: QuickAction) => void;
}) {
  const wheelStyle = useAnimatedStyle(() => {
    if (count <= 0) {
      return { opacity: 0 };
    }
    const safeCount = count;
    const raw = (((index - offset.get()) % safeCount) + safeCount) % safeCount;
    let delta = raw;
    if (copy === 0) {
      if (safeCount >= 7 && raw > safeCount - 1) {
        delta = raw - safeCount;
      }
    } else {
      delta = raw - safeCount;
    }

    if (delta <= -1 || delta >= 5) {
      return { opacity: 0, transform: [{ scale: 0.4 }] };
    }

    let visibility = 1;
    if (delta < 0) {
      visibility = delta + 1;
    } else if (delta > 4) {
      visibility = 5 - delta;
    }

    const centered = count <= 5;
    const angleDeg = centered
      ? 90 + ((count - 1) / 2 - delta) * SLOT_ANGLE
      : START_ANGLE - delta * SLOT_ANGLE;
    const angle = (angleDeg * Math.PI) / 180;
    const translateX = Math.cos(angle) * ORBIT_RADIUS;
    const translateY = -Math.sin(angle) * ORBIT_RADIUS;

    let edgeScale = 1;
    if (delta < 0) {
      edgeScale = 0.6 + 0.4 * (delta + 1);
    } else if (delta > 4) {
      edgeScale = 1 - 0.4 * (delta - 4);
    }

    const slot = Math.max(0, Math.min(4, delta));
    const start = slot * 0.05;
    const local = interpolate(
      progress.get(),
      [start, Math.min(1, start + 0.52)],
      [0, 1],
      Extrapolation.CLAMP,
    );
    const entryScale = interpolate(
      local,
      [0, 0.72, 1],
      [0.35, 1.06, 1],
      Extrapolation.CLAMP,
    );

    return {
      opacity: visibility * local,
      transform: [
        { translateX },
        { translateY },
        { scale: edgeScale * entryScale },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents={interactive ? 'box-none' : 'none'}
      style={[styles.wheelItem, wheelStyle]}
    >
      <Pressable
        onPress={() => onAction(action)}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
      >
        <View style={styles.circle}>
          <Ionicons name={action.icon} size={24} color={action.color} />
        </View>
        <View style={styles.labelPill}>
          <Text style={styles.label} numberOfLines={2}>
            {action.label}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
});

function PagerDot({ active }: { active: boolean }) {
  const activeAnim = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    activeAnim.set(withSpring(active ? 1 : 0, SPRING_DOT));
  }, [active, activeAnim]);

  const dotStyle = useAnimatedStyle(() => {
    const value = activeAnim.get();
    return {
      width: interpolate(value, [0, 1], [5, 15], Extrapolation.CLAMP),
      backgroundColor: interpolateColor(
        value,
        [0, 1],
        [MENU_DOT_INACTIVE, MENU_DOT_ACTIVE],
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
    backgroundColor: 'rgba(8, 17, 13, 0.44)',
  },
  arc: {
    position: 'absolute',
    left: '50%',
    height: 240,
    pointerEvents: 'box-none',
  },
  wheelItem: {
    position: 'absolute',
    left: '50%',
    bottom: ORBIT_CENTER_HEIGHT - (100 - 25),
    width: 112,
    height: 100,
    marginLeft: -56,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  action: {
    alignItems: 'center',
  },
  actionPressed: {
    transform: [{ scale: 0.9 }],
    opacity: 0.9,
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
    shadowOpacity: 0.24,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  labelPill: {
    marginTop: 4,
    minHeight: 24,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: MENU_PILL_BG,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 108,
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
    backgroundColor: MENU_PAGER_BG,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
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
  pagerBtnPressed: { transform: [{ scale: 0.82 }], opacity: 0.75 },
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
