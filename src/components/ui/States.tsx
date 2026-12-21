import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing } from '@/theme';
import { Button } from './Button';

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.brand} />
      <Text style={styles.sub}>{label}</Text>
    </View>
  );
}

export function AccessDeniedState({
  title = 'Not available to you',
  message = 'Your account does not have access to this screen.',
  onBack,
  backLabel = 'Go back',
}: {
  title?: string;
  message?: string;
  onBack?: () => void;
  backLabel?: string;
}) {
  return (
    <View style={styles.center}>
      <View style={[styles.iconWrap, { backgroundColor: colors.warnWash }]}>
        <Ionicons name="shield-checkmark-outline" size={26} color={colors.warnInk} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.sub}>{message}</Text>
      {onBack ? (
        <Button label={backLabel} onPress={onBack} variant="secondary" size="sm" icon="arrow-back" />
      ) : null}
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
  title = 'Something went wrong',
}: {
  message?: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <View style={styles.center}>
      <View style={[styles.iconWrap, { backgroundColor: colors.badWash }]}>
        <Ionicons name="alert-circle-outline" size={26} color={colors.badInk} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.sub}>{message}</Text> : null}
      {onRetry ? <Button label="Try again" onPress={onRetry} variant="secondary" size="sm" icon="refresh" /> : null}
    </View>
  );
}

export function EmptyState({
  icon = 'sparkles-outline',
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.center}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={24} color={colors.brandStrong} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.sub}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} variant="secondary" size="sm" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandWash,
    marginBottom: spacing.xs,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
  },
  sub: {
    fontSize: 12.5,
    lineHeight: 19,
    color: colors.ink3,
    textAlign: 'center',
    maxWidth: 300,
  },
});
