import { z } from "zod";

export const documentKinds = [
  "business_plan",
  "financial_model",
  "registration_certificate",
  "charter",
  "other",
] as const;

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
});

export const documentListSchema = z.object({ items: z.array(documentSchema) });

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
  versions: z.array(documentSchema),
});

export const documentItemListSchema = z.object({
  items: z.array(documentItemSchema),
  ready: z.object({ accepted: z.number(), required: z.number() }),
});

export const reviewResultSchema = z.object({
  id: z.string(),
  status: z.enum(itemStatuses),
  info_request_id: z.string().nullable(),
});

export type DocumentItem = z.infer<typeof documentItemSchema>;
export type DocumentItemList = z.infer<typeof documentItemListSchema>;
export type ItemStatus = (typeof itemStatuses)[number];
export type RequirementGroup = (typeof requirementGroups)[number];

export function isDocumentKind(value: string): value is (typeof documentKinds)[number] {
  return documentKinds.some((kind) => kind === value);
}
export type DocumentKind = (typeof documentKinds)[number];

export const kindRules: Record<DocumentKind, { accept: string; maxMb: number; maxFiles: number }> =
  {
    business_plan: { accept: ".pdf", maxMb: 20, maxFiles: 1 },
    financial_model: { accept: ".pdf,.xlsx", maxMb: 10, maxFiles: 1 },
    registration_certificate: { accept: ".pdf", maxMb: 10, maxFiles: 1 },
    charter: { accept: ".pdf", maxMb: 10, maxFiles: 1 },
    other: { accept: ".pdf,.xlsx", maxMb: 10, maxFiles: 5 },
  };
