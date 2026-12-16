import { z } from "zod";

export const MAX_AMOUNT = 1_000_000_000_000;
export const financingTypes = ["equity", "loan", "grant"] as const;
export const countryCodes = ["KG", "AZ", "KZ", "UZ", "TJ", "RU", "TR", "CN"] as const;

export type PrecheckMessage =
  "required" | "number" | "minCost" | "range" | "greaterThanTotal" | "sourcesOverTotal";

export function createPrecheckSchema(message: (key: PrecheckMessage) => string) {
  const amount = (min: number) =>
    z
      .number({ error: message("number") })
      .int(message("number"))
      .min(min, message(min > 1 ? "minCost" : "range"))
      .max(MAX_AMOUNT, message("range"));

  return z
    .object({
      country_code: z.enum(countryCodes),
      sector_id: z.string().min(1, message("required")),
      financing_type: z.enum(financingTypes),
      total_project_cost: amount(1_000),
      own_contribution: amount(0),
      requested_amount: amount(1),
      investment_term_months: z
        .number({ error: message("number") })
        .int(message("number"))
        .min(1, message("range"))
        .max(240, message("range")),
      has_prohibited_activity: z.boolean(),
    })
    .refine((values) => values.requested_amount <= values.total_project_cost, {
      path: ["requested_amount"],
      error: message("greaterThanTotal"),
    })
    .refine(
      (values) =>
        values.requested_amount > values.total_project_cost ||
        values.own_contribution + values.requested_amount <= values.total_project_cost,
      {
        path: ["own_contribution"],
        error: message("sourcesOverTotal"),
      },
    );
}

export type PrecheckValues = z.infer<ReturnType<typeof createPrecheckSchema>>;
