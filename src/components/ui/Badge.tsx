import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { fonts, radii, statusTones } from '@/theme';

export type BadgeTone = keyof typeof statusTones;

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, tone = 'quiet', dot = true, style }: BadgeProps) {
  const palette = statusTones[tone] ?? statusTones.quiet;
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }, style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: palette.ink }]} /> : null}
      <Text style={[styles.text, { color: palette.ink }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.65)',
  },
  dot: { width: 5, height: 5, borderRadius: 3 },
  text: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    fontWeight: '700',
  },
});
