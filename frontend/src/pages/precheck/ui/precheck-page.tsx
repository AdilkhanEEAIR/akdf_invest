"use client";

import { Ban, Globe, Scale, Wheat, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { EvaluationResult } from "@/entities/rule-evaluation";
import { PrecheckForm } from "@/features/precheck-form";
import { Link } from "@/shared/i18n";
import { Button } from "@/shared/ui";
import { RuleResults } from "@/widgets/rule-results";

const asideItems: readonly {
  key: "country" | "limits" | "prohibited" | "sectors";
  icon: LucideIcon;
}[] = [
  { key: "country", icon: Globe },
  { key: "limits", icon: Scale },
  { key: "prohibited", icon: Ban },
  { key: "sectors", icon: Wheat },
];

export function PrecheckPage() {
  const t = useTranslations("pages.precheck");
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [checks, setChecks] = useState(0);

  return (
    <main className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-12 @min-[40rem]:px-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_22rem] @min-[64rem]:items-start">
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
            {t("title")}
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-fg @min-[40rem]:text-4xl">
            {t("title")}
          </h1>
          <p className="max-w-2xl text-lg text-fg-muted">{t("lead")}</p>
        </header>
        <div className="rounded-xl border-2 border-line-card bg-surface p-6 shadow-sm @min-[40rem]:p-7">
          <PrecheckForm
            onResult={(next) => {
              setResult(next);
              setChecks((count) => count + 1);
            }}
          />
        </div>
        {result ? (
          <div className="flex flex-col gap-4 rounded-xl border-2 border-line-card bg-surface p-6 shadow-md @min-[40rem]:p-7">
            <RuleResults evaluation={result} animateBars={checks === 1} />
            <p className="text-sm text-fg-muted">{t("notSaved")}</p>
            <Button asChild className="self-start">
              <Link href="/register">{t("apply")}</Link>
            </Button>
          </div>
        ) : null}
      </div>
      <aside className="flex flex-col gap-5 bg-inverse p-7 text-fg-on-inverse @min-[64rem]:sticky @min-[64rem]:top-24">
        <h2 className="text-xs font-semibold tracking-[0.08em] text-fg-highlight uppercase">
          {t("aside.title")}
        </h2>
        <ul className="flex flex-col gap-5">
          {asideItems.map(({ key, icon: Icon }) => (
            <li key={key} className="flex gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fg-on-inverse/10">
                <Icon aria-hidden="true" className="size-5 text-fg-highlight" />
              </span>
              <div className="flex flex-col gap-0.5">
                <p className="font-semibold">{t(`aside.${key}.title`)}</p>
                <p className="text-sm text-fg-on-inverse-muted">{t(`aside.${key}.text`)}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="border-t border-fg-on-inverse-muted/30 pt-4 text-sm text-fg-on-inverse-muted">
          {t("aside.note")}
        </p>
      </aside>
    </main>
  );
}
