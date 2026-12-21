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
import { BlurTargetView } from 'expo-blur';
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
import { colors, fonts, shadows } from '@/theme';
import {
  getPrimaryTabs,
  TAB_BAR_HEIGHT,
  type PrimaryTab,
} from '@/navigation/config';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import { PressableScale } from '@/components/ui/PressableScale';
import { QuickMenu } from './QuickMenu';

const LOGO = require('@/assets/images/logo.png');

const TAB_ACTIVE = '#0AA06B';

function isTabActive(pathname: string, tab: PrimaryTab): boolean {
  if (tab.route === '/') return pathname === '/' || pathname === '/index';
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
    <Animated.View style={[styles.centerButton, compact && styles.centerButtonRail]}>
      <PressableScale
        pressedScale={0.9}
        onPress={onPress}
        style={[styles.centerPress, compact && styles.centerPressRail]}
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
            <View style={[styles.centerLogoWrap, compact && styles.centerLogoWrapRail]}>
              <Image source={LOGO} style={styles.centerLogo} resizeMode="contain" />
            </View>
          </Animated.View>
          <Animated.View style={[styles.centerIconLayer, closeStyle]} pointerEvents="none">
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Animated.View>
        </LinearGradient>
      </PressableScale>
    </Animated.View>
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
  const [quickMounted, setQuickMounted] = useState(false);
  const quickOpen = quickPath === pathname && quickMounted;

  const tabs = useMemo(() => getPrimaryTabs(me), [me]);

  const closeQuick = useCallback(() => setQuickPath(null), []);
  const handleMenuClosed = useCallback(() => setQuickMounted(false), []);

  const navigate = (route: string) => {
    setQuickPath(null);
    router.replace(route as never);
  };

  const toggleQuick = () => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    if (quickOpen) {
      setQuickPath(null);
    } else {
      setQuickMounted(true);
      setQuickPath(pathname);
    }
  };

  const handleTab = (tab: PrimaryTab) => {
    setQuickPath(null);
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    if (!isTabActive(pathname, tab)) router.replace(tab.route as never);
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
  const navBottom = Math.max(insets.bottom, 10);
  const bottomOffset = isExpanded ? navBottom + 96 : navBottom + TAB_BAR_HEIGHT;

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
                const active = isTabActive(pathname, tab);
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
                onPress={() => navigate('/alerts')}
                style={styles.railItem}
                accessibilityRole="button"
                accessibilityLabel="Alerts"
              >
                <Ionicons name="notifications-outline" size={21} color={colors.ink3} />
              </PressableScale>
            </View>
          </View>
          <BlurTargetView ref={blurTargetRef} style={styles.expandedContent}>
            {children ?? <Slot />}
          </BlurTargetView>
        </View>
      ) : (
        <>
          <BlurTargetView ref={blurTargetRef} style={styles.compactContent}>
            {children ?? <Slot />}
          </BlurTargetView>
          <View
            pointerEvents="box-none"
            style={[styles.navWrap, { bottom: navBottom }]}
          >
            <View style={styles.tabbar}>
              <View style={styles.tabRow}>
                {firstTwo.map((tab) => (
                  <TabButton
                    key={tab.key}
                    tab={tab}
                    active={isTabActive(pathname, tab)}
                    onPress={() => handleTab(tab)}
                  />
                ))}
                <View style={styles.centerSlot} />
                {lastTwo.map((tab) => (
                  <TabButton
                    key={tab.key}
                    tab={tab}
                    active={isTabActive(pathname, tab)}
                    onPress={() => handleTab(tab)}
                  />
                ))}
              </View>
            </View>
            <View style={styles.centerButtonLifted}>
              <CenterLogoButton open={quickOpen} onPress={toggleQuick} />
            </View>
          </View>
        </>
      )}

      {quickMounted ? (
        <QuickMenu
          open={quickOpen}
          onClose={closeQuick}
          onClosed={handleMenuClosed}
          blurTargetRef={blurTargetRef}
          bottomOffset={bottomOffset}
        />
      ) : null}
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
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    gap: 16,
    zIndex: 40,
    elevation: 10,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.line,
  },
  railLogo: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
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

  navWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    paddingTop: 36,
    zIndex: 40,
    elevation: 12,
  },
  tabbar: {
    height: TAB_BAR_HEIGHT,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: colors.ink,
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  tabRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
  },
  centerSlot: { width: 68 },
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

  centerButtonLifted: {
    position: 'absolute',
    left: '50%',
    bottom: 40,
    marginLeft: -30,
    zIndex: 50,
    elevation: 20,
  },
  centerButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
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
  },
  centerPress: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'stretch',
    justifyContent: 'center',
    backgroundColor: '#0A9A64',
  },
  centerPressRail: {
    borderRadius: 27,
    borderWidth: 3,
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
  centerLogoWrapRail: {
    width: 34,
    height: 34,
    borderRadius: 17,
    padding: 3,
  },
  centerLogo: { width: 32, height: 32 },
});
