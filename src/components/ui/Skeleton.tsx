import { createContext, useContext, useEffect, type ReactNode } from 'react';
import {
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { glass, radii, spacing } from '@/theme';

const BONE = '#E2EEE7';
const BONE_DEEP = '#D7E7DD';
const SHIMMER = [
  'rgba(255,255,255,0)',
  'rgba(255,255,255,0.78)',
  'rgba(255,255,255,0)',
] as const;

const SkeletonContext = createContext<SharedValue<number> | null>(null);

export function SkeletonGroup({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      withRepeat(
        withTiming(1, { duration: 1250, easing: Easing.inOut(Easing.ease) }),
        -1,
        false,
      ),
    );
  }, [progress]);

  return (
    <SkeletonContext.Provider value={progress}>
      <View style={style}>{children}</View>
    </SkeletonContext.Provider>
  );
}

function useShimmerProgress(): SharedValue<number> {
  const shared = useContext(SkeletonContext);
  const local = useSharedValue(0);

  useEffect(() => {
    if (shared) return;
    local.set(
      withRepeat(
        withTiming(1, { duration: 1250, easing: Easing.inOut(Easing.ease) }),
        -1,
        false,
      ),
    );
  }, [local, shared]);

  return shared ?? local;
}

export function SkeletonBlock({
  width = '100%',
  height = 14,
  radius = 8,
  deep = false,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  deep?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const progress = useShimmerProgress();
  const { width: screenWidth } = useWindowDimensions();
  const bandWidth = Math.max(screenWidth * 0.55, 180);

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(progress.get(), [0, 1], [-bandWidth, screenWidth]) },
    ],
  }));

  return (
    <View
      style={[
        styles.bone,
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: deep ? BONE_DEEP : BONE,
        },
        style,
      ]}
    >
      <Animated.View style={[styles.shimmerBand, { width: bandWidth }, shimmerStyle]}>
        <LinearGradient
          colors={SHIMMER}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

export function SkeletonText({
  lines = 3,
  widths,
  lineHeight = 12,
  gap = 8,
  style,
}: {
  lines?: number;
  widths?: (number | `${number}%`)[];
  lineHeight?: number;
  gap?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap }, style]}>
      {Array.from({ length: lines }).map((_, index) => (
        <SkeletonBlock
          key={index}
          height={lineHeight}
          radius={6}
          width={widths?.[index] ?? (index === lines - 1 ? '64%' : '100%')}
        />
      ))}
    </View>
  );
}

export function SkeletonRow({
  avatar = true,
  lines = 2,
  style,
}: {
  avatar?: boolean;
  lines?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.row, style]}>
      {avatar ? <SkeletonBlock width={42} height={42} radius={14} /> : null}
      <View style={styles.rowBody}>
        <SkeletonText lines={lines} widths={lines > 1 ? ['76%', '48%'] : ['68%']} />
      </View>
      <SkeletonBlock width={38} height={22} radius={11} />
    </View>
  );
}

