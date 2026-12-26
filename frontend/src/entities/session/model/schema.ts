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
});

export const sessionOrganizationSchema = z.object({
  id: z.string(),
  legal_name: z.string(),
  inn: z.string(),
});

export const authUserResponseSchema = z.object({
  user: sessionUserSchema,
  organization: sessionOrganizationSchema.nullable().optional(),
});

export type UserRole = z.infer<typeof userRoleSchema>;
export type SessionUser = z.infer<typeof sessionUserSchema>;
export type AuthUserResponse = z.infer<typeof authUserResponseSchema>;

export interface LoginPayload {
  email: string;
  password: string;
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
