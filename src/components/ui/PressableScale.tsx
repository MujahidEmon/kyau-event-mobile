import type { ReactNode } from 'react';
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface PressableScaleProps
  extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  pressedScale?: number;
  children?: ReactNode;
}

export function PressableScale({
  style,
  pressedScale = 0.94,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: PressableScaleProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      style={[style, animatedStyle]}
      onPressIn={(event) => {
        scale.set(
          withSpring(pressedScale, {
            damping: 16,
            stiffness: 320,
            mass: 0.5,
          }),
        );
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.set(
          withSpring(1, {
            damping: 14,
            stiffness: 260,
            mass: 0.55,
          }),
        );
        onPressOut?.(event);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}
