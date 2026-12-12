import { z } from "zod";
import { legalForms, type Organization } from "./schema";

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const INN_PATTERN = /^\d{14}$/;
export const PHONE_PATTERN = /^\+996\d{9}$/;
export const URL_PATTERN = /^https?:\/\/\S+$/;

export type OrganizationMessage =
  "required" | "email" | "minLength" | "inn" | "phone" | "number" | "url" | "futureDate";

export function createOrganizationFieldsSchema(message: (key: OrganizationMessage) => string) {
  const text = (min: number, max: number) =>
    z
      .string()
      .trim()
      .min(min, message(min > 1 ? "minLength" : "required"))
      .max(max);

  return z.object({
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
  });
}

export type OrganizationFieldsValues = z.infer<ReturnType<typeof createOrganizationFieldsSchema>>;
export type OrganizationUpdatePayload = Omit<OrganizationFieldsValues, "website"> & {
  website: string | null;
};

export function toOrganizationUpdate(values: OrganizationFieldsValues): OrganizationUpdatePayload {
  return { ...values, website: values.website || null };
}

export function toOrganizationFields(organization: Organization): OrganizationFieldsValues {
  return {
    legal_name: organization.legal_name,
    legal_form: organization.legal_form,
    inn: organization.inn,
    registration_date: organization.registration_date,
    region_id: organization.region_id,
    address: organization.address,
    director_full_name: organization.director_full_name,
    contact_phone: organization.contact_phone,
    contact_email: organization.contact_email,
    employees_count: organization.employees_count,
    website: organization.website ?? "",
  };
}
