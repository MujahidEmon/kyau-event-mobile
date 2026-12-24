import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, useAuth } from '@/auth/context';
import { AnimatedSplash } from '@/components/ui/AnimatedSplash';
import { ConfirmProvider } from '@/components/ui/ConfirmDialog';
import { ToastProvider } from '@/components/ui/Toast';
import { useNotificationDeepLinks } from '@/notifications/push';
import { createAppQueryClient, useAppStateFocusSync } from '@/query-client';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  useAppStateFocusSync();
  useNotificationDeepLinks();
  const pathname = usePathname();
  const lightStatusBar = pathname === '/' || pathname === '/index';

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
          animation: 'slide_from_right',
          animationDuration: 240,
          freezeOnBlur: true,
        }}
      />
      <StatusBar style={lightStatusBar ? 'light' : 'dark'} />
    </>
  );
}

function AppShell() {
  const { status } = useAuth();
  const [splashVisible, setSplashVisible] = useState(true);
  const finishSplash = useCallback(() => setSplashVisible(false), []);

  return (
    <>
      <RootNavigator />
      {splashVisible ? (
        <AnimatedSplash ready={status !== 'loading'} onFinish={finishSplash} />
      ) : null}
    </>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(() => createAppQueryClient());

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <ToastProvider>
              <ConfirmProvider>
                <AppShell />
              </ConfirmProvider>
            </ToastProvider>
          </AuthProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
});
