import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Badge } from '@/components/ui/Badge';
import { colors, fonts, radii, shadows, spacing } from '@/theme';
import { formatCurrency, formatDateTime, statusTone, titleCase } from '@/lib/format';
import type { EventSummary } from '@/types/api';

const LOGO = require('@/assets/images/logo.png');

const COVER_GRADIENTS: (readonly [string, string])[] = [
  ['#0D5C31', '#072B16'],
  ['#D96824', '#7A2C08'],
  ['#2D6D86', '#102D38'],
];

function coverGradient(event: EventSummary): readonly [string, string] {
  const seed = (event.title?.charCodeAt(0) ?? 0) + (event.category?.name?.charCodeAt(0) ?? 0);
  return COVER_GRADIENTS[seed % COVER_GRADIENTS.length];
}

function isRegistrationOpen(event: EventSummary, now: number): boolean {
  if (event.status !== 'PUBLISHED' || now <= 0) return false;
  const open = event.registrationOpenAt ? new Date(event.registrationOpenAt).getTime() <= now : true;
  const close = event.registrationCloseAt ? new Date(event.registrationCloseAt).getTime() >= now : true;
  return open && close;
}

interface EventCardProps {
  event: EventSummary;
  now?: number;
  onPress?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}

export function EventCard({
  event,
  now = 0,
  onPress,
  actionLabel = 'View',
  onAction,
}: EventCardProps) {
  const open = isRegistrationOpen(event, now);
  const paid = Boolean(event.paymentConfig?.isPaid);
  const fee = paid
    ? formatCurrency(event.paymentConfig?.feeAmount, event.paymentConfig?.currency ?? 'BDT')
    : 'Free';
  const capacity = event.capacity ?? null;
  const registered = event.registeredCount ?? 0;
  const seatsLeft = capacity !== null ? Math.max(capacity - registered, 0) : null;

  const cover = (
    <LinearGradient
      colors={coverGradient(event)}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.cover}
    >
      <Image source={LOGO} style={styles.watermark} resizeMode="contain" />
      <View style={styles.coverTopRow}>
        <View style={styles.categoryPill}>
          <Text style={styles.categoryText} numberOfLines={1}>
            {event.category?.name ?? 'Event'}
          </Text>
        </View>
        <View style={styles.statusPill}>
          <View style={[styles.statusDot, { backgroundColor: open ? '#6FF2A6' : '#E6B3A8' }]} />
          <Text style={styles.statusText}>
            {open ? 'Registration open' : titleCase(event.status)}
          </Text>
        </View>
      </View>
    </LinearGradient>
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.card, pressed && onPress ? styles.cardPressed : null]}
    >
      {cover}
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>
          {event.title}
        </Text>
        {event.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {event.description}
          </Text>
        ) : null}

        <View style={styles.metaRow}>
          <Ionicons name="calendar-outline" size={14} color={colors.ink3} />
          <Text style={styles.metaText}>{formatDateTime(event.startAt)}</Text>
        </View>
        {event.venue || event.venueRef?.name ? (
          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={14} color={colors.ink3} />
            <Text style={styles.metaText} numberOfLines={1}>
              {event.venueRef?.name ?? event.venue}
              {event.department?.code ? ` · ${event.department.code}` : ''}
            </Text>
          </View>
        ) : null}

        <View style={styles.badgeRow}>
          <Badge label={fee} tone={paid ? 'accent' : 'ok'} dot={false} />
          {event.requiresApproval ? <Badge label="Approval required" tone="quiet" dot={false} /> : null}
          {seatsLeft !== null ? (
            <Badge label={`${seatsLeft} seats left`} tone="brand" />
          ) : null}
        </View>

        <View style={styles.footer}>
          <Badge
            label={titleCase(event.status)}
            tone={statusTone(event.status)}
            style={styles.footerBadge}
          />
          {actionLabel ? (
            <Pressable
              onPress={onAction ?? onPress}
              style={({ pressed }) => [styles.action, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.actionText}>{actionLabel}</Text>
              <Ionicons name="arrow-forward" size={14} color="#FFFDF7" />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: 9,
    ...shadows.card,
  },
  cardPressed: { transform: [{ scale: 0.985 }], opacity: 0.96 },
  cover: {
    height: 148,
    borderRadius: radii.lg,
    padding: spacing.md,
    overflow: 'hidden',
    justifyContent: 'flex-start',
  },
  watermark: {
    position: 'absolute',
    right: -10,
    bottom: -22,
    width: 150,
    height: 150,
    opacity: 0.16,
  },
  coverTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  categoryPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(4, 12, 8, 0.3)',
  },
  categoryText: {
    fontFamily: fonts.bold,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.94)',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(20, 40, 30, 0.44)',
  },
  statusDot: { width: 5, height: 5, borderRadius: 3 },
  statusText: {
    fontFamily: fonts.medium,
    fontSize: 9.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  body: { paddingHorizontal: 7, paddingTop: spacing.md, paddingBottom: 4, gap: 6 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.ink,
  },
  description: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.ink3,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { flex: 1, fontSize: 11.5, color: colors.ink3 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  footerBadge: { alignSelf: 'center' },
  action: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.sm,
    backgroundColor: colors.brandInk,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFDF7',
  },
});
