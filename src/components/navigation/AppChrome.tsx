import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  BackHandler,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Slot, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useAuth } from '@/auth/context';
import { colors, fonts, glass, spacing } from '@/theme';
import {
  getPrimaryTabs,
  TAB_BAR_HEIGHT,
  type PrimaryTab,
} from '@/navigation/config';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import { GlassBackdrop } from '@/components/ui/GlassBackdrop';
import { PressableScale } from '@/components/ui/PressableScale';
import { NotificationPanel } from '@/components/notifications/NotificationPanel';
import { QuickMenu } from './QuickMenu';

const LOGO = require('@/assets/images/logo.png');

const TAB_ACTIVE = '#0AA06B';

function isTabActive(pathname: string, tab: PrimaryTab, tabs: PrimaryTab[]): boolean {
  if (tab.route === '/') return pathname === '/' || pathname === '/index';
  if (tab.route === '/events') {
    return (
      pathname === '/events' ||
      pathname.startsWith('/events/') ||
      pathname.startsWith('/event/')
    );
  }
  if (tab.route === '/manage/events') {
    return (
      pathname === '/manage/events' ||
      pathname.startsWith('/manage/events/') ||
      pathname.startsWith('/manage/event/')
    );
  }
  if (tab.route === '/manage') {
    const claimedByDedicatedTab = tabs.some((other) => {
      if (other.key === 'manage') return false;
      if (other.route === '/manage/events') {
        return (
          pathname === '/manage/events' ||
          pathname.startsWith('/manage/events/') ||
          pathname.startsWith('/manage/event/')
        );
      }
      return false;
    });
    if (claimedByDedicatedTab) return false;
    return (
      pathname === '/manage' ||
      pathname.startsWith('/manage/') ||
      pathname === '/committees' ||
      pathname.startsWith('/committees/') ||
      pathname.startsWith('/committee/')
    );
  }
  return pathname === tab.route || pathname.startsWith(`${tab.route}/`);
}

function CenterLogoButton({
  open,
  onPress,
  compact = false,
}: {
  open: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  const openAnim = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    openAnim.set(
      withSpring(open ? 1 : 0, {
        damping: 15,
        stiffness: 230,
        mass: 0.6,
      }),
    );
  }, [open, openAnim]);

  const logoStyle = useAnimatedStyle(() => {
    const value = openAnim.get();
    return {
      opacity: interpolate(value, [0, 0.5, 1], [1, 0.12, 0], Extrapolation.CLAMP),
      transform: [
        {
          rotate: `${interpolate(value, [0, 1], [0, -90], Extrapolation.CLAMP)}deg`,
        },
        {
          scale: interpolate(value, [0, 1], [1, 0.42], Extrapolation.CLAMP),
        },
      ],
    };
  });

  const closeStyle = useAnimatedStyle(() => {
    const value = openAnim.get();
    return {
      opacity: interpolate(value, [0, 0.45, 1], [0, 0.18, 1], Extrapolation.CLAMP),
      transform: [
        {
          rotate: `${interpolate(value, [0, 1], [90, 0], Extrapolation.CLAMP)}deg`,
        },
        {
          scale: interpolate(value, [0, 1], [0.42, 1], Extrapolation.CLAMP),
        },
      ],
    };
  });

  return (
    <PressableScale
      pressedScale={0.9}
      onPress={onPress}
      style={[styles.centerButton, compact && styles.centerButtonRail]}
      accessibilityRole="button"
      accessibilityLabel={open ? 'Close quick actions' : 'Open quick actions'}
      accessibilityState={{ expanded: open }}
    >
      <LinearGradient
        colors={['#17B978', '#0A9A64', '#087A50']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.centerGradient}
      >
        <Animated.View style={[styles.centerIconLayer, logoStyle]} pointerEvents="none">
          <View style={styles.centerLogoWrap}>
            <Image source={LOGO} style={styles.centerLogo} resizeMode="contain" />
          </View>
        </Animated.View>
        <Animated.View style={[styles.centerIconLayer, closeStyle]} pointerEvents="none">
          <Ionicons name="close" size={27} color="#FFFFFF" />
        </Animated.View>
      </LinearGradient>
    </PressableScale>
  );
}

