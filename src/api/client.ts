import axios, {
  create as createAxios,
  isAxiosError,
  type AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { API_BASE_URL, API_FALLBACK_URL } from '@/config/env';
import { tokenStore } from '@/auth/token-store';
import { toApiError } from './errors';
import type { ApiEnvelope, MediaAsset, PaginationMeta } from '@/types/api';

let activeBaseUrl = API_BASE_URL;
let baseUrlPromise: Promise<string> | null = null;
let refreshPromise: Promise<string | null> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler;
}

function setHeader(config: InternalAxiosRequestConfig, name: string, value: string) {
  const headers = config.headers as unknown as { set?: (key: string, val: string) => void } & Record<
    string,
    unknown
  >;
  if (headers && typeof headers.set === 'function') {
    headers.set(name, value);
  } else {
    config.headers = { ...(config.headers ?? {}), [name]: value } as typeof config.headers;
  }
}

async function probeKyauApi(baseUrl: string): Promise<boolean> {
  try {
    const response = await axios.get(`${baseUrl}/health`, { timeout: 2500 });
    return response.status === 200 && response.data?.message === 'Service is healthy';
  } catch {
    return false;
  }
}

async function pickBaseUrl(): Promise<string> {
  if (!API_FALLBACK_URL) return API_BASE_URL;
  const candidates = [API_BASE_URL, API_FALLBACK_URL];
  for (const candidate of candidates) {
    if (await probeKyauApi(candidate)) return candidate;
  }
  return API_BASE_URL;
}

function ensureBaseUrl(): Promise<string> {
  if (!baseUrlPromise) {
    baseUrlPromise = pickBaseUrl().then((url) => {
      activeBaseUrl = url;
      return url;
    });
  }
  return baseUrlPromise;
}

async function refreshWithToken(token: string) {
  const response = await axios.post<
    ApiEnvelope<{ accessToken: string; refreshToken: string }>
  >(
    `${activeBaseUrl}/auth/refresh`,
    { refreshToken: token },
    { timeout: 15000, headers: { 'Content-Type': 'application/json' } },
  );
  return response.data.data;
}

async function doRefresh(): Promise<string | null> {
  const stored = tokenStore.getRefreshToken() ?? (await tokenStore.hydrate());
  if (!stored) return null;

  let token = stored;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const epoch = tokenStore.getEpoch();
    try {
      const next = await refreshWithToken(token);
      const applied = await tokenStore.applyRotation(token, next, epoch);
      return applied ? next.accessToken : tokenStore.getAccessToken();
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      if (status === 409 && attempt === 0) {
        const latest = tokenStore.getRefreshToken();
        if (latest && latest !== token) {
          token = latest;
          continue;
        }
      }
      if (status === 401 || status === 409) {
        await tokenStore.clear();
        sessionExpiredHandler?.();
        return null;
      }
      throw toApiError(error);
    }
  }
  return null;
}

/** Single-flight refresh used by both the Axios interceptor and auth boot. */
export function refreshSession(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      await ensureBaseUrl();
      return doRefresh();
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export const api = createAxios({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
});

api.interceptors.request.use(async (config) => {
  if (!config.__fallbackTried) {
    config.baseURL = await ensureBaseUrl();
  }
  const token = tokenStore.getAccessToken();
  if (token && !config.skipAuthRefresh) {
    setHeader(config, 'Authorization', `Bearer ${token}`);
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as
      | (InternalAxiosRequestConfig & { __retried?: boolean; __fallbackTried?: boolean; skipAuthRefresh?: boolean })
      | undefined;

    // Primary host unreachable → retry once against the configured fallback.
    if (config && !error.response && !config.__fallbackTried && API_FALLBACK_URL) {
      const current = config.baseURL || activeBaseUrl;
      const next = current === API_BASE_URL ? API_FALLBACK_URL : API_BASE_URL;
      config.__fallbackTried = true;
      config.baseURL = next;
      activeBaseUrl = next;
      return api.request(config);
    }

    if (
      config &&
      error.response?.status === 401 &&
      !config.skipAuthRefresh &&
      !config.__retried &&
      tokenStore.getAccessToken()
    ) {
      config.__retried = true;
      try {
        const token = await refreshSession();
        if (token) {
          setHeader(config, 'Authorization', `Bearer ${token}`);
          return api.request(config);
        }
      } catch {
        // Fall through and reject the original request.
      }
    }

    return Promise.reject(toApiError(error));
  },
);

export function unwrap<T>(response: AxiosResponse<ApiEnvelope<T>>): T {
  return response.data.data;
}

export function unwrapList<T>(
  response: AxiosResponse<ApiEnvelope<T[]>>,
): { data: T[]; meta: PaginationMeta } {
  const data = response.data.data ?? [];
  const meta = response.data.meta ?? {
    page: 1,
    limit: data.length || 20,
    total: data.length,
    totalPages: 1,
  };
  return { data, meta };
}

export async function uploadMedia(
  file: { uri: string; name: string; type: string },
  purpose:
    | 'EVENT_COVER'
    | 'PAYMENT_PROOF'
    | 'REGISTRATION_DOCUMENT'
    | 'SPEAKER_PHOTO'
    | 'PROFILE_PHOTO'
    | 'OTHER',
): Promise<MediaAsset> {
  const form = new FormData();
  form.append('purpose', purpose);
  form.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.type,
  } as unknown as Blob);
  const response = await api.post<ApiEnvelope<MediaAsset>>('/media/uploads', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return response.data.data;
}

/** Where the native image loader reads a private file, and the key it is cached under. */
export function mediaSource(mediaId: string) {
  const token = tokenStore.getAccessToken();
  return {
    uri: `${activeBaseUrl}/media/${mediaId}/content`,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cacheKey: `kyau-media-${mediaId}`,
  };
}

/**
 * After a failed image load: check the file through the API client, which renews
 * an expired session. Returns a fresh source, or null when it cannot be read.
 */
export async function renewMediaSource(mediaId: string) {
  try {
    await api.head(`/media/${mediaId}/content`);
    return mediaSource(mediaId);
  } catch {
    return null;
  }
}
