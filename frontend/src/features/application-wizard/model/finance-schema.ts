import type { DefaultValues } from "react-hook-form";
import { z } from "zod";
import { exitStrategies, financingTypes, type Application } from "@/entities/application";
import { draftText, put, settle } from "./autosave-changes";
import type { StepChanges } from "./use-application-save";

export type FinanceMessage =
  | "required"
  | "number"
  | "costRange"
  | "positive"
  | "notNegative"
  | "termRange"
  | "paybackRange"
  | "greaterThanTotal"
  | "sourcesMismatch"
  | "profitNotLess"
  | "noteRequired";

const MAX_AMOUNT = 1_000_000_000_000;

export function createFinanceSchema(message: (key: FinanceMessage) => string) {
  const whole = (min: number, max: number, range: FinanceMessage) =>
    z
      .number({ error: message("number") })
      .int(message("number"))
      .min(min, message(range))
      .max(max, message(range));

  return z
    .object({
      financing_type: z.enum(financingTypes),
      total_project_cost: whole(1_000, MAX_AMOUNT, "costRange"),
      requested_amount: whole(1, MAX_AMOUNT, "positive"),
      own_contribution: whole(0, MAX_AMOUNT, "notNegative"),
      other_financing: whole(0, MAX_AMOUNT, "notNegative"),
      investment_term_months: whole(1, 240, "termRange"),
      current_annual_revenue: whole(0, MAX_AMOUNT, "notNegative"),
      projected_annual_revenue: whole(1, MAX_AMOUNT, "positive"),
      projected_annual_net_profit: whole(-MAX_AMOUNT, MAX_AMOUNT, "number"),
      payback_months: whole(1, 360, "paybackRange"),
      exit_strategy: z.enum(exitStrategies, { error: message("required") }),
      exit_strategy_note: z.string().trim().max(1000),
    })
    .refine((values) => values.requested_amount <= values.total_project_cost, {
      path: ["requested_amount"],
      error: message("greaterThanTotal"),
      when: (payload) => filled(payload.value, ["requested_amount", "total_project_cost"]),
    })
    .refine(
      (values) =>
        values.requested_amount + values.own_contribution + values.other_financing ===
        values.total_project_cost,
      {
        path: ["total_project_cost"],
        error: message("sourcesMismatch"),
        when: (payload) =>
          filled(payload.value, [
            "requested_amount",
            "own_contribution",
            "other_financing",
            "total_project_cost",
          ]),
      },
    )
    .refine((values) => values.projected_annual_net_profit < values.projected_annual_revenue, {
      path: ["projected_annual_net_profit"],
      error: message("profitNotLess"),
      when: (payload) =>
        filled(payload.value, ["projected_annual_net_profit", "projected_annual_revenue"]),
    })
    .refine((values) => values.exit_strategy !== "other" || values.exit_strategy_note !== "", {
      path: ["exit_strategy_note"],
      error: message("noteRequired"),
      when: (payload) => hasValue(payload.value, "exit_strategy"),
    });
}

function filled(value: unknown, keys: readonly string[]): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    keys.every((key) => Number.isFinite(Reflect.get(value, key)))
  );
}

function hasValue(value: unknown, key: string): boolean {
  return typeof value === "object" && value !== null && Boolean(Reflect.get(value, key));
}

export type FinanceSchema = ReturnType<typeof createFinanceSchema>;
export type FinanceValues = z.infer<FinanceSchema>;

const numberFields = [
  "total_project_cost",
  "requested_amount",
  "own_contribution",
  "investment_term_months",
  "current_annual_revenue",
  "projected_annual_revenue",
  "projected_annual_net_profit",
  "payback_months",
] as const;

export function toFinanceDefaults(application: Application): DefaultValues<FinanceValues> {
  const defaults: DefaultValues<FinanceValues> = {
    financing_type: application.financing_type ?? "equity",
    other_financing: application.other_financing,
    exit_strategy_note: application.exit_strategy_note ?? "",
  };
  for (const name of numberFields) {
    const value = application[name];
    if (value !== null) {
      defaults[name] = value;
    }
  }
  if (application.exit_strategy !== null) {
    defaults.exit_strategy = application.exit_strategy;
  }
  return defaults;
}

export function toFinanceChanges(values: FinanceValues): StepChanges {
  const { exit_strategy_note: note, ...fields } = values;
  return { ...fields, exit_strategy_note: note || null };
}

export function fundSharePercent(requested: number, total: number): number | null {
  if (!Number.isFinite(requested) || !Number.isFinite(total) || total <= 0 || requested < 0) {
    return null;
  }
  return Math.round((requested / total) * 10_000) / 100;
}

export function financeAutosaveChanges(
  values: FinanceValues,
  application: Application,
  schema: FinanceSchema,
): StepChanges {
  const changes: StepChanges = {};
  const shape = schema.shape;
  put(changes, application, "financing_type", settle(shape.financing_type, values.financing_type));
  for (const name of numberFields) {
    put(changes, application, name, settle(shape[name], values[name]));
  }
  put(
    changes,
    application,
    "other_financing",
    settle(shape.other_financing, values.other_financing) ?? undefined,
  );
  put(changes, application, "exit_strategy", settle(shape.exit_strategy, values.exit_strategy));
  put(
    changes,
    application,
    "exit_strategy_note",
    settle(draftText(1000), values.exit_strategy_note),
  );
  return changes;
}