function TabButton({
  tab,
  active,
  onPress,
}: {
  tab: PrimaryTab;
  active: boolean;
  onPress: () => void;
}) {
  const activeAnim = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    activeAnim.set(
      withSpring(active ? 1 : 0, {
        damping: 16,
        stiffness: 220,
        mass: 0.6,
      }),
    );
  }, [active, activeAnim]);

  const iconStyle = useAnimatedStyle(() => {
    const value = activeAnim.get();
    return {
      transform: [
        { scale: interpolate(value, [0, 1], [0.96, 1.06], Extrapolation.CLAMP) },
        { translateY: interpolate(value, [0, 1], [0, -1], Extrapolation.CLAMP) },
      ],
    };
  });

  const indicatorStyle = useAnimatedStyle(() => {
    const value = activeAnim.get();
    return {
      opacity: value,
      transform: [
        { scaleX: interpolate(value, [0, 1], [0.25, 1], Extrapolation.CLAMP) },
      ],
    };
  });

  return (
    <PressableScale
      pressedScale={0.92}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: active }}
      style={styles.tab}
    >
      <Animated.View style={iconStyle}>
        <Ionicons
          name={active ? tab.activeIcon : tab.icon}
          size={22}
          color={active ? TAB_ACTIVE : colors.ink3}
        />
      </Animated.View>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
      <Animated.View style={[styles.tabIndicator, indicatorStyle]} />
    </PressableScale>
  );
}

