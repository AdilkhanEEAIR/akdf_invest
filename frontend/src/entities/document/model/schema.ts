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
});

export const documentListSchema = z.object({ items: z.array(documentSchema) });

export type Document = z.infer<typeof documentSchema>;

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
