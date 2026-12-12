import { z } from "zod";
import { createOrganizationFieldsSchema, type OrganizationMessage } from "@/entities/organization";
import type { RegistrationPayload } from "@/entities/session";
import { EMAIL_PATTERN, PASSWORD_MIN_LENGTH } from "./validation";

export type ValidationMessage = OrganizationMessage;

export function createRegistrationSchema(message: (key: ValidationMessage) => string) {
  return z.object({
    user: z.object({
      full_name: z.string().trim().min(2, message("minLength")).max(150),
      email: z.string().trim().regex(EMAIL_PATTERN, message("email")),
      password: z.string().min(PASSWORD_MIN_LENGTH, message("minLength")).max(128),
    }),
    organization: createOrganizationFieldsSchema(message),
  });
}

export type RegistrationValues = z.infer<ReturnType<typeof createRegistrationSchema>>;

export function toRegistrationPayload(
  values: RegistrationValues,
  locale: string,
): RegistrationPayload {
  const { website, ...organization } = values.organization;
  return {
    user: { ...values.user, locale },
    organization: website ? { ...organization, website } : organization,
  };
}
