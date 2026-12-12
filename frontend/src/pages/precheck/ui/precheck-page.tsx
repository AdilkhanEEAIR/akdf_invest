"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type { EvaluationResult } from "@/entities/rule-evaluation";
import { PrecheckForm } from "@/features/precheck-form";
import { Link } from "@/shared/i18n";
import { Button } from "@/shared/ui";
import { RuleResults } from "@/widgets/rule-results";

export function PrecheckPage() {
  const t = useTranslations("pages.precheck");
  const [result, setResult] = useState<EvaluationResult | null>(null);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("lead")}</p>
      </header>
      <PrecheckForm onResult={setResult} />
      {result ? (
        <div className="flex flex-col gap-4">
          <RuleResults evaluation={result} />
          <p className="text-sm text-muted-foreground">{t("notSaved")}</p>
          <Button asChild className="self-start">
            <Link href="/register">{t("apply")}</Link>
          </Button>
        </div>
      ) : null}
    </main>
  );
}