export function AppChrome({ children }: { children?: ReactNode }) {
  const { me } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { useRail } = useFoldableLayout();
  const isExpanded = useRail;
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
  const [quickPath, setQuickPath] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const quickOpen = quickPath === pathname;

  const tabs = useMemo(() => getPrimaryTabs(me), [me]);

  const closeQuick = useCallback(() => setQuickPath(null), []);

  const toggleQuick = () => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    setQuickPath((current) => (current === pathname ? null : pathname));
  };

  const handleTab = (tab: PrimaryTab) => {
    setQuickPath(null);
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    // Returns to the open tab, closing any page above it, instead of rebuilding it.
    if (!isTabActive(pathname, tab, tabs)) router.dismissTo(tab.route as never);
  };

  useEffect(() => {
    if (!quickOpen || Platform.OS === 'web') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setQuickPath(null);
      return true;
    });
    return () => subscription.remove();
  }, [quickOpen]);

  const firstTwo = tabs.slice(0, 2);
  const lastTwo = tabs.slice(2);
  const safeBottom = Math.max(insets.bottom, 0);
  const navBottom = Math.max(safeBottom, 8) + 6;
  const bottomOffset = isExpanded ? safeBottom + 88 : navBottom + TAB_BAR_HEIGHT;
  const showBack =
    pathname !== '/' && pathname !== '/index' && pathname !== '/profile';
  const focusMode =
    pathname === '/manage/events/new' || /^\/manage\/event\/[^/]+\/edit$/.test(pathname);
  const handleBack = () => {
    setQuickPath(null);
    if (router.canGoBack()) router.back();
    else router.dismissTo('/' as never);
  };

  return (
    <View style={styles.root}>
      {isExpanded ? (
        <View style={styles.expandedRow}>
          <View style={[styles.rail, { paddingTop: Math.max(insets.top, 16) }]}>
            <View style={styles.railLogo}>
              <Image source={LOGO} style={styles.railLogoImage} resizeMode="contain" />
            </View>
            <View style={styles.railNav}>
              {tabs.map((tab) => {
                const active = isTabActive(pathname, tab, tabs);
                return (
                  <PressableScale
                    key={tab.key}
                    pressedScale={0.9}
                    onPress={() => handleTab(tab)}
                    accessibilityRole="button"
                    accessibilityLabel={tab.label}
                    accessibilityState={{ selected: active }}
                    style={[styles.railItem, active && styles.railItemActive]}
                  >
                    <Ionicons
                      name={active ? tab.activeIcon : tab.icon}
                      size={22}
                      color={active ? TAB_ACTIVE : colors.ink3}
                    />
                  </PressableScale>
                );
              })}
            </View>
            <View style={styles.railBottom}>
              <CenterLogoButton open={quickOpen} onPress={toggleQuick} compact />
              <PressableScale
                pressedScale={0.9}
                onPress={() => setNotificationsOpen(true)}
                style={styles.railItem}
                accessibilityRole="button"
                accessibilityLabel="Alerts"
              >
                <Ionicons name="notifications-outline" size={21} color={colors.ink3} />
              </PressableScale>
            </View>
          </View>
          <BlurTargetView ref={blurTargetRef} style={styles.expandedContent}>
            <GlassBackdrop />
            {children ?? <Slot />}
          </BlurTargetView>
        </View>
      ) : (
        <>
          <BlurTargetView ref={blurTargetRef} style={styles.compactContent}>
            <GlassBackdrop />
            {children ?? <Slot />}
          </BlurTargetView>
          {!focusMode ? (
          <View pointerEvents="box-none" style={[styles.navWrap, { bottom: navBottom }]}>
            <View style={styles.tabbar}>
              {Platform.OS === 'ios' ? (
                <BlurView
                  blurTarget={blurTargetRef}
                  intensity={46}
                  tint="light"
                  pointerEvents="none"
                  style={[StyleSheet.absoluteFill, styles.tabbarBlur]}
                />
              ) : null}
              <View pointerEvents="none" style={styles.tabbarTint} />
              <View style={styles.tabRow}>
                {firstTwo.map((tab) => (
                  <TabButton
                    key={tab.key}
                    tab={tab}
                    active={isTabActive(pathname, tab, tabs)}
                    onPress={() => handleTab(tab)}
                  />
                ))}
                <CenterLogoButton open={quickOpen} onPress={toggleQuick} />
                {lastTwo.map((tab) => (
                  <TabButton
                    key={tab.key}
                    tab={tab}
                    active={isTabActive(pathname, tab, tabs)}
                    onPress={() => handleTab(tab)}
                  />
                ))}
              </View>
            </View>
          </View>
          ) : null}
        </>
      )}

      {showBack ? (
        <PressableScale
          pressedScale={0.9}
          onPress={handleBack}
          style={[
            styles.fixedBack,
            {
              top: Math.max(insets.top, 0) + 8,
              left: isExpanded ? 78 + spacing.lg : spacing.lg,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={21} color={colors.ink} />
        </PressableScale>
      ) : null}

      <QuickMenu
        open={quickOpen}
        onClose={closeQuick}
        blurTargetRef={blurTargetRef}
        bottomOffset={bottomOffset}
      />

      <NotificationPanel visible={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  compactContent: { flex: 1 },
  expandedRow: { flex: 1, flexDirection: 'row' },
  expandedContent: { flex: 1, minWidth: 0 },
  rail: {
    width: 78,
    paddingHorizontal: 10,
    paddingBottom: 18,
    backgroundColor: glass.surface,
    alignItems: 'center',
    gap: 16,
    zIndex: 40,
    borderRightWidth: 1,
    borderRightColor: glass.border,
  },
  railLogo: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railLogoImage: { width: 32, height: 32 },
  railNav: { alignItems: 'center', gap: 8 },
  railItem: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railItemActive: { backgroundColor: colors.brandWash },
  railBottom: { marginTop: 'auto', alignItems: 'center', gap: 12 },

  fixedBack: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
    zIndex: 25,
    ...Platform.select({
      ios: {
        shadowColor: '#083F20',
        shadowOpacity: 0.12,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
      },
      default: {},
    }),
  },
  navWrap: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    paddingTop: 24,
    zIndex: 40,
  },
  tabbar: {
    height: TAB_BAR_HEIGHT,
    borderRadius: 26,
    backgroundColor: glass.surfaceStrong,
    borderWidth: 1,
    borderColor: glass.border,
    ...Platform.select({
      ios: {
        shadowColor: '#083F20',
        shadowOpacity: 0.16,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
      },
      default: {},
    }),
  },
  tabbarBlur: { borderRadius: 25 },
  tabbarTint: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.46)',
  },
  tabRow: {
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    position: 'relative',
  },
  tabLabel: {
    fontFamily: fonts.medium,
    fontSize: 9.5,
    fontWeight: '600',
    color: colors.ink3,
  },
  tabLabelActive: { color: TAB_ACTIVE, fontWeight: '800' },
  tabIndicator: {
    position: 'absolute',
    bottom: 0,
    width: 16,
    height: 3,
    borderRadius: 2,
    backgroundColor: TAB_ACTIVE,
  },

  centerButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    marginTop: -30,
    overflow: 'hidden',
    backgroundColor: '#0A9A64',
    shadowColor: '#0A9A64',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  centerButtonRail: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 3,
    marginTop: 0,
  },
  centerGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerIconLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLogoWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  centerLogo: { width: 32, height: 32 },
});
