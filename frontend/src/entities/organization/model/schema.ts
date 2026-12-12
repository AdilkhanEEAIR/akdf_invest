import { z } from "zod";

export const legalForms = ["llc", "jsc_open", "jsc_closed", "cooperative", "other"] as const;

export const organizationSchema = z.object({
  id: z.string(),
  legal_name: z.string(),
  legal_form: z.enum(legalForms),
  inn: z.string(),
  registration_date: z.string(),
  country_code: z.string(),
  region_id: z.string(),
  address: z.string(),
  director_full_name: z.string(),
  contact_phone: z.string(),
  contact_email: z.string(),
  employees_count: z.number(),
  website: z.string().nullable(),
});

export type Organization = z.infer<typeof organizationSchema>;
