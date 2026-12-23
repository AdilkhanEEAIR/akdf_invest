"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import {
  adminProfileKey,
  fundProfileKeys,
  saveAdminProfile,
  type AdminProfile,
  type ProfileConfig,
  type ReviewStage,
  type RulesText,
  type TextLanguage,
} from "@/entities/fund-profile";
import { localizedName, useSectors } from "@/entities/reference";
import {
  Button,
  ConfirmDialog,
  fieldA11yProps,
  FormError,
  FormField,
  Input,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { isApiError } from "@/shared/api";
import { cn, numberFormat } from "@/shared/lib";
import {
  numberFields,
  parameterFields,
  profileChanges,
  type ProfileChange,
  type ProfileState,
} from "../model/profile-changes";
import { HolidaysEditor } from "./holidays-editor";
import { RouteEditor } from "./route-editor";

const DEFAULT_QUORUM = 3;
const languages: TextLanguage[] = ["ru", "ky", "en"];

type NumberField = (typeof numberFields)[number];
type ParameterField = (typeof parameterFields)[number];

function numberOf(value: string): number {
  return value.trim() === "" ? Number.NaN : Number(value);
}

function priorityOf(config: ProfileConfig): string[] {
  const value = config.parameters.priority_sector_codes;
  return Array.isArray(value) ? value : [];
}

function parametersOf(config: ProfileConfig): Partial<Record<ParameterField, string>> {
  const present: Partial<Record<ParameterField, string>> = {};
  for (const name of parameterFields) {
    const value = config.parameters[name];
    if (typeof value === "number") {
      present[name] = String(value);
    }
  }
  return present;
}

const sections = [
  "general",
  "parameters",
  "sectors",
  "rules",
  "route",
  "holidays",
  "voting",
  "texts",
] as const;
const fieldErrorCodes = [
  "string_too_short",
  "less_than_equal",
  "greater_than_equal",
  "int_parsing",
  "date_parsing",
] as const;

function isFieldErrorCode(code: string): code is (typeof fieldErrorCodes)[number] {
  return fieldErrorCodes.some((item) => item === code);
}
const card = "scroll-mt-24 rounded-xl border-2 border-line-card bg-surface p-6 shadow-xs";
const legend = "float-left mb-4 w-full text-lg font-semibold text-fg";

export function FundProfileForm({ profile }: { profile: AdminProfile }) {
  const t = useTranslations("features.fund-profile-edit");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const sectors = useSectors();
  const sortedSectors = (sectors.data ?? [])
    .map((sector) => ({ code: sector.code, name: localizedName(sector, locale) }))
    .sort((first, second) => first.name.localeCompare(second.name, locale));
  const [version, setVersion] = useState(profile.version);
  const [name, setName] = useState(profile.name);
  const [numbers, setNumbers] = useState<Record<NumberField, string>>({
    decision_deadline_months: String(profile.config.decision_deadline_months),
    deadline_warning_days: String(profile.config.deadline_warning_days),
    comparison_tolerance_percent: String(profile.config.comparison_tolerance_percent),
    portfolio_signal_threshold_percent: String(profile.config.portfolio_signal_threshold_percent),
  });
  const [parameters, setParameters] = useState(parametersOf(profile.config));
  const [priority, setPriority] = useState(priorityOf(profile.config));
  const [enabled, setEnabled] = useState(
    Object.fromEntries(profile.config.rules.map((rule) => [rule.code, rule.enabled])),
  );
  const [texts, setTexts] = useState<RulesText>(profile.rules_text);
  const [route, setRoute] = useState<ReviewStage[]>(profile.config.review_route ?? []);
  const [holidays, setHolidays] = useState<string[]>(profile.config.holidays ?? []);
  const [votingOn, setVotingOn] = useState(Boolean(profile.config.voting));
  const [quorum, setQuorum] = useState(String(profile.config.voting?.quorum ?? DEFAULT_QUORUM));

  const [confirming, setConfirming] = useState(false);
  const tConfirm = useTranslations("shared.confirm");
  const draft: ProfileState = {
    name,
    config: {
      ...profile.config,
      decision_deadline_months: numberOf(numbers.decision_deadline_months),
      deadline_warning_days: numberOf(numbers.deadline_warning_days),
      comparison_tolerance_percent: numberOf(numbers.comparison_tolerance_percent),
      portfolio_signal_threshold_percent: numberOf(numbers.portfolio_signal_threshold_percent),
      parameters: {
        ...profile.config.parameters,
        ...Object.fromEntries(
          Object.entries(parameters).map(([field, value]) => [field, numberOf(value)]),
        ),
        priority_sector_codes: priority,
      },
      rules: profile.config.rules.map((rule) => ({
        ...rule,
        enabled: enabled[rule.code] ?? rule.enabled,
      })),
      review_route: route,
      holidays,
      voting: votingOn ? { quorum: numberOf(quorum) } : null,
    },
    rules_text: texts,
  };

  const save = useMutation({
    mutationFn: () => saveAdminProfile({ version, ...draft }),
    onSuccess: (saved) => {
      toast.show({ title: tToast("saved"), tone: "success" });
      setVersion(saved.version);
      queryClient.setQueryData(adminProfileKey, saved);
      void queryClient.invalidateQueries({ queryKey: fundProfileKeys.conditions(locale) });
    },
  });

  const shownParameters = parameterFields.filter((field) => field in parameters);

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setConfirming(true);
  };
  const baseline = save.data ?? profile;
  const sectorName = (code: string) =>
    sortedSectors.find((sector) => sector.code === code)?.name ?? code;
  const number = numberFormat(locale, { maximumFractionDigits: 2 });
  const shown = (value: number | null) =>
    value === null || Number.isNaN(value) ? "—" : number.format(value);
  const describe = (change: ProfileChange): string => {
    switch (change.kind) {
      case "name":
        return t("confirm.value", { label: t("name"), from: change.from, to: change.to });
      case "value":
        return t("confirm.value", {
          label: t(`fields.${change.field}`),
          from: shown(change.from),
          to: shown(change.to),
        });
      case "sectors":
        return [
          change.added.length > 0
            ? t("confirm.sectorsAdded", { names: change.added.map(sectorName).join(", ") })
            : null,
          change.removed.length > 0
            ? t("confirm.sectorsRemoved", { names: change.removed.map(sectorName).join(", ") })
            : null,
        ]
          .filter((line) => line !== null)
          .join(" ");
      case "rule":
        return t(change.enabled ? "confirm.ruleOn" : "confirm.ruleOff", { code: change.code });
      case "texts":
        return t("confirm.texts", { count: change.count });
      case "route":
        return t("confirm.route", { count: change.stages });
      case "holidays":
        return t("confirm.holidays", {
          added: change.added.length,
          removed: change.removed.length,
        });
      case "voting":
        if (change.to === null) {
          return t("confirm.votingOff");
        }
        return change.from === null
          ? t("confirm.votingOn", { quorum: shown(change.to) })
          : t("confirm.votingQuorum", { from: shown(change.from), to: shown(change.to) });
    }
  };
  const changes = confirming ? profileChanges(baseline, draft) : [];
  const details = isApiError(save.error) ? save.error.details : [];
  const errorOf = (field: string): string | undefined => {
    const detail = details.find((item) => item.field === field);
    if (!detail) {
      return undefined;
    }
    return isFieldErrorCode(detail.code) ? t(`fieldErrors.${detail.code}`) : detail.message;
  };
  const routeError = details.some((item) => item.field === "config")
    ? t("route.invalid")
    : undefined;

  const setText = (
    language: TextLanguage,
    index: number,
    field: "title" | "body",
    value: string,
  ) => {
    setTexts({
      ...texts,
      [language]: texts[language].map((item, position) =>
        position === index ? { ...item, [field]: value } : item,
      ),
    });
  };

  return (
    <form
      onSubmit={submit}
      className="grid items-start gap-6 @min-[64rem]:grid-cols-[13rem_minmax(0,1fr)]"
    >
      <nav aria-label={t("sectionsNav")} className="@min-[64rem]:sticky @min-[64rem]:top-24">
        <ul className="flex flex-wrap gap-1 @min-[64rem]:flex-col">
          {sections.map((section) => (
            <li key={section}>
              <a
                href={`#profile-${section}`}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-fg-muted transition-colors duration-(--duration-fast) hover:bg-brand-subtle hover:text-fg-brand focus-visible:outline-2 focus-visible:outline-line-brand"
              >
                {t(`sections.${section}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex min-w-0 flex-col gap-6">
        <div id="profile-general" className={card}>
          <FormField id="profile-name" label={t("name")}>
            <Input
              id="profile-name"
              required
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </FormField>
        </div>
        <fieldset
          id="profile-parameters"
          className={cn(card, "grid gap-4 @min-[48rem]:grid-cols-3")}
        >
          <legend className={cn(legend, "@min-[48rem]:col-span-3")}>{t("parametersTitle")}</legend>
          {shownParameters.map((field) => (
            <FormField key={field} id={`profile-${field}`} label={t(`fields.${field}`)}>
              <Input
                id={`profile-${field}`}
                type="number"
                step="any"
                value={parameters[field] ?? ""}
                onChange={(event) => {
                  setParameters({ ...parameters, [field]: event.target.value });
                }}
              />
            </FormField>
          ))}
          {numberFields.map((field) => (
            <FormField key={field} id={`profile-${field}`} label={t(`fields.${field}`)}>
              <Input
                id={`profile-${field}`}
                type="number"
                step="any"
                value={numbers[field]}
                onChange={(event) => {
                  setNumbers({ ...numbers, [field]: event.target.value });
                }}
              />
            </FormField>
          ))}
        </fieldset>
        <fieldset id="profile-sectors" className={cn(card, "flex flex-col gap-2")}>
          <legend className={legend}>{t("prioritySectors")}</legend>
          <div className="grid gap-2 @min-[48rem]:grid-cols-3">
            {sortedSectors.map((sector) => (
              <label
                key={sector.code}
                className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-3 text-sm text-fg transition-colors duration-(--duration-fast) hover:border-line-brand-soft has-checked:border-line-brand has-checked:bg-brand-subtle"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-(--bg-accent)"
                  checked={priority.includes(sector.code)}
                  onChange={(event) => {
                    setPriority(
                      event.target.checked
                        ? [...priority, sector.code]
                        : priority.filter((code) => code !== sector.code),
                    );
                  }}
                />
                {sector.name}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset id="profile-rules" className={cn(card, "flex flex-col gap-1")}>
          <legend className={legend}>{t("rulesTitle")}</legend>
          {profile.config.rules.map((rule) => (
            <label
              key={rule.code}
              className="flex min-h-11 items-center gap-3 border-b border-line text-sm text-fg last:border-b-0"
            >
              <input
                type="checkbox"
                className="size-4 accent-(--bg-accent)"
                checked={enabled[rule.code] ?? rule.enabled}
                onChange={(event) => {
                  setEnabled({ ...enabled, [rule.code]: event.target.checked });
                }}
              />
              {t("ruleEnabled", { code: rule.code })}
            </label>
          ))}
        </fieldset>
        <fieldset id="profile-route" className={cn(card, "flex flex-col gap-4")}>
          <legend className={legend}>{t("sections.route")}</legend>
          {routeError ? (
            <p role="alert" className="text-sm text-fg-danger">
              {routeError}
            </p>
          ) : null}
          <RouteEditor route={route} onChange={setRoute} errorOf={errorOf} />
        </fieldset>
        <fieldset id="profile-holidays" className={cn(card, "flex flex-col gap-4")}>
          <legend className={legend}>{t("sections.holidays")}</legend>
          <HolidaysEditor holidays={holidays} onChange={setHolidays} errorOf={errorOf} />
        </fieldset>
        <fieldset id="profile-voting" className={cn(card, "flex flex-col gap-4")}>
          <legend className={legend}>{t("sections.voting")}</legend>
          <p className="text-sm text-fg-muted">{t("voting.lead")}</p>
          <label className="flex min-h-11 items-center gap-3 text-sm text-fg">
            <input
              type="checkbox"
              className="size-4 accent-(--bg-accent)"
              checked={votingOn}
              onChange={(event) => {
                setVotingOn(event.target.checked);
              }}
            />
            {t("voting.enabled")}
          </label>
          {votingOn ? (
            <FormField
              id="profile-quorum"
              label={t("voting.quorum")}
              error={errorOf("config.voting.quorum")}
              className="max-w-48"
            >
              <Input
                {...fieldA11yProps("profile-quorum", errorOf("config.voting.quorum"))}
                type="number"
                min={1}
                max={50}
                required
                value={quorum}
                onChange={(event) => {
                  setQuorum(event.target.value);
                }}
              />
            </FormField>
          ) : null}
        </fieldset>
        <fieldset id="profile-texts" className={cn(card, "flex flex-col gap-6")}>
          <legend className={legend}>{t("textsTitle")}</legend>
          {languages.map((language) => (
            <div key={language} className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
                {t(`languages.${language}`)}
              </h3>
              {texts[language].map((item, index) => (
                <div key={item.id} className="grid gap-2 @min-[48rem]:grid-cols-3">
                  <Input
                    aria-label={t("conditionTitle", { id: item.id, language })}
                    value={item.title}
                    onChange={(event) => {
                      setText(language, index, "title", event.target.value);
                    }}
                  />
                  <Textarea
                    aria-label={t("conditionBody", { id: item.id, language })}
                    className="@min-[48rem]:col-span-2"
                    value={item.body}
                    onChange={(event) => {
                      setText(language, index, "body", event.target.value);
                    }}
                  />
                </div>
              ))}
            </div>
          ))}
        </fieldset>
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={t("confirm.title")}
          description={t("confirm.description")}
          confirmLabel={t("confirm.action")}
          cancelLabel={tConfirm("cancel")}
          onConfirm={() => {
            setConfirming(false);
            save.mutate();
          }}
        >
          {changes.length > 0 ? (
            <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto rounded-xl bg-sunken p-3 text-sm text-fg">
              {changes.map((change) => (
                <li
                  key={`${change.kind}-${"field" in change ? change.field : "code" in change ? change.code : ""}`}
                >
                  {describe(change)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl bg-sunken p-3 text-sm text-fg-muted">{t("confirm.nothing")}</p>
          )}
        </ConfirmDialog>
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border-2 border-line-card bg-surface p-4 shadow-lg">
          <Button type="submit" loading={save.isPending}>
            {t("save", { version })}
          </Button>
          {save.isSuccess ? (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-sm font-medium text-fg-success"
            >
              <CircleCheck aria-hidden="true" className="size-4" />
              {t("saved", { version: save.data.version })}
            </p>
          ) : null}
          <FormError message={save.error ? errorMessage(save.error) : undefined} />
        </div>
      </div>
    </form>
  );
}
