import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { TAB_BAR_HEIGHT } from '@/navigation/config';
import { colors, glass, radii, spacing } from '@/theme';

interface ScreenProps {
  children: ReactNode;
  /** Optional fixed header rendered above the scroll area. */
  header?: ReactNode;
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
  header,
  scroll = true,
  refreshing = false,
  onRefresh,
  contentStyle,
  bottomInset,
  withTabBar = true,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  // Show the spinner only for a pull, not each time data refreshes on its own.
  const [pulled, setPulled] = useState(false);
  const [wasRefreshing, setWasRefreshing] = useState(refreshing);
  if (wasRefreshing !== refreshing) {
    setWasRefreshing(refreshing);
    if (!refreshing) setPulled(false);
  }
  const safeBottom = Math.max(insets.bottom, 0);
  const tabBarInset = withTabBar ? safeBottom + TAB_BAR_HEIGHT + 28 : 24;
  const resolvedBottomInset =
    bottomInset !== undefined ? Math.max(bottomInset, tabBarInset) : tabBarInset;

  const body = (
    <SafeAreaView edges={header ? [] : ['top']} style={styles.safe}>
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.content,
            header ? styles.contentWithHeader : null,
            { paddingBottom: resolvedBottomInset },
            contentStyle,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing && pulled}
                onRefresh={() => {
                  setPulled(true);
                  onRefresh();
                }}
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
    </SafeAreaView>
  );

  // iOS insets the scroll view itself; edge-to-edge Android needs the padding.
  const avoidKeyboard = {
    behavior: 'padding' as const,
    enabled: Platform.OS === 'android',
    style: styles.root,
  };

  if (!header) {
    return <KeyboardAvoidingView {...avoidKeyboard}>{body}</KeyboardAvoidingView>;
  }

  return (
    <KeyboardAvoidingView {...avoidKeyboard}>
      <View style={styles.headerWrap}>
        <LinearGradient
          pointerEvents="none"
          colors={['#0F8943', '#0B6C34', '#083F20']}
          start={{ x: 0.05, y: 0 }}
          end={{ x: 0.95, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View pointerEvents="none" style={styles.headerGlow} />
        <View
          style={[
            styles.headerContent,
            {
              paddingTop: insets.top + spacing.sm,
              paddingBottom: radii.xxl + spacing.sm,
            },
          ]}
        >
          {header}
        </View>
      </View>
      <View style={styles.contentSheetShadow}>
        <View style={styles.contentSheet}>
          <LinearGradient
            pointerEvents="none"
            colors={[...glass.background]}
            locations={[0, 0.55, 1]}
            start={{ x: 0.08, y: 0 }}
            end={{ x: 0.92, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            pointerEvents="none"
            colors={[
              'rgba(4,26,15,0.18)',
              'rgba(4,26,15,0.05)',
              'rgba(4,26,15,0)',
            ]}
            locations={[0, 0.45, 1]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.sheetTopShadow}
          />
          {body}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  flex: { flex: 1 },
  headerWrap: {
    backgroundColor: colors.brandStrong,
    overflow: 'hidden',
  },
  headerGlow: {
    position: 'absolute',
    width: 220,
    height: 180,
    borderRadius: 999,
    right: -70,
    top: -85,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  headerContent: {
    paddingHorizontal: spacing.lg,
  },
  contentSheetShadow: {
    flex: 1,
    marginTop: -radii.xxl,
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    backgroundColor: '#F4FAF7',
    shadowColor: '#03190C',
    shadowOpacity: 0.32,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -10 },
    elevation: 18,
    zIndex: 1,
  },
  contentSheet: {
    flex: 1,
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    backgroundColor: '#F4FAF7',
    overflow: 'hidden',
  },
  sheetTopShadow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 22,
    zIndex: 2,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.lg,
  },
  contentWithHeader: { paddingTop: spacing.md },
});
