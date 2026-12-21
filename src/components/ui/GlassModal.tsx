import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { glass, radii, spacing } from '@/theme';

interface GlassModalProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  variant?: 'center' | 'sheet';
  closeOnBackdrop?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

export function GlassModal({
  visible,
  onClose,
  children,
  variant = 'center',
  closeOnBackdrop = true,
  contentStyle,
}: GlassModalProps) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const mountedRef = useRef(visible);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progress = useSharedValue(0);

  useEffect(() => {
    mountedRef.current = mounted;
  }, [mounted]);

  useEffect(() => {
    if (visible) {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      progress.set(0);
      const mountFrame = requestAnimationFrame(() => {
        setMounted(true);
        requestAnimationFrame(() => {
          progress.set(
            withSpring(1, {
              damping: 22,
              stiffness: 240,
              mass: 0.75,
            }),
          );
        });
      });
      return () => cancelAnimationFrame(mountFrame);
    }

    if (!mountedRef.current) return undefined;
    progress.set(withTiming(0, { duration: 190, easing: Easing.out(Easing.cubic) }));
    closeTimer.current = setTimeout(() => setMounted(false), 210);
    return undefined;
  }, [visible, progress]);

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
  }));

  const panelStyle = useAnimatedStyle(() => {
    const value = progress.get();
    if (variant === 'sheet') {
      return {
        opacity: interpolate(value, [0, 0.5, 1], [0, 0.86, 1], Extrapolation.CLAMP),
        transform: [
          { translateY: interpolate(value, [0, 1], [64, 0], Extrapolation.CLAMP) },
        ],
      };
    }
    return {
      opacity: interpolate(value, [0, 0.5, 1], [0, 0.86, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(value, [0, 1], [22, 0], Extrapolation.CLAMP) },
        { scale: interpolate(value, [0, 1], [0.94, 1], Extrapolation.CLAMP) },
      ],
    };
  });

  if (!mounted) return null;

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
          <LinearGradient
            colors={['rgba(4,24,13,0.42)', 'rgba(3,18,10,0.78)']}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View pointerEvents="none" style={styles.scrimOrb} />
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeOnBackdrop ? onClose : undefined}
            accessibilityRole="button"
            accessibilityLabel="Close modal"
          />
        </Animated.View>

        <KeyboardAvoidingView
          pointerEvents="box-none"
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.layer,
            variant === 'sheet' && styles.sheetLayer,
          ]}
        >
          <Animated.View
            style={[
              styles.panel,
              variant === 'sheet' ? styles.sheetPanel : styles.centerPanel,
              {
                paddingBottom:
                  variant === 'sheet'
                    ? spacing.xl + Math.max(insets.bottom, 0)
                    : spacing.xl,
              },
              panelStyle,
              contentStyle,
            ]}
          >
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(255,255,255,0.78)', 'rgba(255,255,255,0.28)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            {variant === 'sheet' ? <View style={styles.handle} /> : null}
            {children}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrimOrb: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 999,
    right: -120,
    top: -100,
    backgroundColor: 'rgba(23,185,120,0.14)',
  },
  layer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  sheetLayer: {
    justifyContent: 'flex-end',
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  panel: {
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
    overflow: 'hidden',
    gap: spacing.md,
  },
  centerPanel: {
    width: '100%',
    maxWidth: 420,
    borderRadius: radii.xxl,
    padding: spacing.xl,
  },
  sheetPanel: {
    width: '100%',
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(13,26,18,0.16)',
    marginBottom: spacing.xs,
  },
});
