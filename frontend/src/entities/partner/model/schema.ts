import { z } from "zod";

export const partnerKinds = ["consultant", "appraiser", "auditor", "lawyer", "engineer"] as const;
export const partnerLanguages = ["ru", "ky", "en"] as const;
export const partnerGroups = ["applied", "active", "hidden"] as const;

export const publicPartnerSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(partnerKinds),
  region_id: z.string(),
  languages: z.array(z.enum(partnerLanguages)),
  about: z.string(),
  contact: z.string(),
  accredited_until: z.string().nullable(),
});

export const publicPartnersSchema = z.object({
  items: z.array(publicPartnerSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

export const staffPartnerSchema = publicPartnerSchema.extend({
  status: z.enum(["applied", "accredited", "suspended", "rejected"]),
  expired: z.boolean(),
  reason: z.string().nullable(),
  decided_by: z.string().nullable(),
  decided_at: z.string().nullable(),
  created_at: z.string(),
});

export const staffPartnersSchema = z.object({
  items: z.array(staffPartnerSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
  applied_total: z.number(),
});

export type PartnerKind = (typeof partnerKinds)[number];
export type PartnerLanguage = (typeof partnerLanguages)[number];
export type PartnerGroup = (typeof partnerGroups)[number];
export type PublicPartner = z.infer<typeof publicPartnerSchema>;
export type PublicPartners = z.infer<typeof publicPartnersSchema>;
export type StaffPartner = z.infer<typeof staffPartnerSchema>;
export type StaffPartners = z.infer<typeof staffPartnersSchema>;

export interface PartnerInput {
  name: string;
  kind: PartnerKind;
  region_id: string;
  languages: PartnerLanguage[];
  about: string;
  contact: string;
}

export interface PartnerDecisionInput {
  action: "accredit" | "reject" | "suspend";
  until: string | null;
  reason: string;
}

export interface PartnerFilters {
  kind: PartnerKind | null;
  regionId: string | null;
}
