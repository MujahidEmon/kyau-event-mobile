import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { OfflineTickets } from '@/components/student/OfflineTickets';
import { PushBridge } from '@/notifications/push-bridge';
import { AppChrome } from '@/components/navigation/AppChrome';
import { colors, spacing } from '@/theme';

export default function AppLayout() {
  const { status, bootError, reconnect, signOut } = useAuth();

  if (status === 'loading') {
    return (
      <View style={styles.center}>
        <LoadingState label="Restoring your session…" />
      </View>
    );
  }

  if (status === 'anonymous') {
    return <Redirect href="/login" />;
  }

  if (status === 'unavailable') {
    return (
      <SafeAreaView style={styles.unavailableRoot}>
        <ScrollView contentContainerStyle={styles.unavailableContent}>
          <ErrorState
            title="Cannot reach the server"
            message={bootError ?? 'Check your connection and try again.'}
            onRetry={() => void reconnect()}
          />
          <OfflineTickets />
          <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <>
      <PushBridge />
      <AppChrome>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: 'transparent' },
            animation: 'slide_from_right',
            animationDuration: 240,
            freezeOnBlur: true,
          }}
        />
      </AppChrome>
    </>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  unavailableRoot: { flex: 1, backgroundColor: colors.canvas },
  unavailableContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
});
