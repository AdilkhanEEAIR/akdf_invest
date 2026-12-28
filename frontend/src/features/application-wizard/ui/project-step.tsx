"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { prohibitedFlagNames, type Application } from "@/entities/application";
import { activeOptions, useRegions, useSectors, type ReferenceOption } from "@/entities/reference";
import { isApiError } from "@/shared/api";
import {
  Button,
  ErrorState,
  fieldA11yProps,
  Form,
  FormField,
  Input,
  LoadingState,
  NativeSelect,
  Textarea,
} from "@/shared/ui";
import {
  DESCRIPTION_MIN,
  createProjectSchema,
  projectAutosaveChanges,
  toProjectChanges,
  toProjectDefaults,
  type ProjectValues,
} from "../model/project-schema";
import type { WizardSaver } from "../model/use-application-save";
import { useAutosave } from "../model/use-autosave";
import { StepActions, primaryActionClass } from "./step-actions";

type FieldName = FieldPath<ProjectValues>;

const fieldNames: readonly string[] = [
  "title",
  "sector_id",
  "project_region_id",
  "description",
  "goals",
  "new_jobs_count",
  "planned_start_date",
  "implementation_months",
];

function isFieldName(name: string): name is FieldName {
  return fieldNames.includes(name);
}

interface ProjectStepProps {
  application: Application;
  saver: WizardSaver;
  onBack?: (() => void) | undefined;
}

export function ProjectStep(props: ProjectStepProps) {
  const locale = useLocale();
  const sectors = useSectors();
  const regions = useRegions();

  if (sectors.isPending || regions.isPending) {
    return <LoadingState rows={6} />;
  }
  if (sectors.isError || regions.isError) {
    return (
      <ErrorState
        error={sectors.error ?? regions.error}
        onRetry={() => {
          void sectors.refetch();
          void regions.refetch();
        }}
      />
    );
  }
  return (
    <ProjectForm
      {...props}
      sectors={activeOptions(sectors.data, locale)}
      regions={activeOptions(regions.data, locale)}
    />
  );
}

interface ProjectFormProps extends ProjectStepProps {
  sectors: ReferenceOption[];
  regions: ReferenceOption[];
}

function ProjectForm({ application, saver, onBack, sectors, regions }: ProjectFormProps) {
  const t = useTranslations("features.application-wizard.project");
  const today = new Date().toISOString().slice(0, 10);
  const schema = useMemo(
    () => createProjectSchema((key) => t(`validation.${key}`), today),
    [t, today],
  );
  const form = useForm<ProjectValues>({
    resolver: zodResolver(schema),
    defaultValues: toProjectDefaults(application),
  });
  useAutosave({
    form,
    saver,
    collect: (values) => projectAutosaveChanges(values, application, schema),
  });
  const errorOf = (name: FieldName) => form.getFieldState(name, form.formState).error?.message;
  const description = useWatch({ control: form.control, name: "description" });

  const submit = (values: ProjectValues) => {
    saver.save({ ...toProjectChanges(values), current_step: "finance" }).catch((error: unknown) => {
      for (const detail of isApiError(error) ? error.details : []) {
        if (isFieldName(detail.field)) {
          form.setError(detail.field, { message: t("validation.server") });
        }
      }
    });
  };

  const select = (name: "sector_id" | "project_region_id", options: ReferenceOption[]) => (
    <FormField id={name} label={t(`fields.${name}`)} error={errorOf(name)}>
      <NativeSelect {...fieldA11yProps(name, errorOf(name))} {...form.register(name)}>
        <option value="">{t("choose")}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </NativeSelect>
    </FormField>
  );

  const legend = "mb-3 font-semibold text-fg";

  return (
    <Form
      own
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        void form.handleSubmit(submit)(event);
      }}
    >
      <fieldset className="flex min-w-0 flex-col gap-4">
        <legend className={legend}>{t("groups.about")}</legend>
        <FormField id="title" label={t("fields.title")} error={errorOf("title")}>
          <Input {...fieldA11yProps("title", errorOf("title"))} {...form.register("title")} />
        </FormField>
        <div className="grid gap-4 @min-[40rem]:grid-cols-2 @min-[80rem]:grid-cols-1">
          {select("sector_id", sectors)}
          {select("project_region_id", regions)}
        </div>
        <FormField id="description" label={t("fields.description")} error={errorOf("description")}>
          <Textarea
            rows={6}
            {...fieldA11yProps("description", errorOf("description"), true)}
            {...form.register("description")}
          />
          <p id="description-hint" className="text-xs text-fg-muted">
            {t("descriptionCount", { count: description.trim().length, min: DESCRIPTION_MIN })}
          </p>
        </FormField>
        <FormField id="goals" label={t("fields.goals")} error={errorOf("goals")}>
          <Textarea
            rows={3}
            {...fieldA11yProps("goals", errorOf("goals"))}
            {...form.register("goals")}
          />
        </FormField>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className={legend}>{t("groups.schedule")}</legend>
        <div className="grid gap-4 @min-[40rem]:grid-cols-3 @min-[80rem]:grid-cols-1">
          <FormField
            id="new_jobs_count"
            label={t("fields.new_jobs_count")}
            error={errorOf("new_jobs_count")}
          >
            <Input
              type="number"
              min={0}
              {...fieldA11yProps("new_jobs_count", errorOf("new_jobs_count"))}
              {...form.register("new_jobs_count", { valueAsNumber: true })}
            />
          </FormField>
          <FormField
            id="planned_start_date"
            label={t("fields.planned_start_date")}
            error={errorOf("planned_start_date")}
          >
            <Input
              type="date"
              min={today}
              {...fieldA11yProps("planned_start_date", errorOf("planned_start_date"))}
              {...form.register("planned_start_date")}
            />
          </FormField>
          <FormField
            id="implementation_months"
            label={t("fields.implementation_months")}
            error={errorOf("implementation_months")}
          >
            <Input
              type="number"
              min={1}
              max={84}
              {...fieldA11yProps("implementation_months", errorOf("implementation_months"))}
              {...form.register("implementation_months", { valueAsNumber: true })}
            />
          </FormField>
        </div>
      </fieldset>
      <fieldset className="flex min-w-0 flex-col">
        <legend className={legend}>{t("prohibitedTitle")}</legend>
        {prohibitedFlagNames.map((flag) => {
          const error = errorOf(`prohibited.${flag}`);
          return (
            <div
              key={flag}
              role="radiogroup"
              aria-labelledby={`${flag}-label`}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${flag}-error` : undefined}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-line py-3 first-of-type:border-t-0 first-of-type:pt-0"
            >
              <p id={`${flag}-label`} className="text-sm text-fg">
                {t(`prohibited.${flag}`)}
              </p>
              <div className="flex gap-5">
                {(["no", "yes"] as const).map((value) => (
                  <label key={value} className="flex min-h-6 items-center gap-2 text-sm text-fg">
                    <input
                      type="radio"
                      value={value}
                      className="size-4 accent-(--bg-accent)"
                      {...form.register(`prohibited.${flag}`)}
                    />
                    {t(`answers.${value}`)}
                  </label>
                ))}
              </div>
              {error ? (
                <p id={`${flag}-error`} className="w-full text-sm text-fg-danger">
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      <StepActions onBack={onBack} disabled={saver.isPending}>
        <Button type="submit" className={primaryActionClass} disabled={saver.isPending}>
          {saver.isPending ? t("saving") : t("next")}
        </Button>
      </StepActions>
    </Form>
  );
}
