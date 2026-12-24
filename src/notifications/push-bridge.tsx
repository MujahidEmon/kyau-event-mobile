import { useEffect } from 'react';
import { useAuth } from '@/auth/context';
import {
  registerForPushNotifications,
  subscribeToPushTokenRefresh,
} from './push';

/**
 * Registers the device for push notifications once the user is authenticated
 * and keeps the backend token fresh when Expo rotates it.
 */
export function PushBridge() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== 'authenticated') return;
    let active = true;
    let unsubscribe: (() => void) | null = null;
    const timer = setTimeout(() => {
      void registerForPushNotifications().then((token) => {
        if (token && active) unsubscribe = subscribeToPushTokenRefresh();
      });
    }, 400);

    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe?.();
    };
  }, [status]);

  return null;
}
