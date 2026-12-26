import { z } from "zod";

export const contractKinds = ["investment", "shareholders"] as const;
export const contractTerms = [
  "amount",
  "share_percent",
  "company_name",
  "company_inn",
  "company_address",
  "company_director",
  "company_account",
  "founders",
  "fund_signatory",
  "conditions",
  "special_terms",
  "planned_exit_on",
] as const;

const termsSchema = z.object({
  application_number: z.string().nullable(),
  amount: z.number(),
  share_percent: z.number(),
  company_name: z.string().nullable(),
  fund_signatory: z.string(),
  special_terms: z.string().nullable(),
});

const approvalSchema = z.object({
  position: z.number(),
  approver_id: z.string(),
  approver_name: z.string().nullable(),
  decided_by_name: z.string().nullable().default(null),
  decision: z.enum(["pending", "approved", "returned"]),
  note: z.string().nullable(),
  decided_at: z.string().nullable(),
});

export const contractSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  kind: z.enum(contractKinds),
  version_no: z.number(),
  status: z.enum(["draft", "on_approval", "approved", "signed", "cancelled"]),
  terms: termsSchema,
  signed_on: z.string().nullable(),
  has_scan: z.boolean(),
  created_at: z.string(),
  created_by: z.string().nullable(),
  approvals: z.array(approvalSchema),
});

export const contractListSchema = z.object({ items: z.array(contractSchema) });

export const toApproveSchema = z.object({
  items: z.array(contractSchema.extend({ project_title: z.string() })),
});

export const approverListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      full_name: z.string(),
      role: z.enum(["expert", "board"]),
      expertise: z.enum(["legal", "risk", "valuation"]).nullable(),
    }),
  ),
});

export const termChangesSchema = z.object({
  items: z.array(
    z.object({
      field: z.string(),
      before: z.union([z.string(), z.number(), z.null()]),
      after: z.union([z.string(), z.number(), z.null()]),
    }),
  ),
});

export type Contract = z.infer<typeof contractSchema>;
export type ContractKind = Contract["kind"];
export type ContractStatus = Contract["status"];
export type ContractApproval = Contract["approvals"][number];
export type ContractTerm = (typeof contractTerms)[number];
export type ContractToApprove = z.infer<typeof toApproveSchema>["items"][number];
export type Approver = z.infer<typeof approverListSchema>["items"][number];