export function SkeletonList({
  rows = 4,
  avatar = true,
  lines = 2,
}: {
  rows?: number;
  avatar?: boolean;
  lines?: number;
}) {
  return (
    <SkeletonGroup style={styles.list}>
      {Array.from({ length: rows }).map((_, index) => (
        <View key={index} style={styles.card}>
          <SkeletonRow avatar={avatar} lines={lines} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

export function SkeletonStatGrid({ count = 4 }: { count?: number }) {
  return (
    <SkeletonGroup style={styles.statGrid}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={styles.statCard}>
          <SkeletonBlock width={30} height={30} radius={11} />
          <SkeletonBlock height={20} width={Math.max(64, 96 - index * 8)} radius={7} />
          <SkeletonBlock height={9} width="68%" radius={5} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

export function SkeletonEventCards({ count = 3 }: { count?: number }) {
  return (
    <SkeletonGroup style={styles.eventList}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={styles.eventCard}>
          <SkeletonBlock height={158} radius={radii.xl} deep />
          <View style={styles.eventBody}>
            <SkeletonBlock height={17} width="78%" radius={6} />
            <SkeletonText lines={2} widths={['100%', '58%']} lineHeight={10} gap={6} />
            <SkeletonBlock height={10} width="64%" radius={5} />
            <SkeletonBlock height={10} width="46%" radius={5} />
            <View style={styles.pillRow}>
              <SkeletonBlock width={64} height={22} radius={11} />
              <SkeletonBlock width={90} height={22} radius={11} />
            </View>
            <View style={styles.eventFooter}>
              <SkeletonBlock width={72} height={26} radius={13} />
              <SkeletonBlock width={104} height={36} radius={12} />
            </View>
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

export function SkeletonChips({ count = 4 }: { count?: number }) {
  return (
    <SkeletonGroup style={styles.chipRow}>
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonBlock
          key={index}
          width={index === 0 ? 54 : 70 + index * 6}
          height={36}
          radius={18}
        />
      ))}
    </SkeletonGroup>
  );
}

export function SkeletonHeroCard({ height = 220 }: { height?: number }) {
  return (
    <SkeletonGroup>
      <SkeletonBlock height={height} radius={radii.xxl} deep />
    </SkeletonGroup>
  );
}

export function SkeletonDetail({ withHeader = true }: { withHeader?: boolean }) {
  return (
    <SkeletonGroup style={styles.stack}>
      {withHeader ? (
        <View style={styles.topRow}>
          <SkeletonBlock width={40} height={40} radius={13} />
          <View style={styles.topText}>
            <SkeletonBlock height={18} width="56%" radius={7} />
            <SkeletonBlock height={10} width="40%" radius={5} />
          </View>
        </View>
      ) : null}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <SkeletonBlock width={52} height={52} radius={17} />
          <View style={styles.topText}>
            <SkeletonBlock height={16} width="70%" radius={6} />
            <SkeletonBlock height={10} width="46%" radius={5} />
          </View>
        </View>
        <SkeletonText lines={3} widths={['100%', '92%', '58%']} />
        <View style={styles.pillRow}>
          <SkeletonBlock width={92} height={28} radius={14} />
          <SkeletonBlock width={76} height={28} radius={14} />
        </View>
      </View>
      <View style={styles.card}>
        <SkeletonBlock height={13} width="42%" radius={6} />
        <SkeletonText lines={4} widths={['100%', '84%', '100%', '52%']} style={{ marginTop: 14 }} />
      </View>
      <View style={styles.card}>
        <SkeletonBlock height={13} width="36%" radius={6} />
        <SkeletonRow style={{ marginTop: 14 }} />
        <SkeletonRow style={{ marginTop: 12 }} />
      </View>
    </SkeletonGroup>
  );
}

export function SkeletonForm({ withHeader = true }: { withHeader?: boolean }) {
  return (
    <SkeletonGroup style={styles.stack}>
      {withHeader ? (
        <View style={styles.topRow}>
          <SkeletonBlock width={40} height={40} radius={13} />
          <View style={styles.topText}>
            <SkeletonBlock height={18} width="46%" radius={7} />
            <SkeletonBlock height={10} width="60%" radius={5} />
          </View>
        </View>
      ) : null}
      {[0, 1, 2].map((index) => (
        <View key={index} style={styles.card}>
          <SkeletonBlock height={11} width={index === 1 ? '34%' : '42%'} radius={5} />
          <SkeletonBlock
            height={index === 2 ? 84 : 44}
            radius={13}
            style={{ marginTop: 10 }}
          />
        </View>
      ))}
      <SkeletonBlock height={46} radius={16} />
    </SkeletonGroup>
  );
}

export function SkeletonTickets() {
  return (
    <SkeletonGroup style={styles.stack}>
      <View style={styles.ticketCard}>
        <View style={styles.row}>
          <SkeletonBlock width={42} height={42} radius={14} />
          <View style={styles.rowBody}>
            <SkeletonBlock height={14} width="64%" radius={6} />
            <SkeletonBlock height={10} width="44%" radius={5} />
          </View>
          <SkeletonBlock width={36} height={22} radius={11} />
        </View>
      </View>
      <View style={styles.qrCard}>
        <View style={styles.row}>
          <View style={styles.rowBody}>
            <SkeletonBlock height={12} width="50%" radius={6} />
            <SkeletonBlock height={10} width="70%" radius={5} />
          </View>
          <SkeletonBlock width={58} height={22} radius={11} />
        </View>
        <SkeletonBlock width={172} height={172} radius={20} style={{ alignSelf: 'center' }} deep />
        <SkeletonBlock height={10} width="64%" radius={5} style={{ alignSelf: 'center' }} />
      </View>
    </SkeletonGroup>
  );
}

export function SkeletonQrPanel() {
  return (
    <SkeletonGroup style={styles.qrOnly}>
      <SkeletonBlock width={190} height={190} radius={22} deep />
      <SkeletonBlock height={11} width="56%" radius={6} style={{ alignSelf: 'center' }} />
      <SkeletonBlock height={36} width="66%" radius={14} style={{ alignSelf: 'center' }} />
    </SkeletonGroup>
  );
}

export function SkeletonDashboard() {
  return (
    <SkeletonGroup style={styles.stack}>
      <View style={styles.topRow}>
        <View style={styles.topText}>
          <SkeletonBlock height={9} width={82} radius={4} />
          <SkeletonBlock height={22} width="44%" radius={7} />
          <SkeletonBlock height={10} width="64%" radius={5} />
        </View>
        <SkeletonBlock width={42} height={42} radius={21} />
        <SkeletonBlock width={42} height={42} radius={21} />
      </View>
      <SkeletonBlock height={196} radius={radii.xxl} deep />
      <View style={styles.headingBlock}>
        <SkeletonBlock height={9} width={72} radius={4} />
        <SkeletonBlock height={18} width="40%" radius={6} />
      </View>
      <SkeletonStatGrid count={4} />
      <View style={styles.headingBlock}>
        <SkeletonBlock height={9} width={78} radius={4} />
        <SkeletonBlock height={18} width="36%" radius={6} />
      </View>
      <SkeletonStatGrid count={4} />
      <View style={styles.headingBlock}>
        <SkeletonBlock height={9} width={70} radius={4} />
        <SkeletonBlock height={18} width="34%" radius={6} />
      </View>
      <SkeletonList rows={2} />
    </SkeletonGroup>
  );
}

export function SkeletonManageGrid() {
  return (
    <SkeletonGroup style={styles.manageGrid}>
      {Array.from({ length: 6 }).map((_, index) => (
        <View key={index} style={styles.manageCard}>
          <View style={styles.manageTop}>
            <SkeletonBlock width={40} height={40} radius={13} />
            <SkeletonBlock width={18} height={18} radius={9} />
          </View>
          <SkeletonBlock height={13} width="72%" radius={6} style={{ marginTop: 12 }} />
          <SkeletonText lines={2} widths={['100%', '64%']} lineHeight={9} gap={6} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  bone: { overflow: 'hidden' },
  shimmerBand: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  stack: { gap: spacing.lg },
  list: { gap: spacing.sm },
  card: {
    backgroundColor: glass.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: glass.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBody: { flex: 1, minWidth: 0, gap: 7 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, minWidth: 0, gap: 7 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  statCard: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: glass.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: glass.border,
  },
  eventList: { gap: spacing.lg },
  eventCard: {
    backgroundColor: glass.surface,
    borderRadius: radii.xxl,
    padding: 8,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: glass.border,
  },
  eventBody: { gap: 8, paddingHorizontal: 6, paddingBottom: 6 },
  eventFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  pillRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 2 },
  chipRow: { flexDirection: 'row', gap: spacing.sm },
  headingBlock: { gap: 6 },
  heroCard: {
    backgroundColor: glass.surface,
    borderRadius: radii.lg,
    padding: spacing.xl,
    gap: spacing.lg,
    borderWidth: 1,
    borderColor: glass.border,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ticketCard: {
    backgroundColor: glass.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: glass.border,
  },
  qrCard: {
    backgroundColor: glass.surface,
    borderRadius: radii.lg,
    padding: spacing.xl,
    gap: spacing.lg,
    borderWidth: 1,
    borderColor: glass.border,
  },
  qrOnly: { gap: spacing.lg, alignItems: 'stretch' },
  manageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  manageCard: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: glass.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: glass.border,
  },
  manageTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
