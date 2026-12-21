import { useMemo, useState, type ReactNode } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Slot, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/context';
import { colors, fonts, shadows } from '@/theme';
import { getPrimaryTabs, type PrimaryTab } from '@/navigation/config';
import { useFoldableLayout } from '@/foldable/use-foldable-layout';
import { QuickMenu } from './QuickMenu';

const LOGO = require('@/assets/images/logo.png');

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
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={open ? 'Close quick actions' : 'Open quick actions'}
      style={({ pressed }) => [
        styles.centerButton,
        compact && styles.centerButtonRail,
        pressed && styles.centerButtonPressed,
      ]}
    >
      <LinearGradient
        colors={['#17B978', '#0A9A64', '#087A50']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.centerGradient}
      >
        {open ? (
          <Ionicons name="close" size={27} color="#FFFFFF" />
        ) : (
          <View style={styles.centerLogoWrap}>
            <Image source={LOGO} style={styles.centerLogo} resizeMode="contain" />
          </View>
        )}
      </LinearGradient>
    </Pressable>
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
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tab.label}
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.65 }]}
    >
      <Ionicons
        name={active ? tab.activeIcon : tab.icon}
        size={22}
        color={active ? '#0AA06B' : colors.ink3}
      />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
      {active ? <View style={styles.tabIndicator} /> : null}
    </Pressable>
  );
}

export function AppChrome({ children }: { children?: ReactNode }) {
  const { me } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { useRail } = useFoldableLayout();
  const isExpanded = useRail;
  const [quickPath, setQuickPath] = useState<string | null>(null);
  const quickOpen = quickPath === pathname;

  const tabs = useMemo(() => getPrimaryTabs(me), [me]);

  const closeQuick = () => setQuickPath(null);

  const navigate = (route: string) => {
    setQuickPath(null);
    router.replace(route as never);
  };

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
    if (!isTabActive(pathname, tab)) router.replace(tab.route as never);
  };

  const firstTwo = tabs.slice(0, 2);
  const lastTwo = tabs.slice(2);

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
                  <Pressable
                    key={tab.key}
                    onPress={() => handleTab(tab)}
                    accessibilityRole="button"
                    accessibilityLabel={tab.label}
                    style={[styles.railItem, active && styles.railItemActive]}
                  >
                    <Ionicons
                      name={active ? tab.activeIcon : tab.icon}
                      size={22}
                      color={active ? '#0AA06B' : colors.ink3}
                    />
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.railBottom}>
              <CenterLogoButton open={quickOpen} onPress={toggleQuick} compact />
              <Pressable
                onPress={() => navigate('/alerts')}
                style={styles.railItem}
                accessibilityRole="button"
                accessibilityLabel="Alerts"
              >
                <Ionicons name="notifications-outline" size={21} color={colors.ink3} />
              </Pressable>
            </View>
          </View>
          <View style={styles.expandedContent}>{children ?? <Slot />}</View>
        </View>
      ) : (
        <>
          <View style={styles.compactContent}>{children ?? <Slot />}</View>
          <View
            pointerEvents="box-none"
            style={[styles.navWrap, { bottom: Math.max(insets.bottom, 10) }]}
          >
            <View style={styles.tabbar}>
              {firstTwo.map((tab) => (
                <TabButton
                  key={tab.key}
                  tab={tab}
                  active={isTabActive(pathname, tab)}
                  onPress={() => handleTab(tab)}
                />
              ))}
              <CenterLogoButton open={quickOpen} onPress={toggleQuick} />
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
        </>
      )}

      {quickOpen ? <QuickMenu onClose={closeQuick} /> : null}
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

  compactContentWithChrome: { flex: 1 },
  navWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 40,
    elevation: 12,
  },
  tabbar: {
    height: 66,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.96)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
    shadowColor: colors.ink,
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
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
  tabLabelActive: { color: '#0AA06B', fontWeight: '800' },
  tabIndicator: {
    position: 'absolute',
    bottom: 0,
    width: 16,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#0AA06B',
  },

  centerButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    marginTop: -30,
    overflow: 'hidden',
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
  centerButtonPressed: { transform: [{ scale: 0.93 }] },
  centerGradient: {
    flex: 1,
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
