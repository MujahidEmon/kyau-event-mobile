import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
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
import { radii, spacing } from '@/theme';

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
              damping: 24,
              stiffness: 250,
              mass: 0.8,
            }),
          );
        });
      });
      return () => cancelAnimationFrame(mountFrame);
    }

    if (!mountedRef.current) return undefined;
    progress.set(
      withTiming(0, { duration: 230, easing: Easing.bezier(0.32, 0, 0.24, 1) }),
    );
    closeTimer.current = setTimeout(() => setMounted(false), 250);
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
        opacity: interpolate(value, [0, 0.4, 1], [0, 0.88, 1], Extrapolation.CLAMP),
        transform: [
          { translateY: interpolate(value, [0, 1], [96, 0], Extrapolation.CLAMP) },
        ],
      };
    }
    return {
      opacity: interpolate(value, [0, 0.4, 1], [0, 0.88, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(value, [0, 1], [20, 0], Extrapolation.CLAMP) },
        { scale: interpolate(value, [0, 1], [0.95, 1], Extrapolation.CLAMP) },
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
            colors={['rgba(4,24,13,0.56)', 'rgba(2,16,9,0.84)']}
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
          behavior="padding"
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
              colors={['rgba(255,255,255,0.84)', 'rgba(232,245,238,0.58)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View pointerEvents="none" style={styles.panelGlow} />
            <View pointerEvents="none" style={styles.panelAccent} />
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
    backgroundColor: 'rgba(250,253,251,0.98)',
    borderWidth: 1,
    borderColor: 'rgba(207,229,216,0.95)',
    overflow: 'hidden',
    gap: spacing.md,
    shadowColor: '#03180C',
    shadowOpacity: 0.24,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 16,
  },
  panelGlow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 999,
    right: -95,
    top: -115,
    backgroundColor: 'rgba(15,137,67,0.10)',
  },
  panelAccent: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 999,
    left: -80,
    bottom: -95,
    backgroundColor: 'rgba(243,116,44,0.06)',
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
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(8,63,32,0.22)',
    marginBottom: spacing.xs,
  },
});
