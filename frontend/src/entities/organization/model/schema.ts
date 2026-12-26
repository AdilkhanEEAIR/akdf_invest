import { z } from "zod";

export const legalForms = ["llc", "jsc_open", "jsc_closed", "cooperative", "other"] as const;

export const accountCurrencies = ["KGS", "USD", "EUR", "RUB", "AZN"] as const;

export const ownershipSchema = z.object({
  founders: z.array(
    z.object({
      full_name: z.string(),
      share_percent: z.number(),
      is_beneficiary: z.boolean(),
    }),
  ),
  managers: z.array(z.object({ full_name: z.string(), position: z.string().nullable() })),
  accounts: z.array(
    z.object({
      bank: z.string(),
      currency: z.enum(accountCurrencies),
      last_digits: z.string(),
    }),
  ),
});

export type Ownership = z.infer<typeof ownershipSchema>;
export type AccountCurrency = (typeof accountCurrencies)[number];

export const organizationSchema = ownershipSchema.extend({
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
