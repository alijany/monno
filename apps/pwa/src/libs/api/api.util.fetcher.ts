import { getSelectedAgencyId } from '@/components/agency/agency.utils.selection';
import { getToken, refreshTokens } from '@/components/auth/auth.utils.tokens';
import { API_URL } from '../../../constants';
import { ApiError } from './api.types.error';

// Matches `common.unknownError` in fa.json/en.json. `fetcher` is a plain
// function called from SWR hooks, not a component, so it has no
// `useTranslations` access — the `<html lang>` the locale layout sets is the
// only locale signal available here.
const UNKNOWN_ERROR_MESSAGE: Record<'fa' | 'en', string> = {
  fa: 'خطای ناشناخته',
  en: 'Something went wrong',
};

function unknownErrorMessage(): string {
  const lang = typeof document !== 'undefined' ? document.documentElement.lang : 'fa';
  return UNKNOWN_ERROR_MESSAGE[lang === 'en' ? 'en' : 'fa'];
}

export async function fetcher<T>(url: string, init?: RequestInit): Promise<T> {
  const baseUrl = API_URL;
  
  // Internal function to make the actual request
  const makeRequest = async (token: string | null): Promise<Response> => {
    const requestInit = { ...init };
    const headers: Record<string, string> = { ...(requestInit.headers as Record<string, string> ?? {}) };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // Sent on every call, not only the agency-scoped ones: routes without
    // `AgencyContextGuard` ignore it, and a per-URL allowlist here would be a
    // second copy of the backend's route map, going stale on its own schedule.
    const agencyId = getSelectedAgencyId();
    if (agencyId) {
      headers['X-Agency-Id'] = agencyId.toString();
    }

    requestInit.headers = headers;

    return fetch(`${baseUrl}${url}`, requestInit);
  };

  // First attempt with current token
  const token = getToken();
  let response = await makeRequest(token);

  // If we get 401 and we have a token, try to refresh
  if (response.status === 401 && token) {
    const newToken = await refreshTokens();
    
    if (newToken) {
      // Retry with new token
      response = await makeRequest(newToken);
    }
  }

  if (!response.ok) {
    // Read the body once. A second `response.json()` here always threw on the
    // consumed stream, so `info` only ever held the status text and every
    // structured detail the API sends — validation issues, error codes — was
    // discarded before any caller could see it.
    const payload = await response.json().catch(() => null);
    const error = new ApiError(payload?.message || unknownErrorMessage());
    error.status = response.status;
    error.info = payload ?? { message: response.statusText };
    throw error;
  }

  return response.json().catch(() => null);
}

export async function postFetcher<T, R>(url: string, {arg}: {arg:T}): Promise<R> {
  return fetcher<R>(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(arg),
  });
}

export async function patchFetcher<T, R>(url: string, {arg}: {arg:T}): Promise<R> {
  return fetcher<R>(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(arg),
  });
}

export async function deleteFetcher<R>(url: string): Promise<R> {
  return fetcher<R>(url, {
    method: 'DELETE',
  });
}

export async function putFetcher<T, R>(url: string, {arg}: {arg:T}): Promise<R> {
  return fetcher<R>(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(arg),
  });
}

export async function formDataFetcher<R>(url: string, { arg }: { arg: FormData }): Promise<R> {
  return fetcher<R>(url, {
    method: 'POST',
    body: arg,
  });
}

export async function uploadFileFetcher<R>(url: string, file: File): Promise<R> {
  const formData = new FormData();
  formData.append('file', file);

  return fetcher<R>(url, {
    method: 'POST',
    body: formData,
  });
}
