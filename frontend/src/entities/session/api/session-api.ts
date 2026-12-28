import { useQuery, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, apiRequest, isApiError } from "@/shared/api";
import { markActivity } from "../model/activity";
import {
  sessionUserSchema,
  authUserResponseSchema,
  inviteInfoSchema,
  loginResponseSchema,
  type AuthUserResponse,
  type InviteInfo,
  type InvitePayload,
  type LoginPayload,
  type RegistrationPayload,
  type SessionUser,
} from "../model/schema";

export const sessionKeys = {
  all: ["session"] as const,
  current: () => [...sessionKeys.all, "current"] as const,
};

export async function fetchCurrentSession(): Promise<AuthUserResponse | null> {
  try {
    return await apiRequest("/auth/me", { schema: authUserResponseSchema });
  } catch (error) {
    if (isApiError(error) && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export type LoginResult =
  { kind: "entered"; session: AuthUserResponse } | { kind: "code"; token: string };

export async function loginRequest(payload: LoginPayload): Promise<LoginResult> {
  const { user, second_step, ...rest } = await apiRequest("/auth/login", {
    method: "POST",
    body: payload,
    schema: loginResponseSchema,
  });
  if (user) {
    return { kind: "entered", session: { ...rest, user } };
  }
  if (!second_step) {
    throw new ApiError({ status: 200, code: "response.invalid", message: "No user in the answer" });
  }
  return { kind: "code", token: second_step.token };
}

export function loginWithCodeRequest(token: string, code: string): Promise<AuthUserResponse> {
  return apiRequest("/auth/login/code", {
    method: "POST",
    body: { token, code },
    schema: authUserResponseSchema,
  });
}

export function registerRequest(payload: RegistrationPayload): Promise<AuthUserResponse> {
  return apiRequest("/auth/register", {
    method: "POST",
    body: payload,
    schema: authUserResponseSchema,
  });
}

export function logoutRequest(): Promise<undefined> {
  return apiRequest("/auth/logout", { method: "POST", schema: z.undefined() });
}

export function forgotPasswordRequest(email: string): Promise<undefined> {
  return apiRequest("/auth/password/forgot", {
    method: "POST",
    body: { email },
    schema: z.undefined(),
  });
}

export function resetPasswordRequest(token: string, newPassword: string): Promise<undefined> {
  return apiRequest("/auth/password/reset", {
    method: "POST",
    body: { token, new_password: newPassword },
    schema: z.undefined(),
  });
}

export function checkInviteRequest(token: string): Promise<InviteInfo> {
  return apiRequest("/auth/invites/check", {
    method: "POST",
    body: { token },
    schema: inviteInfoSchema,
  });
}

export function acceptInviteRequest(payload: InvitePayload): Promise<AuthUserResponse> {
  return apiRequest("/auth/invites/accept", {
    method: "POST",
    body: payload,
    schema: authUserResponseSchema,
  });
}

export interface ProfileChanges {
  full_name?: string;
  locale?: SessionUser["locale"];
  muted_emails?: string[];
}

export function updateProfileRequest(changes: ProfileChanges): Promise<SessionUser> {
  return apiRequest("/users/me", { method: "PATCH", body: changes, schema: sessionUserSchema });
}

export function changePasswordRequest(
  currentPassword: string,
  newPassword: string,
): Promise<undefined> {
  return apiRequest("/users/me/password", {
    method: "POST",
    body: { current_password: currentPassword, new_password: newPassword },
    schema: z.undefined(),
  });
}

export function replaceSession(queryClient: QueryClient, session: AuthUserResponse | null) {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionKeys.all[0] });
  if (session) {
    markActivity();
  }
  queryClient.setQueryData(sessionKeys.current(), session);
}

export function useCurrentSession() {
  return useQuery({ queryKey: sessionKeys.current(), queryFn: fetchCurrentSession });
}
