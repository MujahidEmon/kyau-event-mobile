import { Platform } from 'react-native';

const trimTrailingSlash = (value: string) => value.trim().replace(/\/+$/, '');

const defaultDevUrl =
  Platform.OS === 'android' ? 'http://10.0.2.2:4002/api/v1' : 'http://localhost:4002/api/v1';

const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
const configuredFallback = process.env.EXPO_PUBLIC_API_URL_FALLBACK?.trim();

export const API_URL_CONFIGURED = Boolean(configuredUrl);

export const API_BASE_URL = trimTrailingSlash(configuredUrl || defaultDevUrl);

export const API_FALLBACK_URL =
  configuredFallback && trimTrailingSlash(configuredFallback) !== API_BASE_URL
    ? trimTrailingSlash(configuredFallback)
    : null;

export const EAS_PROJECT_ID =
  process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() || undefined;

if (!API_URL_CONFIGURED && __DEV__) {
  console.warn(
    '[KYAU] EXPO_PUBLIC_API_URL is not set. Using development default:',
    API_BASE_URL,
  );
}
