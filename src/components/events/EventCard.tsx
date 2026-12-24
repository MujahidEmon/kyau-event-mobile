import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Badge } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { MediaImage } from '@/components/ui/MediaImage';
import { colors, fonts, glass, radii, spacing } from '@/theme';
import { formatCurrency, formatDateTime, statusTone, titleCase } from '@/lib/format';
import type { EventSummary } from '@/types/api';

const LOGO = require('@/assets/images/logo.png');

const COVER_GRADIENTS: (readonly [string, string, string])[] = [
  ['#0D5C31', '#0F8943', '#072B16'],
  ['#D96824', '#F09A55', '#7A2C08'],
  ['#2D6D86', '#3E8FA9', '#102D38'],
  ['#1E5B4A', '#2E8068', '#0A2A21'],
];

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function coverGradient(event: EventSummary): readonly [string, string, string] {
  const seed = (event.title?.charCodeAt(0) ?? 0) + (event.category?.name?.charCodeAt(0) ?? 0);
  return COVER_GRADIENTS[seed % COVER_GRADIENTS.length];
}

export function isRegistrationOpen(event: EventSummary, now: number): boolean {
  if (event.status !== 'PUBLISHED' || now <= 0) return false;
  const open = event.registrationOpenAt ? new Date(event.registrationOpenAt).getTime() <= now : true;
  const close = event.registrationCloseAt ? new Date(event.registrationCloseAt).getTime() >= now : true;
  const capacity = event.capacity ?? null;
  const full = capacity !== null && (event.registeredCount ?? 0) >= capacity;
  if (full) return false;
  return open && close;
}

export function eventDateParts(startAt?: string | null): { day: string; month: string } {
  if (!startAt) return { day: '--', month: '---' };
  const date = new Date(startAt);
  if (Number.isNaN(date.getTime())) return { day: '--', month: '---' };
  return {
    day: String(date.getDate()).padStart(2, '0'),
    month: MONTHS[date.getMonth()] ?? '---',
  };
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
  actionLabel = 'View event',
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
  const dateParts = eventDateParts(event.startAt);
  const hostLabel = event.department?.name ?? 'KYAU Events';
  const hasCover = Boolean(event.coverMediaId);

  return (
    <PressableScale
      pressedScale={0.985}
      onPress={onPress}
      disabled={!onPress}
      style={styles.card}
    >
      <LinearGradient
        colors={coverGradient(event)}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.cover}
      >
        {hasCover ? (
          <>
            <MediaImage mediaId={event.coverMediaId} />
            <LinearGradient
              colors={['rgba(4,12,8,0.08)', 'rgba(4,12,8,0.32)', 'rgba(4,12,8,0.72)']}
              locations={[0, 0.45, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.4, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </>
        ) : (
          <>
            <LinearGradient
              colors={['rgba(255,255,255,0.12)', 'rgba(4,12,8,0.38)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Image source={LOGO} style={styles.watermark} resizeMode="contain" />
          </>
        )}
        <View style={styles.coverTopRow}>
          <View style={styles.categoryPill}>
            <Text style={styles.categoryText} numberOfLines={1}>
              {event.category?.name ?? 'Event'}
            </Text>
          </View>
          <View style={styles.statusPill}>
            <View style={[styles.statusDot, { backgroundColor: open ? '#6FF2A6' : '#E6B3A8' }]} />
            <Text style={styles.statusText}>
              {open
                ? 'Registration open'
                : seatsLeft === 0 && event.status === 'PUBLISHED'
                  ? 'Full'
                  : titleCase(event.status)}
            </Text>
          </View>
        </View>
        <View style={styles.coverBottomRow}>
          <View style={styles.dateTile}>
            <Text style={styles.dateDay}>{dateParts.day}</Text>
            <Text style={styles.dateMonth}>{dateParts.month}</Text>
          </View>
          <View style={styles.hostPill}>
            <Ionicons name="sparkles-outline" size={12} color="rgba(255,255,255,0.92)" />
            <Text style={styles.hostText} numberOfLines={1}>
              {hostLabel}
            </Text>
          </View>
        </View>
      </LinearGradient>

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
          <Ionicons name="time-outline" size={14} color={colors.brandStrong} />
          <Text style={styles.metaText}>{formatDateTime(event.startAt)}</Text>
        </View>
        {event.venue || event.venueRef?.name ? (
          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={14} color={colors.brandStrong} />
            <Text style={styles.metaText} numberOfLines={1}>
              {event.venueRef?.name ?? event.venue}
              {event.venueRef?.location ? ` · ${event.venueRef.location}` : ''}
            </Text>
          </View>
        ) : null}

        <View style={styles.badgeRow}>
          <Badge label={fee} tone={paid ? 'accent' : 'ok'} dot={false} />
          {event.requiresApproval ? (
            <Badge label="Approval required" tone="quiet" dot={false} />
          ) : null}
          {event.certificateConfig?.enabled ? (
            <Badge label="Certificate" tone="brand" dot={false} />
          ) : null}
          {seatsLeft !== null ? (
            <Badge
              label={seatsLeft === 0 ? 'Full' : `${seatsLeft} seats left`}
              tone={seatsLeft === 0 ? 'accent' : 'brand'}
            />
          ) : null}
        </View>

        <View style={styles.footer}>
          <Badge
            label={titleCase(event.status)}
            tone={statusTone(event.status)}
            style={styles.footerBadge}
          />
          {actionLabel ? (
            <PressableScale
              pressedScale={0.94}
              onPress={onAction ?? onPress}
              style={styles.action}
            >
              <LinearGradient
                colors={['#17B978', '#0A9A64', '#087A50']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Text style={styles.actionText}>{actionLabel}</Text>
              <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
            </PressableScale>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: glass.surfaceStrong,
    borderRadius: radii.xxl,
    borderWidth: 1,
    borderColor: glass.border,
    padding: 8,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#083F20',
        shadowOpacity: 0.12,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
      },
      default: {},
    }),
  },
  cover: {
    height: 158,
    borderRadius: radii.xl,
    padding: spacing.md,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  watermark: {
    position: 'absolute',
    right: -14,
    bottom: -26,
    width: 168,
    height: 168,
    opacity: 0.15,
  },
  coverTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  categoryPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(5, 18, 11, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  categoryText: {
    fontFamily: fonts.bold,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.96)',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(12, 32, 20, 0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  statusDot: { width: 5, height: 5, borderRadius: 3 },
  statusText: {
    fontFamily: fonts.medium,
    fontSize: 9.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  coverBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dateTile: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateDay: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  dateMonth: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.78)',
  },
  hostPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '72%',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
  },
  hostText: {
    flexShrink: 1,
    fontSize: 10,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.92)',
  },
  body: { paddingHorizontal: 8, paddingTop: spacing.md, paddingBottom: 6, gap: 7 },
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
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { flex: 1, fontSize: 11.5, color: colors.ink2 },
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
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  actionText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
