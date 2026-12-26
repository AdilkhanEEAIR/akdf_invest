"use client";

import { Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { accountCurrencies } from "@/entities/organization";
import { numberFormat } from "@/shared/lib";
import { Button, InputField, SelectField } from "@/shared/ui";
import {
  nextKey,
  shareDifference,
  type OwnershipProblem,
  type OwnershipRows,
} from "../model/ownership";

const MAX_PEOPLE = 20;
const MAX_ACCOUNTS = 10;

interface OwnershipFieldsProps {
  rows: OwnershipRows;
  problems: Record<string, OwnershipProblem>;
  managerMissing: boolean;
  onChange: (rows: OwnershipRows) => void;
}

function changed<Row extends { key: number }>(rows: Row[], key: number, change: Partial<Row>) {
  return rows.map((row) => (row.key === key ? { ...row, ...change } : row));
}

function Group({
  title,
  addLabel,
  full,
  onAdd,
  note,
  children,
}: {
  title: string;
  addLabel: string;
  full: boolean;
  onAdd: () => void;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-3 font-semibold text-fg">{title}</legend>
      {children}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" size="sm" disabled={full} onClick={onAdd}>
          <Plus aria-hidden="true" />
          {addLabel}
        </Button>
        {note}
      </div>
    </fieldset>
  );
}

function Row({
  label,
  onRemove,
  children,
}: {
  label: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 border-b border-line pb-4">
      <div className="grid min-w-0 flex-1 gap-3 @min-[40rem]:grid-cols-[minmax(0,1fr)_minmax(0,11rem)]">
        {children}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={label}
        className="mt-6 shrink-0"
        onClick={onRemove}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  );
}

export function OwnershipFields({
  rows,
  problems,
  managerMissing,
  onChange,
}: OwnershipFieldsProps) {
  const t = useTranslations("features.company-edit.ownership");
  const locale = useLocale();
  const number = numberFormat(locale, { maximumFractionDigits: 2 });
  const { founders, managers, accounts } = rows;
  const difference = shareDifference(founders);
  const errorOf = (id: string) => {
    const code = problems[id];
    return code ? t(`problems.${code}`) : undefined;
  };

  return (
    <div className="flex flex-col gap-8">
      <p className="rounded-lg bg-sunken px-3 py-2.5 text-sm text-fg">{t("reminder")}</p>
      <Group
        title={t("founders")}
        addLabel={t("addFounder")}
        full={founders.length >= MAX_PEOPLE}
        onAdd={() => {
          onChange({
            ...rows,
            founders: [
              ...founders,
              { key: nextKey(founders), name: "", share: "", beneficiary: false },
            ],
          });
        }}
        note={
          <p
            role="status"
            className={difference === 0 ? "text-sm text-fg-success" : "text-sm text-fg-warning"}
          >
            {difference === 0
              ? t("whole")
              : t(difference < 0 ? "less" : "more", {
                  value: number.format(Math.abs(difference)),
                })}
          </p>
        }
      >
        {founders.map((item, index) => {
          const nameId = `founder-name-${String(item.key)}`;
          const shareId = `founder-share-${String(item.key)}`;
          return (
            <Row
              key={item.key}
              label={t("removeFounder", { number: index + 1 })}
              onRemove={() => {
                onChange({ ...rows, founders: founders.filter((row) => row !== item) });
              }}
            >
              <InputField
                id={nameId}
                label={t("founderName", { number: index + 1 })}
                autoComplete="off"
                maxLength={200}
                value={item.name}
                error={errorOf(nameId)}
                onValue={(name) => {
                  onChange({ ...rows, founders: changed(founders, item.key, { name }) });
                }}
              />
              <InputField
                id={shareId}
                label={t("share", { number: index + 1 })}
                inputMode="decimal"
                autoComplete="off"
                maxLength={6}
                value={item.share}
                error={errorOf(shareId)}
                onValue={(share) => {
                  onChange({ ...rows, founders: changed(founders, item.key, { share }) });
                }}
              />
              <label className="flex min-h-6 items-center gap-2.5 text-sm text-fg">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-(--bg-accent)"
                  checked={item.beneficiary}
                  onChange={(event) => {
                    onChange({
                      ...rows,
                      founders: changed(founders, item.key, { beneficiary: event.target.checked }),
                    });
                  }}
                />
                {t("beneficiary")}
              </label>
            </Row>
          );
        })}
      </Group>
      <Group
        title={t("managers")}
        addLabel={t("addManager")}
        full={managers.length >= MAX_PEOPLE}
        onAdd={() => {
          onChange({
            ...rows,
            managers: [...managers, { key: nextKey(managers), name: "", position: "" }],
          });
        }}
        note={
          managerMissing ? (
            <p role="status" className="text-sm text-fg-warning">
              {t("managerMissing")}
            </p>
          ) : null
        }
      >
        {managers.map((item, index) => {
          const nameId = `manager-name-${String(item.key)}`;
          return (
            <Row
              key={item.key}
              label={t("removeManager", { number: index + 1 })}
              onRemove={() => {
                onChange({ ...rows, managers: managers.filter((row) => row !== item) });
              }}
            >
              <InputField
                id={nameId}
                label={t("managerName", { number: index + 1 })}
                autoComplete="off"
                maxLength={200}
                value={item.name}
                error={errorOf(nameId)}
                onValue={(name) => {
                  onChange({ ...rows, managers: changed(managers, item.key, { name }) });
                }}
              />
              <InputField
                id={`manager-position-${String(item.key)}`}
                label={t("position", { number: index + 1 })}
                autoComplete="off"
                maxLength={100}
                value={item.position}
                onValue={(position) => {
                  onChange({ ...rows, managers: changed(managers, item.key, { position }) });
                }}
              />
            </Row>
          );
        })}
      </Group>
      <Group
        title={t("accounts")}
        addLabel={t("addAccount")}
        full={accounts.length >= MAX_ACCOUNTS}
        onAdd={() => {
          onChange({
            ...rows,
            accounts: [
              ...accounts,
              { key: nextKey(accounts), bank: "", currency: "KGS", digits: "" },
            ],
          });
        }}
      >
        {accounts.map((item, index) => {
          const bankId = `account-bank-${String(item.key)}`;
          const digitsId = `account-digits-${String(item.key)}`;
          return (
            <Row
              key={item.key}
              label={t("removeAccount", { number: index + 1 })}
              onRemove={() => {
                onChange({ ...rows, accounts: accounts.filter((row) => row !== item) });
              }}
            >
              <InputField
                id={bankId}
                label={t("bank", { number: index + 1 })}
                autoComplete="off"
                maxLength={150}
                value={item.bank}
                error={errorOf(bankId)}
                onValue={(bank) => {
                  onChange({ ...rows, accounts: changed(accounts, item.key, { bank }) });
                }}
              />
              <SelectField
                id={`account-currency-${String(item.key)}`}
                label={t("currency", { number: index + 1 })}
                value={item.currency}
                options={accountCurrencies.map((value) => ({ value, label: value }))}
                onValue={(value) => {
                  const currency = accountCurrencies.find((code) => code === value);
                  if (currency) {
                    onChange({ ...rows, accounts: changed(accounts, item.key, { currency }) });
                  }
                }}
              />
              <InputField
                id={digitsId}
                label={t("digits", { number: index + 1 })}
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={item.digits}
                error={errorOf(digitsId)}
                onValue={(digits) => {
                  onChange({
                    ...rows,
                    accounts: changed(accounts, item.key, { digits: digits.replace(/\D/g, "") }),
                  });
                }}
              />
            </Row>
          );
        })}
      </Group>
    </div>
  );
}
