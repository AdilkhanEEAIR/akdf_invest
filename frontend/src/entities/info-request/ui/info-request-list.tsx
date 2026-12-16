"use client";

import { useLocale, useTranslations } from "next-intl";
import type { InfoRequest } from "../model/schema";
import { dateTimeFormat } from "@/shared/lib";

export function InfoRequestList({ requests }: { requests: InfoRequest[] }) {
  const t = useTranslations("entities.info-request");
  const locale = useLocale();
  const time = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <ul className="flex flex-col gap-3">
      {requests.map((request) => (
        <li key={request.id} className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
          <p className="text-xs text-fg-muted">
            {time.format(new Date(request.created_at))} · {t(`status.${request.status}`)}
          </p>
          <p>
            <span className="font-medium">{t("question")}: </span>
            {request.message}
          </p>
          {request.response_message ? (
            <p>
              <span className="font-medium">{t("answer")}: </span>
              {request.response_message}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
