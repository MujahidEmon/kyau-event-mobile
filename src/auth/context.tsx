import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '@/api/endpoints';
import { refreshSession, setSessionExpiredHandler } from '@/api/client';
import { describeError } from '@/api/errors';
import {
  canForEvent,
  hasPermission,
  isManagementOnlyAccount,
  isParticipantPermission,
} from '@/permissions';
import { unregisterCurrentPushToken } from '@/notifications/push';
import { clearMediaCache } from '@/components/ui/MediaImage';
import { clearOfflineTickets } from '@/lib/offline-tickets';
import { tokenStore } from './token-store';
import type { Me } from '@/types/api';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'unavailable';

interface AuthContextValue {
  status: AuthStatus;
  me: Me | null;
  bootError: string | null;
  signIn: (identifier: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  reconnect: () => Promise<void>;
  refreshMe: () => Promise<Me | null>;
  can: (permission: string) => boolean;
  canAny: (permissions: string[]) => boolean;
  canAll: (permissions: string[]) => boolean;
  canForEvent: (permission: string, eventId?: string | null, departmentId?: string | null) => boolean;
  canAnyForEvent: (
    permissions: string[],
    eventId?: string | null,
    departmentId?: string | null,
  ) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const boot = useCallback(async () => {
    try {
      const stored = await tokenStore.hydrate();
      if (!stored) {
        setMe(null);
        setStatus('anonymous');
        return;
      }
      const token = await refreshSession();
      if (!token) {
        setMe(null);
        setStatus('anonymous');
        return;
      }
      const profile = await authApi.me();
      setBootError(null);
      setMe(profile);
      setStatus('authenticated');
    } catch (error) {
      setBootError(describeError(error, 'Could not connect to the server.'));
      setStatus('unavailable');
    }
  }, []);

  const reconnect = useCallback(async () => {
    setStatus('loading');
    setBootError(null);
    await boot();
  }, [boot]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      void clearOfflineTickets();
      void clearMediaCache();
      setMe(null);
      setStatus('anonymous');
    });
    const timer = setTimeout(() => {
      void boot();
    }, 0);
    return () => {
      clearTimeout(timer);
      setSessionExpiredHandler(null);
    };
  }, [boot]);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      const result = await authApi.login(identifier, password);
      await tokenStore.setTokens({
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });
      const profile = await authApi.me();
      queryClient.clear();
      setMe(profile);
      setStatus('authenticated');
    },
    [queryClient],
  );

  const signOut = useCallback(async () => {
    const refreshToken = tokenStore.getRefreshToken();
    try {
      await unregisterCurrentPushToken();
    } catch {
      // Best effort only.
    }
    try {
      await authApi.logout(refreshToken ?? undefined);
    } catch {
      // Local sign-out must still complete.
    }
    tokenStore.beginLogout();
    await clearOfflineTickets();
    void clearMediaCache();
    queryClient.clear();
    setMe(null);
    setStatus('anonymous');
  }, [queryClient]);

  const refreshMe = useCallback(async () => {
    if (!tokenStore.getAccessToken()) return null;
    const profile = await authApi.me();
    setMe(profile);
    return profile;
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const permissions = me?.permissions ?? [];
    const managementOnly = isManagementOnlyAccount(me);
    const allow = (permission: string) =>
      !(managementOnly && isParticipantPermission(permission));
    const can = (permission: string) =>
      allow(permission) && hasPermission(permissions, permission);
    const canAny = (keys: string[]) => keys.some((key) => can(key));
    const canAll = (keys: string[]) => keys.every((key) => can(key));
    const canEvent = (permission: string, eventId?: string | null, departmentId?: string | null) =>
      allow(permission) ? canForEvent(me, permission, eventId, departmentId) : false;
    return {
      status,
      me,
      bootError,
      signIn,
      signOut,
      reconnect,
      refreshMe,
      can,
      canAny,
      canAll,
      canForEvent: canEvent,
      canAnyForEvent: (keys, eventId, departmentId) =>
        keys.some((key) => canEvent(key, eventId, departmentId)),
    };
  }, [status, me, bootError, signIn, signOut, reconnect, refreshMe]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
