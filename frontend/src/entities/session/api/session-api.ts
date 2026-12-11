import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest, isApiError } from "@/shared/api";
import {
  authUserResponseSchema,
  type AuthUserResponse,
  type LoginPayload,
  type RegistrationPayload,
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

export function loginRequest(payload: LoginPayload): Promise<AuthUserResponse> {
  return apiRequest("/auth/login", {
    method: "POST",
    body: payload,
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

export function useCurrentSession() {
  return useQuery({ queryKey: sessionKeys.current(), queryFn: fetchCurrentSession });
}
