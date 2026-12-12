import { z } from "zod";
import type { RegistrationPayload } from "@/entities/session";
import {
  EMAIL_PATTERN,
  INN_PATTERN,
  PASSWORD_MIN_LENGTH,
  PHONE_PATTERN,
  URL_PATTERN,
  legalForms,
} from "./validation";

export type ValidationMessage =
  "required" | "email" | "minLength" | "inn" | "phone" | "number" | "url" | "futureDate";

export function createRegistrationSchema(message: (key: ValidationMessage) => string) {
  const text = (min: number, max: number) =>
    z
      .string()
      .trim()
      .min(min, message(min > 1 ? "minLength" : "required"))
      .max(max);

  return z.object({
    user: z.object({
      full_name: text(2, 150),
      email: z.string().trim().regex(EMAIL_PATTERN, message("email")),
      password: z.string().min(PASSWORD_MIN_LENGTH, message("minLength")).max(128),
    }),
    organization: z.object({
      legal_name: text(2, 200),
      legal_form: z.enum(legalForms),
      inn: z.string().trim().regex(INN_PATTERN, message("inn")),
      registration_date: z
        .string()
        .min(1, message("required"))
        .refine((value) => value <= new Date().toISOString().slice(0, 10), message("futureDate")),
      region_id: z.string().min(1, message("required")),
      address: text(5, 300),
      director_full_name: text(5, 150),
      contact_phone: z.string().trim().regex(PHONE_PATTERN, message("phone")),
      contact_email: z.string().trim().regex(EMAIL_PATTERN, message("email")),
      employees_count: z
        .number({ error: message("number") })
        .int()
        .min(0)
        .max(100_000),
      website: z.union([z.literal(""), z.string().trim().regex(URL_PATTERN, message("url"))]),
    }),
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
