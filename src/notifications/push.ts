import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import Constants from 'expo-constants';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { notificationsApi } from '@/api/endpoints';
import { EAS_PROJECT_ID } from '@/config/env';

export const PUSH_CHANNEL_ID = 'default';

let currentPushToken: string | null = null;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

function resolveEasProjectId(): string | null {
  return (
    EAS_PROJECT_ID ??
    (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) ??
    Constants.easConfig?.projectId ??
    null
  );
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(PUSH_CHANNEL_ID, {
    name: 'KYAU Events',
    description: 'Registration, payment, ticket and event updates',
    importance: AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#0F8943',
    sound: 'default',
  });
}

export function getCurrentPushToken(): string | null {
  return currentPushToken;
}

/**
 * Request permission, obtain an Expo push token and register it with the
 * backend. Returns null when unavailable (web, denied, missing EAS project).
 */
export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS === 'web') return null;

  try {
    await ensureAndroidNotificationChannel();

    const existing = await Notifications.getPermissionsAsync();
    let granted =
      existing.granted ||
      existing.ios?.status === IosAuthorizationStatus.PROVISIONAL;

    if (!granted && existing.canAskAgain) {
      const requested = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
      });
      granted =
        requested.granted ||
        requested.ios?.status === IosAuthorizationStatus.PROVISIONAL;
    }
    if (!granted) return null;

    if (!Device.isDevice) return null;

    const projectId = resolveEasProjectId();
    if (!projectId) {
      if (__DEV__) {
        console.warn(
          '[KYAU] Push notifications need an EAS project id. Set EXPO_PUBLIC_EAS_PROJECT_ID or run `eas init`.',
        );
      }
      return null;
    }

    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await notificationsApi.registerPushToken({
      token,
      platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
      deviceId: Device.modelName ?? undefined,
      appVersion: Constants.expoConfig?.version,
    });
    currentPushToken = token;
    return token;
  } catch (error) {
    if (__DEV__) console.warn('[KYAU] Push registration failed:', error);
    return null;
  }
}

export async function unregisterCurrentPushToken(): Promise<void> {
  const token = currentPushToken;
  if (!token) return;
  currentPushToken = null;
  try {
    await notificationsApi.unregisterPushToken(token);
  } catch {
    // Best effort on sign-out.
  }
}

export function subscribeToPushTokenRefresh(onRegistered?: (token: string) => void): () => void {
  if (Platform.OS === 'web') return () => {};
  const subscription = Notifications.addPushTokenListener(() => {
    void registerForPushNotifications().then((token) => {
      if (token) onRegistered?.(token);
    });
  });
  return () => subscription.remove();
}

function routeFromNotificationData(data: Record<string, unknown> | undefined): string | null {
  if (!data) return null;
  if (typeof data.url === 'string' && data.url.startsWith('/')) return data.url;
  if (typeof data.registrationId === 'string') return `/registration/${data.registrationId}`;
  if (typeof data.eventId === 'string') return `/event/${data.eventId}`;
  return '/alerts';
}

/**
 * Handle notification taps (including cold start) and foreground receipts.
 * Invalidates notification queries so badges/lists refresh immediately.
 */
export function useNotificationDeepLinks(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let lastResponseId: string | null = null;

    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (lastResponseId === id) return;
      lastResponseId = id;
      const data = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      const route = routeFromNotificationData(data);
      if (route) router.push(route as never);
      Notifications.clearLastNotificationResponse();
    };

    handleResponse(Notifications.getLastNotificationResponse());
    const received = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });
    const responseSub = Notifications.addNotificationResponseReceivedListener(handleResponse);

    return () => {
      received.remove();
      responseSub.remove();
    };
  }, [queryClient]);
}
