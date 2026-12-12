"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import {
  adminProfileKey,
  fundProfileKeys,
  saveAdminProfile,
  type AdminProfile,
  type ProfileConfig,
  type RulesText,
  type TextLanguage,
} from "@/entities/fund-profile";
import { localizedName, useSectors } from "@/entities/reference";
import { Button, FormError, FormField, Input, Textarea, useErrorMessage } from "@/shared/ui";

const numberFields = [
  "decision_deadline_months",
  "deadline_warning_days",
  "comparison_tolerance_percent",
  "portfolio_signal_threshold_percent",
] as const;
const parameterFields = ["max_fund_share_percent", "max_investment_term_months"] as const;
const languages: TextLanguage[] = ["ru", "ky", "en"];

type NumberField = (typeof numberFields)[number];

function numberOf(value: string): number {
  return value.trim() === "" ? Number.NaN : Number(value);
}

function priorityOf(config: ProfileConfig): string[] {
  const value = config.parameters.priority_sector_codes;
  return Array.isArray(value) ? value : [];
}

function parameterOf(config: ProfileConfig, name: string): string {
  const value = config.parameters[name];
  return typeof value === "number" ? String(value) : "";
}

export function FundProfileForm({ profile }: { profile: AdminProfile }) {
  const t = useTranslations("features.fund-profile-edit");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const sectors = useSectors();
  const [version, setVersion] = useState(profile.version);
  const [name, setName] = useState(profile.name);
  const [numbers, setNumbers] = useState<Record<NumberField, string>>({
    decision_deadline_months: String(profile.config.decision_deadline_months),
    deadline_warning_days: String(profile.config.deadline_warning_days),
    comparison_tolerance_percent: String(profile.config.comparison_tolerance_percent),
    portfolio_signal_threshold_percent: String(profile.config.portfolio_signal_threshold_percent),
  });
  const [parameters, setParameters] = useState({
    max_fund_share_percent: parameterOf(profile.config, "max_fund_share_percent"),
    max_investment_term_months: parameterOf(profile.config, "max_investment_term_months"),
  });
  const [priority, setPriority] = useState(priorityOf(profile.config));
  const [enabled, setEnabled] = useState(
    Object.fromEntries(profile.config.rules.map((rule) => [rule.code, rule.enabled])),
  );
  const [texts, setTexts] = useState<RulesText>(profile.rules_text);

  const save = useMutation({
    mutationFn: () =>
      saveAdminProfile({
        version,
        name,
        config: {
          ...profile.config,
          decision_deadline_months: numberOf(numbers.decision_deadline_months),
          deadline_warning_days: numberOf(numbers.deadline_warning_days),
          comparison_tolerance_percent: numberOf(numbers.comparison_tolerance_percent),
          portfolio_signal_threshold_percent: numberOf(numbers.portfolio_signal_threshold_percent),
          parameters: {
            ...profile.config.parameters,
            max_fund_share_percent: numberOf(parameters.max_fund_share_percent),
            max_investment_term_months: numberOf(parameters.max_investment_term_months),
            priority_sector_codes: priority,
          },
          rules: profile.config.rules.map((rule) => ({
            ...rule,
            enabled: enabled[rule.code] ?? rule.enabled,
          })),
        },
        rules_text: texts,
      }),
    onSuccess: (saved) => {
      setVersion(saved.version);
      queryClient.setQueryData(adminProfileKey, saved);
      void queryClient.invalidateQueries({ queryKey: fundProfileKeys.conditions(locale) });
    },
  });

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate();
  };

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
    <form onSubmit={submit} className="flex flex-col gap-6">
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
      <fieldset className="grid gap-4 rounded-lg border p-4 md:grid-cols-3">
        <legend className="px-1 font-semibold">{t("parametersTitle")}</legend>
        {parameterFields.map((field) => (
          <FormField key={field} id={`profile-${field}`} label={t(`fields.${field}`)}>
            <Input
              id={`profile-${field}`}
              type="number"
              step="any"
              value={parameters[field]}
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
      <fieldset className="flex flex-col gap-2 rounded-lg border p-4">
        <legend className="px-1 font-semibold">{t("prioritySectors")}</legend>
        <div className="grid gap-2 md:grid-cols-3">
          {(sectors.data ?? []).map((sector) => (
            <label key={sector.code} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={priority.includes(sector.code)}
                onChange={(event) => {
                  setPriority(
                    event.target.checked
                      ? [...priority, sector.code]
                      : priority.filter((code) => code !== sector.code),
                  );
                }}
              />
              {localizedName(sector, locale)}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2 rounded-lg border p-4">
        <legend className="px-1 font-semibold">{t("rulesTitle")}</legend>
        {profile.config.rules.map((rule) => (
          <label key={rule.code} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={enabled[rule.code] ?? rule.enabled}
              onChange={(event) => {
                setEnabled({ ...enabled, [rule.code]: event.target.checked });
              }}
            />
            {t("ruleEnabled", { code: rule.code })}
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-4 rounded-lg border p-4">
        <legend className="px-1 font-semibold">{t("textsTitle")}</legend>
        {languages.map((language) => (
          <div key={language} className="flex flex-col gap-3">
            <h3 className="font-medium">{t(`languages.${language}`)}</h3>
            {texts[language].map((item, index) => (
              <div key={item.id} className="grid gap-2 md:grid-cols-3">
                <Input
                  aria-label={t("conditionTitle", { id: item.id, language })}
                  value={item.title}
                  onChange={(event) => {
                    setText(language, index, "title", event.target.value);
                  }}
                />
                <Textarea
                  aria-label={t("conditionBody", { id: item.id, language })}
                  className="md:col-span-2"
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
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      {save.isSuccess ? <p role="status">{t("saved", { version: save.data.version })}</p> : null}
      <Button type="submit" className="w-fit" disabled={save.isPending}>
        {t("save", { version })}
      </Button>
    </form>
  );
}
