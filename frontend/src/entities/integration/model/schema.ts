import { z } from "zod";

export const externalSystems = [
  "company_registry",
  "credit_bureau",
  "accounting",
  "e_signature",
] as const;

const systemSchema = z.enum(externalSystems);
const outcomeSchema = z.enum(["ok", "failed"]);

const registryAnswerSchema = z.object({
  status: z.enum(["active", "liquidation", "not_found"]),
});

const bureauAnswerSchema = z.object({
  score: z.number(),
  active_loans: z.number(),
  has_overdue: z.boolean(),
});

function checkSchema<S extends "company_registry" | "credit_bureau", A extends z.ZodType>(
  system: S,
  answer: A,
) {
  return z.object({
    system: z.literal(system),
    is_enabled: z.boolean(),
    can_request: z.boolean(),
    needs_consent: z.boolean(),
    last: z
      .object({
        answer,
        simulated: z.boolean(),
        created_at: z.string(),
        requested_by: z.string(),
      })
      .nullable(),
  });
}

export const companyCheckListSchema = z.object({
  items: z.array(
    z.discriminatedUnion("system", [
      checkSchema("company_registry", registryAnswerSchema),
      checkSchema("credit_bureau", bureauAnswerSchema),
    ]),
  ),
});

export const systemListSchema = z.object({
  items: z.array(
    z.object({
      system: systemSchema,
      is_enabled: z.boolean(),
      simulated: z.boolean(),
      last_at: z.string().nullable(),
      last_outcome: outcomeSchema.nullable(),
    }),
  ),
});

export const exchangePageSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      system: systemSchema,
      operation: z.enum(["check", "request"]),
      outcome: outcomeSchema,
      simulated: z.boolean(),
      requested_by: z.string(),
      duration_ms: z.number(),
      created_at: z.string(),
    }),
  ),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

export type ExternalSystem = (typeof externalSystems)[number];
export type CompanyCheckList = z.infer<typeof companyCheckListSchema>;
export type CompanyCheck = CompanyCheckList["items"][number];
export type SystemList = z.infer<typeof systemListSchema>;
export type SystemState = SystemList["items"][number];
export type ExchangePage = z.infer<typeof exchangePageSchema>;
export type Exchange = ExchangePage["items"][number];
