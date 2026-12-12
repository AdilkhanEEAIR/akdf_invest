import type { DefaultValues } from "react-hook-form";
import { z } from "zod";
import {
  prohibitedFlagNames,
  type Application,
  type ProhibitedFlagName,
} from "@/entities/application";
import { draftText, put, putFlags, settle } from "./autosave-changes";
import type { StepChanges } from "./use-application-save";

export type ProjectMessage =
  | "required"
  | "number"
  | "titleLength"
  | "descriptionLength"
  | "goalsLength"
  | "jobsRange"
  | "monthsRange"
  | "pastDate"
  | "choose";

export const DESCRIPTION_MIN = 200;

const answer = (message: string) => z.enum(["yes", "no"], { error: message });

export function createProjectSchema(message: (key: ProjectMessage) => string, today: string) {
  const whole = (min: number, max: number, range: ProjectMessage) =>
    z
      .number({ error: message("number") })
      .int(message("number"))
      .min(min, message(range))
      .max(max, message(range));

  return z.object({
    title: z.string().trim().min(5, message("titleLength")).max(150, message("titleLength")),
    sector_id: z.string().min(1, message("required")),
    project_region_id: z.string().min(1, message("required")),
    description: z
      .string()
      .trim()
      .min(DESCRIPTION_MIN, message("descriptionLength"))
      .max(5000, message("descriptionLength")),
    goals: z.string().trim().min(50, message("goalsLength")).max(2000, message("goalsLength")),
    new_jobs_count: whole(0, 100_000, "jobsRange"),
    planned_start_date: z
      .string()
      .min(1, message("required"))
      .refine((value) => value >= today, message("pastDate")),
    implementation_months: whole(1, 84, "monthsRange"),
    prohibited: z.object({
      defense_dual_use: answer(message("choose")),
      gambling: answer(message("choose")),
      forced_or_child_labor: answer(message("choose")),
      political_parties: answer(message("choose")),
    }),
  });
}

export type ProjectSchema = ReturnType<typeof createProjectSchema>;
export type ProjectValues = z.infer<ProjectSchema>;
type Answer = ProjectValues["prohibited"][ProhibitedFlagName];

export function toProjectDefaults(application: Application): DefaultValues<ProjectValues> {
  const flags = application.prohibited_flags ?? {};
  const prohibited: Partial<Record<ProhibitedFlagName, Answer>> = {};
  for (const name of prohibitedFlagNames) {
    const value = flags[name];
    if (value !== undefined) {
      prohibited[name] = value ? "yes" : "no";
    }
  }
  const defaults: DefaultValues<ProjectValues> = {
    title: application.title ?? "",
    sector_id: application.sector_id ?? "",
    project_region_id: application.project_region_id ?? "",
    description: application.description ?? "",
    goals: application.goals ?? "",
    planned_start_date: application.planned_start_date ?? "",
    prohibited,
  };
  if (application.new_jobs_count !== null) {
    defaults.new_jobs_count = application.new_jobs_count;
  }
  if (application.implementation_months !== null) {
    defaults.implementation_months = application.implementation_months;
  }
  return defaults;
}

export function toProjectChanges(values: ProjectValues): StepChanges {
  const { prohibited, ...fields } = values;
  return {
    ...fields,
    prohibited_flags: {
      defense_dual_use: prohibited.defense_dual_use === "yes",
      gambling: prohibited.gambling === "yes",
      forced_or_child_labor: prohibited.forced_or_child_labor === "yes",
      political_parties: prohibited.political_parties === "yes",
    },
  };
}

export function projectAutosaveChanges(
  values: ProjectValues,
  application: Application,
  schema: ProjectSchema,
): StepChanges {
  const changes: StepChanges = {};
  const shape = schema.shape;
  put(changes, application, "title", settle(draftText(150), values.title));
  put(changes, application, "sector_id", settle(shape.sector_id, values.sector_id));
  put(
    changes,
    application,
    "project_region_id",
    settle(shape.project_region_id, values.project_region_id),
  );
  put(changes, application, "description", settle(draftText(5000), values.description));
  put(changes, application, "goals", settle(draftText(2000), values.goals));
  put(changes, application, "new_jobs_count", settle(shape.new_jobs_count, values.new_jobs_count));
  put(changes, application, "planned_start_date", settle(z.string(), values.planned_start_date));
  put(
    changes,
    application,
    "implementation_months",
    settle(shape.implementation_months, values.implementation_months),
  );
  putFlags(changes, application, values.prohibited);
  return changes;
}
