import { z } from "zod";

export const userRoles = ["applicant", "analyst", "board", "expert", "admin"] as const;
export const userRoleSchema = z.enum(userRoles);

export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  full_name: z.string(),
  role: userRoleSchema,
  organization_id: z.string().nullable(),
  locale: z.enum(["ru", "ky", "en"]),
  is_active: z.boolean(),
  muted_emails: z.array(z.string()).optional(),
});

export const sessionOrganizationSchema = z.object({
  id: z.string(),
  legal_name: z.string(),
  inn: z.string(),
});

export const authUserResponseSchema = z.object({
  user: sessionUserSchema,
  organization: sessionOrganizationSchema.nullable().optional(),
  second_step_required: z.boolean().optional(),
});

export const loginResponseSchema = authUserResponseSchema.extend({
  user: sessionUserSchema.nullable(),
  second_step: z.object({ token: z.string(), expires_at: z.string() }).nullable().optional(),
});

export const secondStepSchema = z.object({
  enabled: z.boolean(),
  required: z.boolean(),
  enabled_at: z.string().nullable(),
  codes_left: z.number(),
});

export const appKeySchema = z.object({ secret: z.string(), uri: z.string() });

export const backupCodesSchema = z.object({ codes: z.array(z.string()) });

export type SecondStep = z.infer<typeof secondStepSchema>;
export type AppKey = z.infer<typeof appKeySchema>;

export const inviteInfoSchema = z.object({
  organization_name: z.string(),
  expires_at: z.string(),
});

export type InviteInfo = z.infer<typeof inviteInfoSchema>;
export type UserRole = z.infer<typeof userRoleSchema>;
export type SessionUser = z.infer<typeof sessionUserSchema>;
export type AuthUserResponse = z.infer<typeof authUserResponseSchema>;

export interface LoginPayload {
  email: string;
  password: string;
}

export interface InvitePayload {
  token: string;
  email: string;
  password: string;
  full_name: string;
  locale: string;
}

export interface RegistrationPayload {
  user: { email: string; password: string; full_name: string; locale: string };
  organization: {
    legal_name: string;
    legal_form: string;
    inn: string;
    registration_date: string;
    region_id: string;
    address: string;
    director_full_name: string;
    contact_phone: string;
    contact_email: string;
    employees_count: number;
    website?: string;
  };
}
