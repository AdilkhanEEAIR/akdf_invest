"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import {
  integrationKeys,
  requestCompanyCheck,
  SimulatedMark,
  useCompanyChecks,
  type CompanyCheck,
} from "@/entities/integration";
import { cn, dateTimeFormat } from "@/shared/lib";
import { Button, FormError, QueryState, useErrorMessage } from "@/shared/ui";

function Answer({ check }: { check: CompanyCheck }) {
  const t = useTranslations("features.company-check");
  if (!check.last) {
    return <p className="text-sm text-fg-muted">{t("notAsked")}</p>;
  }
  if (check.system === "company_registry") {
    return <p className="text-fg">{t(`registry.${check.last.answer.status}`)}</p>;
  }
  const { score, active_loans: loans, has_overdue: late } = check.last.answer;
  return (
    <p className="text-fg">
      {`${t("bureau.score", { score })} ${t("bureau.loans", { count: loans })} ${t(late ? "bureau.late" : "bureau.clean")}`}
    </p>
  );
}

interface CheckRowProps {
  check: CompanyCheck;
  applicationId: string;
  canAsk: boolean;
}

function CheckRow({ check, applicationId, canAsk }: CheckRowProps) {
  const t = useTranslations("features.company-check");
  const tSystem = useTranslations("entities.integration.systems");
  const moment = dateTimeFormat(useLocale(), { dateStyle: "medium", timeStyle: "short" });
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const ask = useMutation({
    mutationFn: () => requestCompanyCheck(applicationId, check.system),
    onSuccess: (list) => {
      queryClient.setQueryData(integrationKeys.checks(applicationId), list);
    },
  });
  const name = tSystem(check.system);
  const obstacle = check.is_enabled
    ? check.needs_consent
      ? t("needsConsent")
      : null
    : t("disabled");

  return (
    <li className="flex flex-col gap-3 border-t border-line py-4 @min-[40rem]:flex-row @min-[40rem]:items-start @min-[40rem]:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-fg">{name}</p>
          {check.last?.simulated ? <SimulatedMark /> : null}
        </div>
        <Answer check={check} />
        {check.last ? (
          <p className="text-sm text-fg-muted">
            {t("asked", {
              date: moment.format(new Date(check.last.created_at)),
              name: check.last.requested_by,
            })}
          </p>
        ) : null}
        {canAsk && obstacle ? <p className="text-sm text-fg-muted">{obstacle}</p> : null}
        <FormError message={ask.error ? errorMessage(ask.error) : undefined} />
      </div>
      {canAsk && check.can_request ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit shrink-0"
          loading={ask.isPending}
          aria-label={t(check.last ? "againFor" : "askFor", { name })}
          onClick={() => {
            ask.mutate();
          }}
        >
          {t(check.last ? "again" : "ask")}
        </Button>
      ) : null}
    </li>
  );
}

interface CompanyChecksProps {
  applicationId: string;
  canAsk: boolean;
  heading?: "h2" | "h3";
}

export function CompanyChecks({
  applicationId,
  canAsk,
  heading: Heading = "h2",
}: CompanyChecksProps) {
  const t = useTranslations("features.company-check");
  const checks = useCompanyChecks(applicationId);
  if (!canAsk && !checks.data?.items.some((check) => check.last)) {
    return null;
  }

  return (
    <section aria-labelledby="company-checks" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading
          id="company-checks"
          className={cn("font-semibold text-fg", Heading === "h2" && "text-lg")}
        >
          {t("title")}
        </Heading>
        <p className="text-sm text-fg-muted">{t("boundary")}</p>
      </div>
      <QueryState query={checks} rows={3}>
        {({ items }) => (
          <ul className="flex flex-col border-b border-line">
            {items
              .filter((check) => canAsk || check.last)
              .map((check) => (
                <CheckRow
                  key={check.system}
                  check={check}
                  applicationId={applicationId}
                  canAsk={canAsk}
                />
              ))}
          </ul>
        )}
      </QueryState>
    </section>
  );
}
