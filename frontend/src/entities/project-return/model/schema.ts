import { z } from "zod";

export const cashflowKinds = ["dividend", "buyout", "other", "investment"] as const;
export const exitWays = [
  "founders_buyback",
  "strategic_sale",
  "third_party_sale",
  "other",
] as const;

const paymentSchema = z.object({ due_on: z.string(), amount: z.number() });

export const returnsSchema = z.object({
  basis: z.enum(["actual", "estimate", "none"]),
  invested: z.number(),
  received: z.number(),
  expected: z.number(),
  moic: z.number().nullable(),
  irr_percent: z.number().nullable(),
  has_tranches: z.boolean(),
  cashflows: z.array(
    z.object({
      id: z.string().nullable(),
      paid_on: z.string(),
      amount: z.number(),
      kind: z.enum(cashflowKinds),
      note: z.string().nullable(),
    }),
  ),
  plan: z
    .object({
      way: z.enum(exitWays),
      planned_on: z.string(),
      note: z.string().nullable(),
      payments: z.array(paymentSchema),
    })
    .nullable(),
});

export const portfolioReturnsSchema = z.object({
  items: z.array(
    returnsSchema
      .pick({ basis: true, invested: true, received: true, moic: true, irr_percent: true })
      .extend({
        project_id: z.string(),
        title: z.string(),
        status: z.enum(["active", "exited"]),
      }),
  ),
});

export type ProjectReturns = z.infer<typeof returnsSchema>;
export type Cashflow = ProjectReturns["cashflows"][number];
export type CashflowKind = (typeof cashflowKinds)[number];
export type ExitWay = (typeof exitWays)[number];
export type ExitPlan = NonNullable<ProjectReturns["plan"]>;
export type ExitPayment = z.infer<typeof paymentSchema>;
