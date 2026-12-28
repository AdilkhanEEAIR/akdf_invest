"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { makePack, packsKey, packUrl, usePacks, type PackList } from "@/entities/overview";
import { cn } from "@/shared/lib";
import {
  Button,
  buttonVariants,
  FormError,
  QueryState,
  SelectField,
  tileClass,
  useErrorMessage,
} from "@/shared/ui";

const MONTHS_SHOWN = 12;
const languages = ["ru", "ky", "en"] as const;

function monthsUpTo(latest: string): string[] {
  const [year = 0, month = 1] = latest.split("-").map(Number);
  return Array.from({ length: MONTHS_SHOWN }, (_, index) =>
    new Date(Date.UTC(year, month - 1 - index, 1)).toISOString().slice(0, 7),
  );
}

function PackForm({ packs }: { packs: PackList }) {
  const t = useTranslations("widgets.management-overview.packs");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(packs.latest_month);
  const [language, setLanguage] = useState(() => languages.find((item) => item === locale) ?? "ru");
  const name = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const make = useMutation({
    mutationFn: () => makePack({ month, locale: language }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: packsKey }),
  });
  const ready = packs.items.some((item) => item.month === month && item.locale === language);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 @min-[40rem]:flex-row @min-[40rem]:items-end">
        <SelectField
          id="pack-month"
          label={t("month")}
          value={month}
          onValue={setMonth}
          options={monthsUpTo(packs.latest_month).map((item) => ({
            value: item,
            label: name.format(new Date(`${item}-01T00:00:00Z`)),
          }))}
        />
        <SelectField
          id="pack-language"
          label={t("language")}
          value={language}
          onValue={(next) => {
            setLanguage(languages.find((item) => item === next) ?? "ru");
          }}
          options={languages.map((item) => ({ value: item, label: t(`languages.${item}`) }))}
        />
        <Button
          type="button"
          variant="outline"
          loading={make.isPending}
          disabled={ready}
          onClick={() => {
            make.mutate();
          }}
        >
          {ready ? t("ready") : t("make")}
        </Button>
      </div>
      <FormError message={make.error ? errorMessage(make.error) : undefined} />
      {packs.items.length === 0 ? (
        <p className="text-sm text-fg-muted">{t("empty")}</p>
      ) : (
        <ul data-row="2" className="card-grid grid gap-3">
          {packs.items.map((pack) => {
            const title = t("title", {
              month: name.format(new Date(`${pack.month}-01T00:00:00Z`)),
              language: t(`languages.${pack.locale}`),
            });
            return (
              <li
                key={pack.id}
                className={cn(tileClass, "flex flex-wrap items-center justify-between gap-3 py-3")}
              >
                <span className="font-medium text-fg">{title}</span>
                <span className="flex gap-2">
                  {(["xlsx", "pptx"] as const).map((kind) => (
                    <a
                      key={kind}
                      href={packUrl(pack.id, kind)}
                      download
                      aria-label={`${t(kind)}: ${title}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {t(kind)}
                    </a>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function MonthlyPacks() {
  const packs = usePacks();
  return <QueryState query={packs}>{(data) => <PackForm packs={data} />}</QueryState>;
}
