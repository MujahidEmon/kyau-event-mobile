import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { brandGradient, colors, fonts, glass, radii, shadows, spacing } from '@/theme';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'md' | 'sm';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  right?: ReactNode;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
  right,
}: ButtonProps) {
  const height = size === 'sm' ? 36 : 46;
  const isDisabled = disabled || loading;
  const textColor =
    variant === 'primary'
      ? '#FFFDF7'
      : variant === 'danger'
        ? colors.badInk
        : variant === 'ghost'
          ? colors.brandStrong
          : colors.ink;

  const inner = (
    <>
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : icon ? (
        <Ionicons name={icon} size={size === 'sm' ? 15 : 17} color={textColor} />
      ) : null}
      <Text
        style={[
          styles.label,
          { color: textColor, fontSize: size === 'sm' ? 12 : 13 },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
      {right}
    </>
  );

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      onPress={() => {
        if (!isDisabled && Platform.OS !== 'web') {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        }
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.base,
        { height, borderRadius: size === 'sm' ? radii.sm : radii.md },
        fullWidth && styles.fullWidth,
        variant === 'secondary' && styles.secondary,
        variant === 'danger' && styles.danger,
        variant === 'ghost' && styles.ghost,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {variant === 'primary' ? (
        <LinearGradient
          colors={brandGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: size === 'sm' ? radii.sm : radii.md }]}
        />
      ) : null}
      <View style={styles.row}>{inner}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    overflow: 'hidden',
    ...shadows.brandButton,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  fullWidth: { alignSelf: 'stretch' },
  label: {
    fontFamily: fonts.bold,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  secondary: {
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
    shadowOpacity: 0,
    elevation: 0,
  },
  danger: {
    backgroundColor: 'rgba(175,52,32,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(175,52,32,0.18)',
    shadowOpacity: 0,
    elevation: 0,
  },
  ghost: { backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.92 },
  disabled: { opacity: 0.55 },
});
