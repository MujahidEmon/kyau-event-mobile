import { isAxiosError } from 'axios';
import type { ApiErrorItem } from '@/types/api';

export class ApiError extends Error {
  status: number;
  code?: string;
  errors?: ApiErrorItem[];
  isNetwork: boolean;

  constructor({
    message,
    status = 0,
    code,
    errors,
    isNetwork = false,
  }: {
    message: string;
    status?: number;
    code?: string;
    errors?: ApiErrorItem[];
    isNetwork?: boolean;
  }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.isNetwork = isNetwork;
  }
}

const DEFAULT_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Incorrect email/student ID or password.',
  refresh_token_reused: 'Your session was signed out for security. Please sign in again.',
  duplicate_registration: 'You already have a registration for this event.',
  capacity_exceeded: 'This event is full.',
  ticket_already_used: 'This ticket was already used for check-in.',
  feature_unavailable: 'This feature is not available yet.',
  admin_registration_not_allowed:
    'Admin and Super Admin accounts are management-only and cannot register for events.',
  organizer_registration_not_allowed:
    'Organizers cannot register for events they manage.',
  faculty_registration_disabled: 'Faculty registration is not enabled for this event.',
};

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (isAxiosError(error)) {
    if (!error.response) {
      return new ApiError({
        message: 'Cannot reach the KYAU Events server. Check your connection and try again.',
        isNetwork: true,
        code: error.code,
      });
    }
    const data = error.response.data as
      | { message?: string; code?: string; errors?: ApiErrorItem[] }
      | undefined;
    const code = data?.code;
    const message =
      data?.message ||
      (code ? DEFAULT_MESSAGES[code] : undefined) ||
      `Request failed (${error.response.status})`;
    return new ApiError({
      message,
      status: error.response.status,
      code,
      errors: data?.errors,
    });
  }

  if (error instanceof Error) {
    return new ApiError({ message: error.message || 'Something went wrong.' });
  }
  return new ApiError({ message: 'Something went wrong.' });
}

export function describeError(error: unknown, fallback = 'Something went wrong.'): string {
  const apiError = toApiError(error);
  return apiError.message || fallback;
}

export function fieldErrors(error: unknown): Record<string, string> {
  const apiError = toApiError(error);
  const out: Record<string, string> = {};
  for (const item of apiError.errors ?? []) {
    if (item.field) out[item.field] = item.message;
  }
  return out;
}
