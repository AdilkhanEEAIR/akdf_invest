"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { expertises, isExpertise } from "@/entities/expert-opinion";
import { useCurrentSession, useSecondStep } from "@/entities/session";
import { staffRoles } from "@/entities/user";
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
  NativeSelect,
  Switch,
  Textarea,
  ToggleChip,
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

export const profileSections = [
  "conditions",
  "sectors",
  "rules",
  "route",
  "holidays",
  "voting",
  "access",
  "texts",
] as const;
export type ProfileSection = (typeof profileSections)[number];

export function isProfileSection(value: string | null): value is ProfileSection {
  return profileSections.some((section) => section === value);
}

function sectionOfChange(change: ProfileChange): ProfileSection {
  switch (change.kind) {
    case "name":
      return "conditions";
    case "value":
      return parameterFields.some((field) => field === change.field) ? "rules" : "conditions";
    case "rule":
      return "rules";
    case "expertise":
      return "route";
    default:
      return change.kind;
  }
}

function sectionOfField(field: string): ProfileSection {
  if (field.startsWith("config.voting")) {
    return "voting";
  }
  if (field.startsWith("config.second_step_roles")) {
    return "access";
  }
  if (field.startsWith("config.holidays")) {
    return "holidays";
  }
  if (field.startsWith("config.review_route") || field === "config") {
    return "route";
  }
  if (field.startsWith("rules_text")) {
    return "texts";
  }
  return field.startsWith("config.parameters") ? "rules" : "conditions";
}

function unitOf(field: ParameterField): "percent" | "months" | "amount" {
  if (field.endsWith("_percent")) {
    return "percent";
  }
  return field.endsWith("_months") ? "months" : "amount";
}

const ruleNames = [
  "allowed_country_codes",
  "allowed_financing_types",
  "max_fund_share_percent",
  "max_investment_term_months",
  "prohibited_activity_codes",
  "priority_sector_codes",
  "min_investment_amount",
  "max_investment_amount",
  "min_own_contribution_percent",
] as const;

function isRuleName(value: string): value is (typeof ruleNames)[number] {
  return ruleNames.some((name) => name === value);
}

function isParameterField(value: string): value is ParameterField {
  return parameterFields.some((field) => field === value);
}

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
const heading = "text-lg font-semibold text-fg";

interface FundProfileFormProps {
  profile: AdminProfile;
  section: ProfileSection;
  onSectionChange: (section: ProfileSection) => void;
}

