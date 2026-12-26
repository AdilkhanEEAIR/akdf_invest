import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import {
  appKeySchema,
  backupCodesSchema,
  secondStepSchema,
  type AppKey,
  type SecondStep,
} from "../model/schema";

export const secondStepKey = ["second-step"] as const;

export function fetchSecondStep(): Promise<SecondStep> {
  return apiRequest("/auth/second-step", { schema: secondStepSchema });
}

export function useSecondStep() {
  return useQuery({ queryKey: secondStepKey, queryFn: fetchSecondStep });
}

export function startSecondStep(password: string): Promise<AppKey> {
  return apiRequest("/auth/second-step/start", {
    method: "POST",
    body: { password },
    schema: appKeySchema,
  });
}

export async function confirmSecondStep(code: string): Promise<string[]> {
  const { codes } = await apiRequest("/auth/second-step/confirm", {
    method: "POST",
    body: { code },
    schema: backupCodesSchema,
  });
  return codes;
}

export async function renewBackupCodes(code: string): Promise<string[]> {
  const { codes } = await apiRequest("/auth/second-step/codes", {
    method: "POST",
    body: { code },
    schema: backupCodesSchema,
  });
  return codes;
}

export function disableSecondStep(password: string, code: string): Promise<undefined> {
  return apiRequest("/auth/second-step/disable", {
    method: "POST",
    body: { password, code },
    schema: z.undefined(),
  });
}
