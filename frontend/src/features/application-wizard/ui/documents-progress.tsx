"use client";

import { useTranslations } from "next-intl";
import { useDocumentItems } from "@/entities/document";
import { Meter, Skeleton, StateGlyph } from "@/shared/ui";
import { requiredDocuments, type RequiredDocuments } from "../model/readiness";
import { AsideTitle } from "./step-shell";

export function useRequiredDocuments(applicationId: string): RequiredDocuments | null {
  const documents = useDocumentItems(applicationId);
  return documents.data ? requiredDocuments(documents.data.items) : null;
}

export function DocumentsProgress({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.application-wizard.files");
  const state = useRequiredDocuments(applicationId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <AsideTitle>{t("title")}</AsideTitle>
        {state ? (
          <p role="status" className="text-sm text-fg-muted">
            {t("summary", {
              uploaded: state.required.length - state.missing.length,
              required: state.required.length,
            })}
          </p>
        ) : (
          <Skeleton className="h-5 w-40" />
        )}
      </div>
      {state ? (
        <Meter
          value={state.required.length === 0 ? 1 : 1 - state.missing.length / state.required.length}
          tone={state.missing.length === 0 ? "good" : "brand"}
        />
      ) : null}
      {state ? (
        <ul className="flex flex-col gap-3 text-sm">
          {state.required.map((item) => {
            const uploaded = item.versions.length > 0;
            return (
              <li key={item.id} data-uploaded={uploaded} className="flex items-start gap-2.5">
                <StateGlyph tone={uploaded ? "good" : "none"} state={uploaded ? "done" : 0} />
                <span className={uploaded ? "text-fg" : "text-fg-muted"}>
                  {item.requirement.name}
                  <span className="sr-only">: {t(uploaded ? "uploaded" : "notUploaded")}</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="text-xs text-fg-muted">{t("later")}</p>
    </div>
  );
}
