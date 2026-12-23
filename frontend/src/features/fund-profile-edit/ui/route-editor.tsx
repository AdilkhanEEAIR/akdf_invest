"use client";

import { ArrowDown, ArrowUp, Lock, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReviewStage, TextLanguage } from "@/entities/fund-profile";
import { Button, fieldA11yProps, FormField, Input } from "@/shared/ui";

const languages: TextLanguage[] = ["ru", "ky", "en"];
export const MAX_STAGE_DAYS = 60;

export function nextStageCode(route: ReviewStage[]): string {
  const used = new Set(route.map((stage) => stage.code));
  let number = route.length;
  while (used.has(`stage_${String(number)}`)) {
    number += 1;
  }
  return `stage_${String(number)}`;
}

export function moveStage(route: ReviewStage[], index: number, step: -1 | 1): ReviewStage[] {
  const target = index + step;
  const moved = [...route];
  const [stage] = moved.splice(index, 1);
  if (!stage || target < 0 || moved[target - 1]?.status === "committee") {
    return route;
  }
  moved.splice(target, 0, stage);
  return moved;
}

interface RouteEditorProps {
  route: ReviewStage[];
  onChange: (route: ReviewStage[]) => void;
  errorOf: (field: string) => string | undefined;
}

export function RouteEditor({ route, onChange, errorOf }: RouteEditorProps) {
  const t = useTranslations("features.fund-profile-edit.route");
  const reviewCount = route.filter((stage) => stage.status === "in_review").length;

  const update = (index: number, stage: ReviewStage) => {
    onChange(route.map((item, position) => (position === index ? stage : item)));
  };
  const add = () => {
    const committee = route.findIndex((stage) => stage.status === "committee");
    const stage: ReviewStage = {
      code: nextStageCode(route),
      names: { ru: "", ky: "", en: "" },
      status: "in_review",
      working_days: 5,
    };
    const at = committee < 0 ? route.length : committee;
    onChange([...route.slice(0, at), stage, ...route.slice(at)]);
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-xl bg-sunken px-3 py-2 text-sm text-fg-muted">{t("note")}</p>
      <ol className="flex flex-col gap-3">
        {route.map((stage, index) => {
          const committee = stage.status === "committee";
          const prefix = `route-${String(index)}`;
          const field = `config.review_route.${String(index)}`;
          return (
            <li
              key={stage.code}
              className="flex flex-col gap-3 rounded-xl border border-line p-4"
              aria-label={t("stageLabel", { position: index + 1 })}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-fg">
                  {t("stageLabel", { position: index + 1 })}
                  {committee ? (
                    <span className="ml-2 inline-flex items-center gap-1 text-xs font-medium text-fg-muted">
                      <Lock aria-hidden="true" className="size-3.5" />
                      {t("committeePinned")}
                    </span>
                  ) : null}
                </span>
                {committee ? null : (
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={t("up", { position: index + 1 })}
                      disabled={index === 0}
                      onClick={() => {
                        onChange(moveStage(route, index, -1));
                      }}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={t("down", { position: index + 1 })}
                      disabled={route[index + 1]?.status !== "in_review"}
                      onClick={() => {
                        onChange(moveStage(route, index, 1));
                      }}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={t("remove", { position: index + 1 })}
                      disabled={reviewCount <= 1}
                      title={reviewCount <= 1 ? t("lastReviewStage") : undefined}
                      onClick={() => {
                        onChange(route.filter((_, position) => position !== index));
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>
              <div className="grid gap-3 @min-[48rem]:grid-cols-4">
                {languages.map((language) => (
                  <FormField
                    key={language}
                    id={`${prefix}-${language}`}
                    label={t(`name.${language}`)}
                    error={errorOf(`${field}.names.${language}`)}
                  >
                    <Input
                      {...fieldA11yProps(
                        `${prefix}-${language}`,
                        errorOf(`${field}.names.${language}`),
                      )}
                      value={stage.names[language]}
                      maxLength={80}
                      onChange={(event) => {
                        update(index, {
                          ...stage,
                          names: { ...stage.names, [language]: event.target.value },
                        });
                      }}
                    />
                  </FormField>
                ))}
                <FormField
                  id={`${prefix}-days`}
                  label={t("days")}
                  error={errorOf(`${field}.working_days`)}
                >
                  <Input
                    {...fieldA11yProps(`${prefix}-days`, errorOf(`${field}.working_days`))}
                    type="number"
                    min={1}
                    max={MAX_STAGE_DAYS}
                    value={Number.isNaN(stage.working_days) ? "" : String(stage.working_days)}
                    onChange={(event) => {
                      update(index, {
                        ...stage,
                        working_days:
                          event.target.value === "" ? Number.NaN : Number(event.target.value),
                      });
                    }}
                  />
                </FormField>
              </div>
            </li>
          );
        })}
      </ol>
      {reviewCount <= 1 ? <p className="text-sm text-fg-muted">{t("lastReviewStage")}</p> : null}
      <Button type="button" variant="outline" className="self-start" onClick={add}>
        <Plus aria-hidden="true" />
        {t("add")}
      </Button>
    </div>
  );
}
