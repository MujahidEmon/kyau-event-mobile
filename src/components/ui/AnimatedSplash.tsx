import { useEffect, useRef, useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { colors, fonts } from '@/theme';

const LOGO = require('@/assets/images/logo.png');
const SPLASH_BG = '#F7FBF8';
const MIN_SPLASH_MS = 1900;

interface AnimatedSplashProps {
  ready: boolean;
  onFinish: () => void;
}

function PulseDot({ delay, color }: { delay: number; color: string }) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 520, easing: Easing.inOut(Easing.ease) }),
            withTiming(0, { duration: 520, easing: Easing.inOut(Easing.ease) }),
          ),
          -1,
          false,
        ),
      ),
    );
    return () => cancelAnimation(pulse);
  }, [delay, pulse]);

  const dotStyle = useAnimatedStyle(() => {
    const value = pulse.get();
    return {
      opacity: interpolate(value, [0, 1], [0.32, 1], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(value, [0, 1], [0.78, 1.12], Extrapolation.CLAMP) }],
    };
  });

  return <Animated.View style={[styles.dot, { backgroundColor: color }, dotStyle]} />;
}

export function AnimatedSplash({ ready, onFinish }: AnimatedSplashProps) {
  const startedRef = useRef(false);
  const exitingRef = useRef(false);
  const minTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [minElapsed, setMinElapsed] = useState(false);

  const intro = useSharedValue(0);
  const textIn = useSharedValue(0);
  const exit = useSharedValue(0);
  const logoScale = useSharedValue(1);
  const ringSpin = useSharedValue(0);
  const ringSpinReverse = useSharedValue(0);

  const handleLayout = (_event: LayoutChangeEvent) => {
    if (startedRef.current) return;
    startedRef.current = true;

    SplashScreen.hideAsync()
      .catch(() => {})
      .finally(() => {
        intro.set(
          withTiming(1, {
            duration: 950,
            easing: Easing.out(Easing.cubic),
          }),
        );
        textIn.set(
          withDelay(
            260,
            withTiming(1, {
              duration: 720,
              easing: Easing.out(Easing.cubic),
            }),
          ),
        );
        logoScale.set(
          withDelay(
            60,
            withRepeat(
              withSequence(
                withTiming(1.05, {
                  duration: 1000,
                  easing: Easing.inOut(Easing.cubic),
                }),
                withTiming(1, {
                  duration: 1000,
                  easing: Easing.inOut(Easing.cubic),
                }),
              ),
              -1,
              false,
            ),
          ),
        );
        ringSpin.set(
          withRepeat(
            withTiming(1, { duration: 9000, easing: Easing.linear }),
            -1,
            false,
          ),
        );
        ringSpinReverse.set(
          withRepeat(
            withTiming(1, { duration: 13000, easing: Easing.linear }),
            -1,
            false,
          ),
        );
        minTimerRef.current = setTimeout(() => setMinElapsed(true), MIN_SPLASH_MS);
      });
  };

  useEffect(() => {
    if (!startedRef.current || !ready || !minElapsed || exitingRef.current) return;
    exitingRef.current = true;
    exit.set(
      withTiming(1, {
        duration: 440,
        easing: Easing.in(Easing.cubic),
      }),
    );
    const finishTimer = setTimeout(() => onFinish(), 470);
    return () => clearTimeout(finishTimer);
  }, [ready, minElapsed, exit, onFinish]);

  useEffect(
    () => () => {
      if (minTimerRef.current) clearTimeout(minTimerRef.current);
    },
    [],
  );

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(exit.get(), [0, 0.7, 1], [1, 0.92, 0], Extrapolation.CLAMP),
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: intro.get(),
  }));

  const stageStyle = useAnimatedStyle(() => {
    const leave = exit.get();
    return {
      opacity: interpolate(leave, [0, 1], [1, 0.85], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(leave, [0, 1], [0, -18], Extrapolation.CLAMP) },
        { scale: interpolate(leave, [0, 1], [1, 1.06], Extrapolation.CLAMP) },
      ],
    };
  });

  const glowStyle = useAnimatedStyle(() => {
    const value = intro.get();
    return {
      opacity: interpolate(value, [0, 1], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(value, [0, 1], [0.66, 1], Extrapolation.CLAMP) }],
    };
  });

  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.get() }],
  }));

  const ringOuterStyle = useAnimatedStyle(() => {
    const value = intro.get();
    return {
      opacity: interpolate(value, [0, 1], [0, 0.72], Extrapolation.CLAMP),
      transform: [
        { scale: interpolate(value, [0, 1], [0.78, 1], Extrapolation.CLAMP) },
        { rotate: `${interpolate(ringSpin.get(), [0, 1], [0, 360])}deg` },
      ],
    };
  });

  const ringInnerStyle = useAnimatedStyle(() => {
    const value = intro.get();
    return {
      opacity: interpolate(value, [0, 1], [0, 0.85], Extrapolation.CLAMP),
      transform: [
        { scale: interpolate(value, [0, 1], [0.72, 1], Extrapolation.CLAMP) },
        { rotate: `${interpolate(ringSpinReverse.get(), [0, 1], [360, 0])}deg` },
      ],
    };
  });

  const textStyle = useAnimatedStyle(() => {
    const value = textIn.get();
    return {
      opacity: value,
      transform: [{ translateY: interpolate(value, [0, 1], [18, 0], Extrapolation.CLAMP) }],
    };
  });

  return (
    <Animated.View
      onLayout={handleLayout}
      style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle]}
      pointerEvents="auto"
    >
      <View style={[StyleSheet.absoluteFill, styles.background]}>
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
          <LinearGradient
            colors={['#F9FDFB', '#F1F9F5', '#F7FBF8']}
            locations={[0, 0.55, 1]}
            start={{ x: 0.08, y: 0 }}
            end={{ x: 0.92, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Animated.View style={[styles.greenGlow, glowStyle]} />
          <Animated.View style={[styles.orangeGlow, glowStyle]} />
          <View pointerEvents="none" style={styles.sheen} />
        </Animated.View>
      </View>

      <Animated.View style={[styles.content, stageStyle]}>
        <View style={styles.logoStage}>
          <Animated.View style={[styles.centerGlow, glowStyle]} />
          <Animated.View style={[styles.ringOuter, ringOuterStyle]} />
          <Animated.View style={[styles.ringInner, ringInnerStyle]} />
          <Animated.View style={logoStyle}>
            <Image source={LOGO} style={styles.logo} resizeMode="contain" />
          </Animated.View>
        </View>

        <Animated.View style={[styles.wordmarkBlock, textStyle]}>
          <Text style={styles.wordmark}>
            KYAU <Text style={styles.wordmarkAccent}>Events</Text>
          </Text>
          <Text style={styles.university}>KHWAJA YUNUS ALI UNIVERSITY</Text>
          <Text style={styles.tagline}>Every campus event, one place.</Text>
        </Animated.View>

        <Animated.View style={[styles.dots, textStyle]}>
          <PulseDot delay={0} color="#0F8943" />
          <PulseDot delay={160} color="#F3742C" />
          <PulseDot delay={320} color="#0B6C34" />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 9999,
    elevation: 9999,
  },
  background: {
    backgroundColor: SPLASH_BG,
    overflow: 'hidden',
  },
  greenGlow: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 170,
    right: -120,
    top: -110,
    backgroundColor: 'rgba(15,137,67,0.14)',
  },
  orangeGlow: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    left: -130,
    bottom: -90,
    backgroundColor: 'rgba(243,116,44,0.10)',
  },
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 220,
    backgroundColor: 'rgba(255,255,255,0.24)',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  logoStage: {
    width: 300,
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerGlow: {
    position: 'absolute',
    width: 208,
    height: 208,
    borderRadius: 104,
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  ringOuter: {
    position: 'absolute',
    width: 276,
    height: 276,
    borderRadius: 138,
    borderWidth: 2,
    borderColor: 'transparent',
    borderTopColor: 'rgba(15,137,67,0.55)',
    borderRightColor: 'rgba(15,137,67,0.55)',
  },
  ringInner: {
    position: 'absolute',
    width: 236,
    height: 236,
    borderRadius: 118,
    borderWidth: 2,
    borderColor: 'transparent',
    borderTopColor: 'rgba(243,116,44,0.55)',
    borderLeftColor: 'rgba(243,116,44,0.55)',
  },
  logo: {
    width: 156,
    height: 156,
  },
  wordmarkBlock: {
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  wordmark: {
    fontFamily: fonts.bold,
    fontSize: 31,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.ink,
  },
  wordmarkAccent: { color: colors.brandStrong },
  university: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 2.1,
    color: colors.ink3,
    marginTop: 1,
  },
  tagline: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.ink3,
    marginTop: 2,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 26,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
});
