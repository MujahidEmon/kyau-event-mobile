import type { ReactNode } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { TAB_BAR_HEIGHT } from '@/navigation/config';
import { colors, spacing } from '@/theme';
import { GlassBackdrop } from './GlassBackdrop';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  bottomInset?: number;
  /** Reserve space for the floating tab bar (present on all app screens). */
  withTabBar?: boolean;
}

export function Screen({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  contentStyle,
  bottomInset,
  withTabBar = true,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const safeBottom = Math.max(insets.bottom, 0);
  const tabBarInset = withTabBar ? safeBottom + TAB_BAR_HEIGHT + 28 : 24;
  const resolvedBottomInset =
    bottomInset !== undefined ? Math.max(bottomInset, tabBarInset) : tabBarInset;

  return (
    <View style={styles.root}>
      <GlassBackdrop />
      <SafeAreaView edges={['top']} style={styles.safe}>
        <Animated.View entering={FadeIn.duration(280)} style={styles.flex}>
          {scroll ? (
            <ScrollView
              style={styles.flex}
              contentContainerStyle={[
                styles.content,
                { paddingBottom: resolvedBottomInset },
                contentStyle,
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                onRefresh ? (
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    tintColor={colors.brand}
                    colors={[colors.brand]}
                  />
                ) : undefined
              }
            >
              {children}
            </ScrollView>
          ) : (
            <View
              style={[
                styles.flex,
                styles.content,
                { paddingBottom: resolvedBottomInset },
                contentStyle,
              ]}
            >
              {children}
            </View>
          )}
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  safe: { flex: 1 },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.lg,
  },
});
