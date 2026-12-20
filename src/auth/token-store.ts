import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const REFRESH_TOKEN_KEY = 'kyau.refreshToken';

let accessToken: string | null = null;
let refreshToken: string | null = null;
let epoch = 0;

function webStorage(): Storage | null {
  try {
    const storage = (globalThis as { localStorage?: Storage }).localStorage;
    return storage ?? null;
  } catch {
    return null;
  }
}

async function readStoredRefreshToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return webStorage()?.getItem(REFRESH_TOKEN_KEY) ?? null;
  }
  try {
    return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

async function writeStoredRefreshToken(token: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    const storage = webStorage();
    if (!storage) return;
    if (token) storage.setItem(REFRESH_TOKEN_KEY, token);
    else storage.removeItem(REFRESH_TOKEN_KEY);
    return;
  }
  try {
    if (token) await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  } catch {
    // Storage failure must not crash auth; the in-memory token still works for
    // this session.
  }
}

export const tokenStore = {
  getAccessToken(): string | null {
    return accessToken;
  },
  getRefreshToken(): string | null {
    return refreshToken;
  },
  getEpoch(): number {
    return epoch;
  },
  hasSession(): boolean {
    return Boolean(accessToken || refreshToken);
  },
  async hydrate(): Promise<string | null> {
    if (!refreshToken) refreshToken = await readStoredRefreshToken();
    return refreshToken;
  },
  async setTokens(tokens: { accessToken: string; refreshToken: string }): Promise<void> {
    epoch += 1;
    accessToken = tokens.accessToken;
    refreshToken = tokens.refreshToken;
    await writeStoredRefreshToken(tokens.refreshToken);
  },
  async applyRotation(
    usedToken: string,
    next: { accessToken: string; refreshToken: string },
    expectedEpoch: number,
  ): Promise<boolean> {
    if (expectedEpoch !== epoch || refreshToken !== usedToken) return false;
    accessToken = next.accessToken;
    refreshToken = next.refreshToken;
    await writeStoredRefreshToken(next.refreshToken);
    return true;
  },
  beginLogout(): string | null {
    const snapshot = refreshToken;
    epoch += 1;
    accessToken = null;
    refreshToken = null;
    void writeStoredRefreshToken(null);
    return snapshot;
  },
  async clear(): Promise<void> {
    epoch += 1;
    accessToken = null;
    refreshToken = null;
    await writeStoredRefreshToken(null);
  },
};
