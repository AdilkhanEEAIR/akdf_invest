import { z } from "zod";

export const documentKinds = [
  "business_plan",
  "financial_model",
  "registration_certificate",
  "charter",
  "other",
] as const;

export const scanStatuses = ["off", "pending", "clean", "infected", "failed"] as const;

export const documentSchema = z.object({
  id: z.string(),
  application_id: z.string(),
  kind: z.enum(documentKinds),
  original_filename: z.string(),
  mime_type: z.string(),
  size_bytes: z.number(),
  text_status: z.enum(["not_applicable", "pending", "extracted", "failed"]),
  text_error: z.string().nullable(),
  page_count: z.number().nullable(),
  created_at: z.string(),
  item_id: z.string().nullable().optional(),
  version_no: z.number().optional(),
  scan_status: z.enum(scanStatuses).optional(),
});

export const findingCodes = [
  "external_links",
  "hidden_sheets",
  "formula_errors",
  "mostly_constants",
  "no_cached_values",
  "too_large",
] as const;

export const workbookCheckSchema = z.object({
  status: z.enum(["pending", "done", "not_applicable", "failed"]),
  findings: z.array(
    z.object({
      code: z.enum(findingCodes),
      details: z.object({
        count: z.number(),
        total: z.number().nullable(),
        places: z.array(z.string()),
      }),
    }),
  ),
  checked_at: z.string().nullable(),
});

const versionSchema = documentSchema.extend({
  check: workbookCheckSchema.nullable().optional(),
});

export type WorkbookCheck = z.infer<typeof workbookCheckSchema>;
export type ScanStatus = (typeof scanStatuses)[number];
export type Document = z.infer<typeof documentSchema>;

export const itemStatuses = ["requested", "received", "accepted", "returned"] as const;
export const requirementGroups = [
  "application",
  "business_plan",
  "financial",
  "legal",
  "permits",
] as const;
export const requiredFor = ["submission", "committee", "optional"] as const;

export const documentItemSchema = z.object({
  id: z.string(),
  requirement: z.object({
    code: z.string(),
    group_code: z.enum(requirementGroups),
    name: z.string(),
    hint: z.string().nullable(),
    required_for: z.enum(requiredFor),
    extensions: z.array(z.enum(["pdf", "xlsx"])),
    kind: z.enum(documentKinds),
  }),
  status: z.enum(itemStatuses),
  note: z.string().nullable(),
  reviewed_at: z.string().nullable(),
  versions: z.array(versionSchema),
});

export const documentItemListSchema = z.object({
  items: z.array(documentItemSchema),
  ready: z.object({ accepted: z.number(), required: z.number() }),
});

export const requirementSchema = z.object({
  id: z.string(),
  code: z.string(),
  group_code: z.enum(requirementGroups),
  name_ru: z.string(),
  name_ky: z.string(),
  name_en: z.string(),
  hint_ru: z.string().nullable(),
  hint_ky: z.string().nullable(),
  hint_en: z.string().nullable(),
  kind: z.enum(documentKinds),
  required_for: z.enum(requiredFor),
  extensions: z.array(z.enum(["pdf", "xlsx"])),
  position: z.number(),
  is_active: z.boolean(),
});

export type Requirement = z.infer<typeof requirementSchema>;
export type RequirementFields = Omit<Requirement, "id" | "is_active">;

export const reviewResultSchema = z.object({
  id: z.string(),
  status: z.enum(itemStatuses),
  info_request_id: z.string().nullable(),
});

export type DocumentItem = z.infer<typeof documentItemSchema>;
export type DocumentItemList = z.infer<typeof documentItemListSchema>;
export type ItemStatus = (typeof itemStatuses)[number];
export type RequirementGroup = (typeof requirementGroups)[number];

export type DocumentKind = (typeof documentKinds)[number];

export const MAX_VERSIONS = 5;

export function maxMegabytes(kind: DocumentKind): number {
  return kind === "business_plan" ? 20 : 10;
}
