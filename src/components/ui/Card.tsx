import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { glass, radii, spacing } from '@/theme';

interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  tone?: 'default' | 'surface2' | 'brand' | 'info';
}

export function Card({ children, style, padded = true, tone = 'default' }: CardProps) {
  return (
    <View
      style={[
        styles.card,
        padded && styles.padded,
        tone === 'surface2' && styles.surface2,
        tone === 'brand' && styles.brandTone,
        tone === 'info' && styles.infoTone,
        style,
      ]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.10)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: glass.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: glass.border,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#083F20',
        shadowOpacity: 0.1,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 10 },
      },
      default: {},
    }),
  },
  padded: { padding: spacing.lg },
  surface2: {
    backgroundColor: glass.surfaceSoft,
    borderColor: glass.borderMuted,
  },
  brandTone: {
    backgroundColor: glass.brandTint,
    borderColor: glass.brandBorder,
  },
  infoTone: {
    backgroundColor: glass.infoTint,
    borderColor: glass.infoBorder,
  },
});