export function FundProfileForm({ profile, section, onSectionChange }: FundProfileFormProps) {
  const t = useTranslations("features.fund-profile-edit");
  const toast = useToast();
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const sectors = useSectors();
  const sortedSectors = (sectors.data ?? [])
    .map((sector) => ({ code: sector.code, name: localizedName(sector, locale) }))
    .sort((first, second) => first.name.localeCompare(second.name, locale));
  const [language, setLanguage] = useState<TextLanguage>("ru");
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
  const [required, setRequired] = useState(profile.config.required_expertise ?? []);
  const [guarded, setGuarded] = useState(profile.config.second_step_roles ?? []);
  const session = useCurrentSession();
  const ownStep = useSecondStep();
  const mustConnect =
    guarded.includes(session.data?.user.role ?? "") && ownStep.data?.enabled === false;
  const tRole = useTranslations("features.user-manage.roles");
  const tExpertise = useTranslations("entities.expert-opinion.expertises");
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
      required_expertise: required,
      second_step_roles: guarded,
      voting: votingOn ? { quorum: numberOf(quorum) } : null,
    },
    rules_text: texts,
  };

  const save = useMutation({
    mutationFn: () => saveAdminProfile({ version: profile.version, ...draft }),
    onSuccess: (saved) => {
      toast.show({ title: t("saved", { version: saved.version }), tone: "success" });
      queryClient.setQueryData(adminProfileKey, saved);
      void queryClient.invalidateQueries({ queryKey: fundProfileKeys.conditions(locale) });
    },
    onError: (error) => {
      const first = isApiError(error) ? error.details[0] : undefined;
      if (first) {
        onSectionChange(sectionOfField(first.field));
      }
    },
  });

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setConfirming(true);
  };
  const baseline = profile;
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
      case "expertise":
        return change.now.length === 0
          ? t("confirm.expertiseNone")
          : t("confirm.expertise", {
              names: change.now
                .filter(isExpertise)
                .map((kind) => tExpertise(kind))
                .join(", "),
            });
      case "access":
        return change.now.length === 0
          ? t("confirm.accessNone")
          : t("confirm.access", {
              names: staffRoles
                .filter((role) => change.now.includes(role))
                .map((role) => tRole(role))
                .join(", "),
            });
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
  const changes = profileChanges(baseline, draft);
  const changed = new Set(changes.map(sectionOfChange));
  const loose = parameterFields.filter(
    (field) =>
      field in parameters && !profile.config.rules.some((rule) => rule.parameter === field),
  );
  const reset = () => {
    setName(profile.name);
    setNumbers({
      decision_deadline_months: String(profile.config.decision_deadline_months),
      deadline_warning_days: String(profile.config.deadline_warning_days),
      comparison_tolerance_percent: String(profile.config.comparison_tolerance_percent),
      portfolio_signal_threshold_percent: String(profile.config.portfolio_signal_threshold_percent),
    });
    setParameters(parametersOf(profile.config));
    setPriority(priorityOf(profile.config));
    setEnabled(Object.fromEntries(profile.config.rules.map((rule) => [rule.code, rule.enabled])));
    setTexts(profile.rules_text);
    setRoute(profile.config.review_route ?? []);
    setHolidays(profile.config.holidays ?? []);
    setRequired(profile.config.required_expertise ?? []);
    setGuarded(profile.config.second_step_roles ?? []);
    setVotingOn(Boolean(profile.config.voting));
    setQuorum(String(profile.config.voting?.quorum ?? DEFAULT_QUORUM));
    save.reset();
  };
  const emptyText = (code: TextLanguage) =>
    texts[code].some((item) => item.title.trim() === "" || item.body.trim() === "");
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
      className="grid items-start gap-x-8 gap-y-5 @min-[64rem]:grid-cols-[12rem_minmax(0,1fr)]"
    >
      <nav aria-label={t("sectionsNav")} className="hidden @min-[64rem]:block">
        <ul className="sticky top-24 flex flex-col gap-0.5">
          {profileSections.map((item) => (
            <li key={item}>
              <button
                type="button"
                aria-current={item === section ? "true" : undefined}
                data-changed={changed.has(item) || undefined}
                className={cn(
                  "flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-line-brand",
                  item === section
                    ? "bg-brand-subtle font-semibold text-fg-brand"
                    : "text-fg-muted hover:bg-brand-subtle hover:text-fg",
                )}
                onClick={() => {
                  onSectionChange(item);
                }}
              >
                <span className="flex-1">{t(`sections.${item}`)}</span>
                {changed.has(item) ? (
                  <>
                    <span aria-hidden="true" className="size-2 rounded-full bg-highlight" />
                    <span className="sr-only">{t("sectionChanged")}</span>
                  </>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <NativeSelect
        aria-label={t("sectionsNav")}
        className="@min-[64rem]:hidden"
        value={section}
        onChange={(event) => {
          if (isProfileSection(event.target.value)) {
            onSectionChange(event.target.value);
          }
        }}
      >
        {profileSections.map((item) => (
          <option key={item} value={item}>
            {changed.has(item)
              ? t("sectionChangedOption", { name: t(`sections.${item}`) })
              : t(`sections.${item}`)}
          </option>
        ))}
      </NativeSelect>
      <div className="flex min-w-0 flex-col gap-5">
        {section === "conditions" ? (
          <fieldset className="grid gap-4 @min-[48rem]:grid-cols-2">
            <legend className={cn(heading, "float-left mb-4 w-full @min-[48rem]:col-span-2")}>
              {t("sections.conditions")}
            </legend>
            <FormField id="profile-name" label={t("name")} className="@min-[48rem]:col-span-2">
              <Input
                id="profile-name"
                required
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            </FormField>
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
        ) : null}
        {section === "sectors" ? (
          <fieldset className="flex flex-col gap-2">
            <legend className={cn(heading, "float-left mb-1 w-full")}>
              {t("prioritySectors")}
            </legend>
            <p className="text-sm text-fg-muted">{t("sectorsLead")}</p>
            <div className="grid gap-2 pt-2 @min-[40rem]:grid-cols-2 @min-[78rem]:grid-cols-3">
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
        ) : null}
        {section === "rules" ? (
          <section aria-labelledby="profile-rules-title" className="flex flex-col gap-2">
            <h2 id="profile-rules-title" className={heading}>
              {t("sections.rules")}
            </h2>
            <p className="text-sm text-fg-muted">{t("rulesLead")}</p>
            <ul className="flex flex-col pt-2">
              {profile.config.rules.map((rule) => {
                const field = isParameterField(rule.parameter) ? rule.parameter : null;
                const title = isRuleName(rule.parameter)
                  ? t(`ruleNames.${rule.parameter}`)
                  : rule.code;
                const on = enabled[rule.code] ?? rule.enabled;
                return (
                  <li
                    key={rule.code}
                    data-enabled={on}
                    className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-t border-line py-2.5 @min-[48rem]:grid-cols-[minmax(0,1fr)_17rem_auto]"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className={cn("font-medium", on ? "text-fg" : "text-fg-muted")}>
                        {title}
                      </span>
                      <span className="text-xs text-fg-muted">
                        {rule.code}
                        {rule.severity === "warning" ? ` · ${t("ruleWarning")}` : ""}
                      </span>
                    </span>
                    {field && field in parameters ? (
                      <span className="order-3 col-span-2 flex items-center gap-2 text-sm text-fg-muted @min-[48rem]:order-none @min-[48rem]:col-span-1">
                        <span className="shrink-0">
                          {t(rule.kind.includes("min") ? "bounds.min" : "bounds.max")}
                        </span>
                        <Input
                          {...fieldA11yProps(
                            `profile-${field}`,
                            errorOf(`config.parameters.${field}`),
                          )}
                          aria-label={t(`fields.${field}`)}
                          type="number"
                          step="any"
                          className="h-10 min-w-0 flex-1 text-right tabular-nums"
                          value={parameters[field] ?? ""}
                          onChange={(event) => {
                            setParameters({ ...parameters, [field]: event.target.value });
                          }}
                        />
                        <span className="w-8 shrink-0">{t(`units.${unitOf(field)}`)}</span>
                      </span>
                    ) : (
                      <span className="hidden @min-[48rem]:block" />
                    )}
                    <Switch
                      checked={on}
                      label={t("ruleEnabled", { code: rule.code })}
                      onCheckedChange={(checked) => {
                        setEnabled({ ...enabled, [rule.code]: checked });
                      }}
                    />
                  </li>
                );
              })}
              {loose.map((field) => (
                <li
                  key={field}
                  className="grid min-h-14 items-center gap-x-4 gap-y-2 border-t border-line py-2.5 @min-[48rem]:grid-cols-[minmax(0,1fr)_17rem_3rem]"
                >
                  <label htmlFor={`profile-${field}`} className="font-medium text-fg">
                    {t(`fields.${field}`)}
                  </label>
                  <Input
                    {...fieldA11yProps(`profile-${field}`, errorOf(`config.parameters.${field}`))}
                    type="number"
                    step="any"
                    className="h-10 text-right tabular-nums"
                    value={parameters[field] ?? ""}
                    onChange={(event) => {
                      setParameters({ ...parameters, [field]: event.target.value });
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {section === "route" ? (
          <fieldset className="flex flex-col gap-4">
            <legend className={cn(heading, "float-left mb-4 w-full")}>{t("sections.route")}</legend>
            {routeError ? (
              <p role="alert" className="text-sm text-fg-danger">
                {routeError}
              </p>
            ) : null}
            <RouteEditor route={route} onChange={setRoute} errorOf={errorOf} />
            <div
              role="group"
              aria-labelledby="required-expertise"
              className="flex flex-col gap-2 border-t border-line pt-5"
            >
              <p id="required-expertise" className="font-semibold text-fg">
                {t("expertise.title")}
              </p>
              <p className="text-sm text-fg-muted">{t("expertise.note")}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {expertises.map((kind) => (
                  <ToggleChip
                    key={kind}
                    pressed={required.includes(kind)}
                    onPressedChange={(on) => {
                      setRequired(
                        on ? [...required, kind] : required.filter((item) => item !== kind),
                      );
                    }}
                  >
                    {tExpertise(kind)}
                  </ToggleChip>
                ))}
              </div>
            </div>
          </fieldset>
        ) : null}
        {section === "holidays" ? (
          <fieldset className="flex flex-col gap-4">
            <legend className={cn(heading, "float-left mb-4 w-full")}>
              {t("sections.holidays")}
            </legend>
            <HolidaysEditor holidays={holidays} onChange={setHolidays} errorOf={errorOf} />
          </fieldset>
        ) : null}
        {section === "voting" ? (
          <fieldset className="flex flex-col gap-4">
            <legend className={cn(heading, "float-left mb-1 w-full")}>
              {t("sections.voting")}
            </legend>
            <p className="max-w-2xl text-sm text-fg-muted">{t("voting.lead")}</p>
            <div className="flex min-h-11 items-center justify-between gap-4 border-y border-line py-3 @min-[48rem]:max-w-xl">
              <span className="text-sm font-medium text-fg">{t("voting.enabled")}</span>
              <Switch
                checked={votingOn}
                label={t("voting.enabled")}
                onCheckedChange={setVotingOn}
              />
            </div>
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
        ) : null}
        {section === "access" ? (
          <fieldset className="flex flex-col gap-4">
            <legend className={cn(heading, "float-left mb-1 w-full")}>
              {t("sections.access")}
            </legend>
            <p className="max-w-2xl text-sm text-fg-muted">{t("access.lead")}</p>
            <ul className="flex flex-col border-t border-line @min-[48rem]:max-w-xl">
              {staffRoles.map((role) => (
                <li
                  key={role}
                  className="flex min-h-11 items-center justify-between gap-4 border-b border-line py-3"
                >
                  <span className="text-sm font-medium text-fg">{tRole(role)}</span>
                  <Switch
                    checked={guarded.includes(role)}
                    label={tRole(role)}
                    onCheckedChange={(on) => {
                      setGuarded(on ? [...guarded, role] : guarded.filter((item) => item !== role));
                    }}
                  />
                </li>
              ))}
            </ul>
            {mustConnect ? (
              <p role="status" className="text-sm text-fg-warning">
                {t("access.selfNote")}
              </p>
            ) : null}
          </fieldset>
        ) : null}
        {section === "texts" ? (
          <section aria-labelledby="profile-texts-title" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="profile-texts-title" className={heading}>
                {t("textsTitle")}
              </h2>
              <div
                role="group"
                aria-label={t("textLanguage")}
                className="inline-flex rounded-lg border border-line-field p-0.5"
              >
                {languages.map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={code === language}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
                      code === language
                        ? "bg-brand-soft text-fg-brand"
                        : "text-fg-muted hover:text-fg",
                    )}
                    onClick={() => {
                      setLanguage(code);
                    }}
                  >
                    {t(`languages.${code}`)}
                    {emptyText(code) ? (
                      <>
                        <span aria-hidden="true" className="size-2 rounded-full bg-data-danger" />
                        <span className="sr-only">{t("textEmpty")}</span>
                      </>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
            <ul className="flex flex-col">
              {texts[language].map((item, index) => (
                <li
                  key={item.id}
                  className="grid gap-2 border-t border-line py-3 @min-[48rem]:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
                >
                  <Input
                    aria-label={t("conditionTitle", { id: item.id, language })}
                    value={item.title}
                    onChange={(event) => {
                      setText(language, index, "title", event.target.value);
                    }}
                  />
                  <Textarea
                    aria-label={t("conditionBody", { id: item.id, language })}
                    value={item.body}
                    onChange={(event) => {
                      setText(language, index, "body", event.target.value);
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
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
          <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto rounded-xl bg-sunken p-3 text-sm text-fg">
            {changes.map((change) => (
              <li
                key={`${change.kind}-${"field" in change ? change.field : "code" in change ? change.code : ""}`}
              >
                {describe(change)}
              </li>
            ))}
          </ul>
        </ConfirmDialog>
        {changes.length > 0 || save.isError ? (
          <div
            data-bottom-bar
            className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center gap-3 border-t border-line bg-surface p-3 @min-[48rem]:sticky @min-[48rem]:inset-x-auto @min-[48rem]:bottom-4 @min-[48rem]:rounded-xl @min-[48rem]:border-2 @min-[48rem]:border-line-card @min-[48rem]:px-4 @min-[48rem]:shadow-lg"
          >
            <p role="status" className="min-w-0 flex-1 text-sm font-medium text-fg">
              {t("changedCount", { count: changes.length })}
            </p>
            <FormError message={save.error ? errorMessage(save.error) : undefined} />
            <Button type="button" variant="outline" disabled={save.isPending} onClick={reset}>
              {t("discard")}
            </Button>
            <Button type="submit" loading={save.isPending} disabled={changes.length === 0}>
              {t("save")}
            </Button>
          </div>
        ) : null}
      </div>
    </form>
  );
}
