'use client';

import { useSwrHelper, useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher, postFetcher, patchFetcher, uploadFileFetcher } from '@/libs/api/api.util.fetcher';
import { useLocale } from 'next-intl';
import { useCallback } from 'react';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import { RoleType } from './auth.constants.roles';

export interface OtpRequest {
  phoneNumber: string;
  /**
   * The locale the edge already negotiated for this visit. The OTP is the one
   * message the backend writes itself, and it has no request to read a language
   * from later — so it is reported here, on the only call that precedes it.
   * Not sent as a global header: that would make every public response vary by
   * language (`docs/engine/localization.md`).
   */
  locale?: string;
}

export interface OtpVerify {
  phoneNumber: string;
  otp: string;
  deviceId?: string;
}

export interface EmailOtpRequest {
  email: string;
  /** Same contract as {@link OtpRequest.locale}, for the same reason. */
  locale?: string;
}

export interface EmailOtpVerify {
  email: string;
  otp: string;
  deviceId?: string;
}

export interface RefreshTokenRequest {
  refresh_token: string;
  deviceId?: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  isNewUser?: boolean;
  user: {
    id: number;
    name?: string;
    firstName?: string;
    lastName?: string;
    /** Absent on an account created by email sign-in. */
    phone?: string;
    email?: string;
    profilePicture?: string;
    roles: RoleType[];
    createdAt: string;
  };
}

/**
 * The Google round trip, which is navigation rather than fetch: the panel asks
 * for a URL, hands the browser to Google, and the API returns it here with a
 * single-use code. Plain functions rather than SWR hooks — neither call is a
 * cache entry, and both happen at most once per visit.
 */
export interface GoogleAuthorizeResponse {
  url: string;
}

export interface GoogleAuthorizeParams {
  /** Same contract as {@link OtpRequest.locale}: it decides which language the
   * callback returns the visitor to, and the callback has no request of its own
   * to negotiate from. */
  locale?: string;
  /** Where they were heading before being asked to sign in. */
  redirect?: string;
}

export async function requestGoogleAuthorizeUrl(
  params: GoogleAuthorizeParams,
): Promise<GoogleAuthorizeResponse> {
  const query = new URLSearchParams();
  if (params.locale) query.set('locale', params.locale);
  if (params.redirect) query.set('redirect', params.redirect);
  const suffix = query.toString();

  return fetcher<GoogleAuthorizeResponse>(
    `/auth/google/authorize${suffix ? `?${suffix}` : ''}`,
  );
}

/** Exchange the callback's single-use code for the session it minted. */
export async function exchangeGoogleSession(code: string): Promise<AuthResponse> {
  return postFetcher<{ code: string }, AuthResponse>('/auth/google/session', {
    arg: { code },
  });
}

export interface UpdateProfileRequest {
  firstName?: string;
  lastName?: string;
}

export interface UpdatePhoneRequest {
  phoneNumber: string;
  otp: string;
}

export interface OtpSendResponse {
  message: string;
}

export class AuthError extends Error {
  constructor(message: string, public code: number) {
    super(message);
    this.name = 'AuthError';
  }
}

export function useRequestOtpMutation() {
  const locale = useLocale();
  const { submit, data, error, isLoading, reset } = useSwrMutationHelper<
    OtpSendResponse, 
    Error, 
    OtpRequest
  >(useSWRMutation('/auth/otp/send', postFetcher<OtpRequest,OtpSendResponse>));

  // Attached here rather than at each screen: every caller of this hook sends
  // an SMS, and none of them should have to remember what language it is in.
  const requestOtp = useCallback(
    (arg: { phoneNumber: string }) => submit({ ...arg, locale }),
    [submit, locale],
  );

  return {
    requestOtp,
    data,
    error,
    isLoading,
    reset
  };
}

export function useRequestEmailOtpMutation() {
  const locale = useLocale();
  const { submit, data, error, isLoading, reset } = useSwrMutationHelper<
    OtpSendResponse,
    Error,
    EmailOtpRequest
  >(useSWRMutation('/auth/email/otp/send', postFetcher<EmailOtpRequest, OtpSendResponse>));

  // Attached here for the same reason as the phone hook: the code is written by
  // the backend, which has no request of its own to read a language from.
  const requestEmailOtp = useCallback(
    (arg: { email: string }) => submit({ ...arg, locale }),
    [submit, locale],
  );

  return {
    requestEmailOtp,
    data,
    error,
    isLoading,
    reset
  };
}

export function useVerifyEmailOtpMutation() {
  const { submit, data, error, isLoading, reset } = useSwrMutationHelper<
    AuthResponse,
    Error,
    { email: string, otp: string, deviceId?: string }
  >(useSWRMutation('/auth/email/otp/verify', postFetcher<EmailOtpVerify, AuthResponse>));

  return {
    verifyEmailOtp: submit,
    data,
    error,
    isLoading,
    reset
  };
}

export function useVerifyOtpMutation() {
  const { submit, data, error, isLoading, reset } = useSwrMutationHelper<
    AuthResponse, 
    Error, 
    { phoneNumber: string, otp: string, deviceId?: string }
  >(useSWRMutation('/auth/otp/verify', postFetcher<OtpVerify, AuthResponse>));
  
  return {
    verifyOtp: submit,
    data,
    error,
    isLoading,
    reset
  };
}

export function useRefreshTokenMutation() {
  const { submit, data, error, isLoading, reset } = useSwrMutationHelper<
    AuthResponse, 
    Error, 
    { refresh_token: string; deviceId?: string }
  >(useSWRMutation('/auth/refresh', postFetcher<RefreshTokenRequest, AuthResponse>));
  
  return {
    refreshToken: submit,
    data,
    error,
    isLoading,
    reset
  };
}

export function useProfile() {
  const { data, error, isLoading, reset, mutate } = useSwrHelper(
    useSWR<AuthResponse['user'], Error>(
      '/auth/profile',
      fetcher,
      {
        shouldRetryOnError: false,
        revalidateOnFocus: false,
        revalidateOnReconnect: true,
      }
    )
  );
  
  return {
    data,
    error,
    isLoading,
    mutate,
    reset
  };
}

export function useUpdateProfileMutation() {
  const { submit, data, error, isLoading, reset } = useSwrMutationHelper<
    AuthResponse['user'],
    Error,
    UpdateProfileRequest
  >(useSWRMutation('/users/profile', patchFetcher<UpdateProfileRequest, AuthResponse['user']>));

  return {
    updateProfile: submit,
    data,
    error,
    isLoading,
    reset
  };
}

export function useUpdatePhoneMutation() {
  const { submit, data, error, isLoading, reset } = useSwrMutationHelper<
    AuthResponse['user'],
    Error,
    UpdatePhoneRequest
  >(useSWRMutation('/auth/profile/phone', patchFetcher<UpdatePhoneRequest, AuthResponse['user']>));

  return {
    updatePhone: submit,
    data,
    error,
    isLoading,
    reset
  };
}

export async function uploadProfilePicture(file: File): Promise<{ profilePicture: string }> {
  return uploadFileFetcher<{ profilePicture: string }>('/users/profile/picture', file);
}
