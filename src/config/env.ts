import { Platform } from 'react-native';
import Constants from 'expo-constants';

const trimTrailingSlash = (value: string) => value.trim().replace(/\/+$/, '');

const DEV_API_PORT = process.env.EXPO_PUBLIC_API_PORT?.trim() || '4000';
const DEV_API_FALLBACK_PORT = process.env.EXPO_PUBLIC_API_FALLBACK_PORT?.trim() || '4002';

function readExpoHostUri(): string | null {
  const constants = Constants as unknown as {
    expoConfig?: { hostUri?: string };
    expoGoConfig?: { debuggerHost?: string };
    manifest2?: { extra?: { expoClient?: { hostUri?: string } } };
    manifest?: { debuggerHost?: string; hostUri?: string };
  };
  const candidates = [
    constants.expoConfig?.hostUri,
    constants.expoGoConfig?.debuggerHost,
    constants.manifest2?.extra?.expoClient?.hostUri,
    constants.manifest?.debuggerHost,
    constants.manifest?.hostUri,
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

function extractHost(hostUri: string): string | null {
  const withoutProtocol = hostUri.replace(/^[a-z]+:\/\//i, '');
  const authority = withoutProtocol.split('/')[0] ?? '';
  if (!authority) return null;
  if (authority.startsWith('[')) {
    const end = authority.indexOf(']');
    return end > 0 ? authority.slice(0, end + 1) : null;
  }
  return authority.split(':')[0] || null;
}

function resolveDevHost(): string {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      return window.location.hostname;
    }
    return 'localhost';
  }

  const hostUri = readExpoHostUri();
  const host = hostUri ? extractHost(hostUri) : null;
  if (
    host &&
    host !== 'localhost' &&
    host !== '127.0.0.1' &&
    !host.endsWith('.exp.direct') &&
    !host.endsWith('.expo.dev')
  ) {
    return host;
  }

  if (Platform.OS === 'android') return '10.0.2.2';
  return 'localhost';
}

const defaultDevUrl =
  Platform.OS === 'android'
    ? `http://10.0.2.2:${DEV_API_PORT}/api/v1`
    : `http://localhost:${DEV_API_PORT}/api/v1`;

const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
const configuredFallback = process.env.EXPO_PUBLIC_API_URL_FALLBACK?.trim();

const devHost = __DEV__ ? resolveDevHost() : null;
const devUrl = devHost ? `http://${devHost}:${DEV_API_PORT}/api/v1` : null;
const devFallbackUrl = devHost
  ? `http://${devHost}:${DEV_API_FALLBACK_PORT}/api/v1`
  : null;

// The address in the env always wins. Without one, development uses the backend
// on the computer that runs Expo.
export const API_URL_CONFIGURED = Boolean(configuredUrl || devUrl);

export const API_BASE_URL = trimTrailingSlash(configuredUrl || devUrl || defaultDevUrl);

// Never fall back from a configured server to a local one: that is another database.
const fallbackCandidate = configuredUrl ? configuredFallback : devFallbackUrl;
export const API_FALLBACK_URL =
  fallbackCandidate && trimTrailingSlash(fallbackCandidate) !== API_BASE_URL
    ? trimTrailingSlash(fallbackCandidate)
    : null;

export const EAS_PROJECT_ID =
  process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() || undefined;

if (!API_URL_CONFIGURED && __DEV__) {
  console.warn(
    '[KYAU] EXPO_PUBLIC_API_URL is not set. Using development default:',
    API_BASE_URL,
  );
}
