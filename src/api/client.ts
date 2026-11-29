import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorBody } from './types';

/**
 * Axios instance for the RifCRM API.
 * - The access token is kept in memory only (never localStorage).
 * - The refresh token is an httpOnly cookie the browser sends to /api/v1/auth.
 * - On 401 the client refreshes once (single-flight) and retries the request.
 */
export const api = axios.create({ baseURL: '/api/v1', withCredentials: true });

let accessToken: string | null = null;
let onSessionExpired: (() => void) | null = null;
let refreshInFlight: Promise<string> | null = null;

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};
export const setSessionExpiredHandler = (fn: () => void) => {
  onSessionExpired = fn;
};

/** Exchanges the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshAccessToken(): Promise<string> {
  refreshInFlight ??= axios
    .post<{ accessToken: string }>('/api/v1/auth/refresh', {}, { withCredentials: true })
    .then((res) => {
      setAccessToken(res.data.accessToken);
      return res.data.accessToken;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

api.interceptors.response.use(undefined, async (error: AxiosError<ApiErrorBody>) => {
  const config = error.config as RetriableConfig | undefined;
  const isAuthCall = config?.url?.startsWith('/auth/');
  if (error.response?.status === 401 && config && !config._retried && !isAuthCall && accessToken) {
    config._retried = true;
    try {
      const token = await refreshAccessToken();
      config.headers.Authorization = `Bearer ${token}`;
      return api(config);
    } catch {
      setAccessToken(null);
      onSessionExpired?.();
    }
  }
  return Promise.reject(error);
});

/** Human-readable message from any API/network error. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError<ApiErrorBody>(err)) {
    const body = err.response?.data?.error;
    if (body?.details?.length) return body.details.map((d) => d.message).join('. ');
    if (body?.message) return body.message;
    if (!err.response) return 'Cannot reach the server. Check your connection.';
  }
  return fallback;
}

export const errorCode = (err: unknown): string | undefined =>
  axios.isAxiosError<ApiErrorBody>(err) ? err.response?.data?.error?.code : undefined;

/** Field-level validation errors (`[{ path, message }]`) from an API error, if any. */
export const errorDetails = (err: unknown): { path: string; message: string }[] =>
  axios.isAxiosError<ApiErrorBody>(err) ? (err.response?.data?.error?.details ?? []) : [];
