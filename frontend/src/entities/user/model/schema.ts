import { z } from "zod";

export const staffRoles = ["analyst", "board", "expert", "admin"] as const;

export const managedUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  full_name: z.string(),
  role: z.enum(["applicant", ...staffRoles]),
  expertise: z.enum(["legal", "risk", "valuation"]).nullable().optional(),
  organization_id: z.string().nullable(),
  locale: z.string(),
  is_active: z.boolean(),
  second_step: z.boolean().optional(),
});

export const userPageSchema = z.object({
  items: z.array(managedUserSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

export type ManagedUser = z.infer<typeof managedUserSchema>;
export type StaffExpertise = NonNullable<ManagedUser["expertise"]>;
export type StaffRole = (typeof staffRoles)[number];
export type UserPage = z.infer<typeof userPageSchema>;

export const resetLinkSchema = z.object({
  reset_url: z.string(),
  expires_at: z.string(),
});

export type ResetLink = z.infer<typeof resetLinkSchema>;
