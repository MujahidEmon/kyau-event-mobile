import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, shadows, spacing } from '@/theme';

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
        tone === 'default' && styles.elevated,
        padded && styles.padded,
        tone === 'surface2' && styles.surface2,
        tone === 'brand' && styles.brandTone,
        tone === 'info' && styles.infoTone,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
  },
  elevated: { ...shadows.card },
  padded: { padding: spacing.lg },
  surface2: {
    backgroundColor: colors.surface2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  brandTone: {
    backgroundColor: colors.brandWashSolid,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.brandBorder,
  },
  infoTone: {
    backgroundColor: colors.infoWashSolid,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.infoBorder,
  },
});
